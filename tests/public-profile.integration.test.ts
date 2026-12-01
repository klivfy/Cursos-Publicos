import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { database } from "../src/lib/database";
import { digest } from "../src/lib/security";
import { confirmContactChange, startContactChange } from "../src/modules/public-account/contact";
import { providerProof } from "../src/modules/public-account/provider-proof";
import { createSupabaseAccountSession } from "../src/modules/public-account/supabase";
import { listSessions, revokeSessions } from "../src/modules/public-account/profile";
import { privacyInbox, privacyRequests } from "../src/modules/public-account/privacy";
import { session } from "../src/modules/public-account/service";

test("credencial Supabase de uso único, troca verificada pelo sujeito original e isolamento da triagem", async () => {
  assert.equal(process.env.APP_ENV, "test");
  assert.ok(new URL(process.env.DATABASE_URL!).pathname.endsWith("_test"));
  const db = database();
  const email = randomUUID() + "@example.test";
  const changedEmail = randomUUID() + "@example.test";
  const id = randomUUID();
  const dates = new Date().toISOString();
  const user = {
    id, email, email_confirmed_at: dates, app_metadata: {}, user_metadata: {}, aud: "authenticated", created_at: dates,
  } satisfies User;
  const receipt = (identity: User) => ({ user: identity, sessionHash: digest(randomUUID()), signInAt: Date.now(), observedAt: Date.now() });
  const grant = receipt(user);
  const admin = await db.administrativeUser.create({
    data: { email: randomUUID() + "@example.test", name: "Admin do teste", passwordHash: "sintético", role: "ADMIN" },
  });
  const editor = await db.administrativeUser.create({
    data: { email: randomUUID() + "@example.test", name: "Editor do teste", passwordHash: "sintético", role: "EDITOR" },
  });
  try {
    const fakeSessionId = randomUUID();
    const authAt = Math.floor(Date.now() / 1000) - 600;
    const stub = { auth: {
      getSession: async () => ({ data: { session: { access_token: "test-token" } } }),
      getUser: async () => ({ data: { user } }),
      getClaims: async () => ({ data: { claims: { sub: user.id, session_id: fakeSessionId, amr: [
        { method: "otp", timestamp: authAt }, { method: "token_refresh", timestamp: authAt + 600 },
      ] } } }),
    } } as unknown as SupabaseClient;
    const staleProof = await providerProof(stub);
    assert.equal(staleProof.sessionHash, digest(fakeSessionId));
    await assert.rejects(createSupabaseAccountSession(staleProof, undefined, "email"), /novo link/);
    const firstExchanges = await Promise.allSettled([
      createSupabaseAccountSession(grant, undefined, "email"),
      createSupabaseAccountSession(grant, undefined, "email"),
    ]);
    const first = firstExchanges.find((entry) => entry.status === "fulfilled")?.value;
    assert.ok(first);
    assert.equal(firstExchanges.filter(({ status }) => status === "fulfilled").length, 1);
    const existing = await session(first);
    assert.ok(existing);
    assert.equal((await listSessions(existing.id, first)).length, 1);
    await revokeSessions(existing.id, first, { scope: "all" });
    assert.equal(await session(first), null);
    await assert.rejects(createSupabaseAccountSession(grant, undefined, "email"), /novo link/);

    const next = await createSupabaseAccountSession(receipt(user), undefined, "email");
    const requested = await privacyRequests(existing.id, next, { kind: "DELETE" });
    assert.ok(!Array.isArray(requested));
    await assert.rejects(privacyInbox(editor.id, 1), /restrita/);
    assert.ok((await privacyInbox(admin.id, 1)).requests.some(({ id }) => id === requested.id));
    await assert.rejects(
      createSupabaseAccountSession(receipt({ ...user, email: changedEmail, email_confirmed_at: undefined }), undefined, "email"),
      /Confirme seu contato/,
    );
    const previousContact = receipt(user);
    const newSession = await createSupabaseAccountSession(receipt({ ...user, email: changedEmail }), undefined, "email");
    assert.deepEqual(await session(newSession), { ...existing, email: changedEmail });
    assert.equal(await session(next), null);
    await assert.rejects(createSupabaseAccountSession(previousContact, undefined, "email"), /novo link/);

    // Confirma a cascata em um banco descartável após uma decisão de exclusão.
    await db.publicAccountToken.create({ data: {
      accountId: existing.id, purpose: "RESET_PASSWORD", tokenHash: digest(randomUUID()), expiresAt: new Date(Date.now() + 60_000),
    } });
    const [active] = await listSessions(existing.id, newSession);
    await db.publicAccountContactChange.create({ data: {
      accountId: existing.id, sessionId: active.id, channel: "PHONE", destination: "+5511999990000", expiresAt: new Date(),
    } });
    await db.publicAccount.delete({ where: { id: existing.id } });
    for (const count of await Promise.all([
      db.publicAccountSession.count({ where: { accountId: existing.id } }),
      db.publicAccountProviderGrant.count({ where: { accountId: existing.id } }),
      db.publicAccountPrivacyRequest.count({ where: { accountId: existing.id } }),
      db.publicAccountToken.count({ where: { accountId: existing.id } }),
      db.publicAccountContactChange.count({ where: { accountId: existing.id } }),
    ])) assert.equal(count, 0);
  } finally {
    await db.publicAccount.deleteMany({ where: { supabaseUserId: id } });
    await db.administrativeUser.deleteMany({ where: { id: { in: [admin.id, editor.id] } } });
    await db.$disconnect();
  }
});

