import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { database } from "../src/lib/database";
import { digest } from "../src/lib/security";
import type { User } from "@supabase/supabase-js";
import { createSupabaseAccountSession } from "../src/modules/public-account/supabase";
import {
  register,
  confirm,
  login,
  session,
  requestReset,
  resetPassword,
} from "../src/modules/public-account/service";

test("recuperação usa um único link vigente e revoga as sessões do titular", async () => {
  assert.equal(process.env.APP_ENV, "test");
  assert.ok(new URL(process.env.DATABASE_URL!).pathname.endsWith("_test"));
  const dir = await mkdtemp(join(tmpdir(), "conta-recuperar-"));
  const previousDir = process.env.LOCAL_MAIL_DIR;
  process.env.LOCAL_MAIL_DIR = dir;
  const email = randomUUID() + "@example.test";
  const password = randomUUID();
  const replacement = randomUUID();
  const db = database();
  async function receive() {
    const files = await readdir(dir);
    assert.equal(files.length, 1);
    const path = join(dir, files[0]);
    const mail = JSON.parse(await readFile(path, "utf8"));
    assert.equal(mail.to, email);
    await rm(path);
    return new URLSearchParams(
      new URL(mail.text.split(" ").at(-1)).hash.slice(1),
    ).get("token")!;
  }
  try {
    const unknown = await requestReset({
      email: randomUUID() + "@example.test",
    });
    await register({ email });
    const activation = await receive();
    assert.deepEqual(await requestReset({ email }), unknown);
    assert.deepEqual(await readdir(dir), []);
    await assert.rejects(
      resetPassword({ token: activation, password: replacement }),
    );
    await confirm({ token: activation, name: "", password });
    const sessions = await Promise.all([
      login({ email, password }),
      login({ email, password }),
    ]);
    assert.deepEqual(await requestReset({ email }), unknown);
    const old = await receive();
    await requestReset({ email });
    const expired = await receive();
    await assert.rejects(resetPassword({ token: old, password: replacement }));
    await db.publicAccountToken.update({
      where: { tokenHash: digest(expired) },
      data: {
        createdAt: new Date(Date.now() - 3600000),
        expiresAt: new Date(Date.now() - 1000),
      },
    });
    await assert.rejects(
      resetPassword({ token: expired, password: replacement }),
    );
    await requestReset({ email });
    const valid = await receive();
    const results = await Promise.allSettled(
      [1, 2].map(() => resetPassword({ token: valid, password: replacement })),
    );
    assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
    for (const value of sessions) assert.equal(await session(value), null);
    await assert.rejects(login({ email, password }));
    assert.equal(
      (await session(await login({ email, password: replacement })))?.email,
      email,
    );
  } finally {
    if (previousDir === undefined) delete process.env.LOCAL_MAIL_DIR;
    else process.env.LOCAL_MAIL_DIR = previousDir;
    await rm(dir, { recursive: true, force: true });
    await db.publicAccount.deleteMany({ where: { email } });
    await db.$disconnect();
  }
});

test("Supabase preserva o ID vinculado e não incorpora contas antigas pelo contato", async () => {
  assert.equal(process.env.APP_ENV, "test");
  assert.ok(new URL(process.env.DATABASE_URL!).pathname.endsWith("_test"));
  const db = database();
  const existingEmail = randomUUID() + "@example.test";
  const newEmail = randomUUID() + "@example.test";
  const provider = {
    id: randomUUID(),
    email: existingEmail,
    email_confirmed_at: new Date().toISOString(),
    app_metadata: {},
    user_metadata: {},
    aud: "authenticated",
    created_at: new Date().toISOString(),
  } satisfies User;
  const proof = (user = provider) => ({ user, sessionHash: digest(randomUUID()), signInAt: Date.now(), observedAt: Date.now() });
  try {
    await db.publicAccount.create({
      data: { email: existingEmail, emailVerifiedAt: new Date(), passwordHash: "credencial-sintetica" },
    });
    await assert.rejects(createSupabaseAccountSession(proof(), undefined, "email"), /Já existe/);
    assert.equal((await db.publicAccount.findUnique({ where: { email: existingEmail } }))?.supabaseUserId, null);

    const first = await createSupabaseAccountSession(proof({ ...provider, email: newEmail }), undefined, "email");
    const account = await session(first);
    assert.equal(account?.email, newEmail);
    const second = await createSupabaseAccountSession(proof({ ...provider, email: newEmail }), first, "email");
    assert.equal((await session(second))?.id, account?.id);
    assert.equal(await session(first), null);
    await assert.rejects(createSupabaseAccountSession(proof(), undefined, "email"), /Já existe/);

    const dir = await mkdtemp(join(tmpdir(), "conta-supabase-sem-senha-"));
    const previousDir = process.env.LOCAL_MAIL_DIR;
    process.env.LOCAL_MAIL_DIR = dir;
    try {
      await requestReset({ email: newEmail });
      assert.deepEqual(await readdir(dir), []);
    } finally {
      if (previousDir === undefined) delete process.env.LOCAL_MAIL_DIR;
      else process.env.LOCAL_MAIL_DIR = previousDir;
      await rm(dir, { recursive: true, force: true });
    }
  } finally {
    await db.publicAccount.deleteMany({ where: { email: { in: [existingEmail, newEmail] } } });
    await db.$disconnect();
  }
});