test("alteração de telefone exige o mesmo usuário Supabase e um destino de fato confirmado", async (t) => {
  assert.equal(process.env.APP_ENV, "test");
  assert.ok(new URL(process.env.DATABASE_URL!).pathname.endsWith("_test"));
  const db = database();
  const id = randomUUID();
  const providerSessionId = randomUUID();
  const email = randomUUID() + "@example.test";
  const destination = "+5511999" + String(Number.parseInt(id.slice(0, 8), 16)).slice(-6).padStart(6, "0");
  const now = new Date().toISOString();
  const env = { ...process.env };
  process.env.NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:54321";
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "test-placeholder";
  process.env.PUBLIC_AUTH_PHONE = "true";
  t.mock.method(globalThis, "fetch", async () => Response.json({ external: { phone: true } }));
  let user: User = { id, email, email_confirmed_at: now, app_metadata: {}, user_metadata: {}, aud: "authenticated", created_at: now };
  let sent = false;
  const client = { auth: {
    getSession: async () => ({ data: { session: { access_token: "test-token" } } }),
    getUser: async () => ({ data: { user } }),
    getClaims: async () => ({ data: { claims: { sub: user.id, session_id: providerSessionId,
      amr: [{ method: "otp", timestamp: Math.floor(Date.now() / 1000) }],
    } } }),
    updateUser: async (attributes: unknown) => {
      assert.deepEqual(attributes, { phone: destination });
      sent = true;
      return { error: null };
    },
    verifyOtp: async (params: unknown) => {
      if (JSON.stringify(params) !== JSON.stringify({ phone: destination, token: "512345", type: "phone_change" }))
        return { error: true };
      user = { ...user, phone: destination.slice(1), phone_confirmed_at: now };
      return { error: null };
    },
  } } as unknown as SupabaseClient;
  const factory = async () => client;
  try {
    const login = await createSupabaseAccountSession(await providerProof(client), undefined, "email");
    const account = await session(login);
    assert.ok(account);
    const started = await startContactChange(account.id, login, { channel: "phone", destination }, factory);
    assert.equal(started.verification, "sms");
    assert.equal(sent, true);
    await assert.rejects(confirmContactChange(account.id, login, { code: "012345" }, factory), /inválida/);
    const original = user;
    user = { ...original, id: randomUUID() };
    await assert.rejects(confirmContactChange(account.id, login, { code: "512345" }, factory), /inválida/);
    user = original;
    await confirmContactChange(account.id, login, { code: "512345" }, factory);
    assert.equal(await session(login), null);
    const changed = await db.publicAccount.findUniqueOrThrow({ where: { id: account.id } });
    assert.equal(changed.phone, destination);
    assert.equal(changed.supabaseUserId, id);
    assert.ok(changed.phoneVerifiedAt);
  } finally {
    for (const name of ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "PUBLIC_AUTH_PHONE"]) {
      if (env[name] === undefined) delete process.env[name];
      else process.env[name] = env[name];
    }
    await db.publicAccount.deleteMany({ where: { supabaseUserId: id } });
    await db.$disconnect();
  }
});
