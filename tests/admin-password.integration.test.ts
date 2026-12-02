import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { hash } from "@node-rs/argon2";
import { database } from "../src/lib/database";
import { digest } from "../src/lib/security";
import {
  changeAdminPassword,
  requestAdminPasswordReset,
  resetAdminPassword,
} from "../src/modules/authentication/password";
import { adminHashOptions, authenticate, session } from "../src/modules/authentication/service";

test("recuperação e troca administrativa revogam sessões e invalidam desafios", async () => {
  assert.equal(process.env.APP_ENV, "test");
  assert.ok(new URL(process.env.DATABASE_URL!).pathname.endsWith("_test"));
  const dir = await mkdtemp(join(tmpdir(), "admin-recuperar-"));
  const previousDir = process.env.LOCAL_MAIL_DIR;
  process.env.LOCAL_MAIL_DIR = dir;
  const db = database();
  const email = randomUUID() + "@example.test";
  const password = randomUUID();
  const replacement = randomUUID();
  const lastPassword = randomUUID();

  async function issueLink() {
    await requestAdminPasswordReset({ email });
    const files = await readdir(dir);
    assert.equal(files.length, 1);
    const path = join(dir, files[0]);
    const mail = JSON.parse(await readFile(path, "utf8"));
    assert.equal(mail.to, email);
    const url = new URL(mail.text.split(" ").at(-1));
    assert.equal(url.pathname, "/admin/redefinir-senha/");
    assert.equal(url.search, "");
    await rm(path);
    return new URLSearchParams(url.hash.slice(1)).get("token")!;
  }

  try {
    const unknown = await requestAdminPasswordReset({ email: randomUUID() + "@example.test" });
    assert.deepEqual(await readdir(dir), []);
    const user = await db.administrativeUser.create({
      data: { name: "Admin temporário", role: "ADMIN", email, passwordHash: await hash(password, adminHashOptions) },
    });
    assert.deepEqual(await requestAdminPasswordReset({ email: " " + email.toUpperCase() + " " }), unknown);
    const [firstMessage] = await readdir(dir);
    const firstMail = JSON.parse(await readFile(join(dir, firstMessage), "utf8"));
    const oldToken = new URLSearchParams(new URL(firstMail.text.split(" ").at(-1)).hash.slice(1)).get("token");
    await rm(join(dir, firstMessage));

    const expired = await issueLink();
    await assert.rejects(resetAdminPassword({ token: oldToken, password: replacement }), /expirado/);
    await db.administrativePasswordReset.update({
      where: { userId: user.id },
      data: { createdAt: new Date(Date.now() - 3600000), expiresAt: new Date(Date.now() - 1000) },
    });
    await assert.rejects(resetAdminPassword({ token: expired, password: replacement }), /expirado/);

    const previous = await authenticate({ email, password });
    const secondSession = await authenticate({ email, password });
    const token = await issueLink();
    const stored = await db.administrativePasswordReset.findUniqueOrThrow({ where: { userId: user.id } });
    assert.equal(stored.tokenHash, digest(token));
    const concurrent = await Promise.allSettled([
      resetAdminPassword({ token, password: replacement }),
      resetAdminPassword({ token, password: replacement }),
    ]);
    assert.equal(concurrent.filter((result) => result.status === "fulfilled").length, 1);
    assert.equal(await session(previous), null);
    assert.equal(await session(secondSession), null);
    await assert.rejects(authenticate({ email, password }), /incorretos/);

    const active = await authenticate({ email, password: replacement });
    const pending = await issueLink();
    await assert.rejects(changeAdminPassword(user.id, active, { currentPassword: password, password: lastPassword }), /incorreta/);
    await changeAdminPassword(user.id, active, { currentPassword: replacement, password: lastPassword });
    assert.equal(await session(active), null);
    await assert.rejects(resetAdminPassword({ token: pending, password: replacement }), /expirado/);
    assert.equal((await session(await authenticate({ email, password: lastPassword })))?.id, user.id);
    assert.deepEqual(
      (await db.auditEvent.findMany({
        where: { entityId: user.id, action: { in: ["ADMIN_PASSWORD_CHANGED", "ADMIN_PASSWORD_RESET"] } },
        orderBy: { createdAt: "asc" },
        select: { action: true, metadata: true },
      })),
      [{ action: "ADMIN_PASSWORD_RESET", metadata: {} }, { action: "ADMIN_PASSWORD_CHANGED", metadata: {} }],
    );
  } finally {
    if (previousDir === undefined) delete process.env.LOCAL_MAIL_DIR;
    else process.env.LOCAL_MAIL_DIR = previousDir;
    await rm(dir, { recursive: true, force: true });
    const user = await db.administrativeUser.findUnique({ where: { email } });
    if (user) {
      await db.session.deleteMany({ where: { userId: user.id } });
      await db.administrativeUser.delete({ where: { id: user.id } });
    }
    await db.$disconnect();
  }
});

test("login em andamento revalida a senha após uma alteração concorrente", async () => {
  assert.equal(process.env.APP_ENV, "test");
  assert.ok(new URL(process.env.DATABASE_URL!).pathname.endsWith("_test"));
  const db = database();
  const email = randomUUID() + "@example.test";
  const password = randomUUID();
  const passwordHash = await hash(randomUUID(), adminHashOptions);
  const user = await db.administrativeUser.create({
    data: { name: "Admin concorrente", role: "EDITOR", email, passwordHash: await hash(password, adminHashOptions) },
  });
  try {
    let loginResult: Promise<unknown> | undefined;
    await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "AdministrativeUser" WHERE id = ${user.id} FOR UPDATE`;
      const [{ pid }] = await tx.$queryRaw<{ pid: number }[]>`SELECT pg_backend_pid() AS pid`;
      loginResult = authenticate({ email, password }).catch((error: unknown) => error);
      const deadline = Date.now() + 2000;
      let blocked = false;
      while (!blocked && Date.now() < deadline) {
        const [{ waiting }] = await db.$queryRaw<{ waiting: boolean }[]>`
          SELECT EXISTS (
            SELECT 1 FROM pg_stat_activity WHERE datname = current_database()
              AND ${pid}::integer = ANY(pg_blocking_pids(pid))
          ) AS waiting`;
        blocked = waiting;
        if (!blocked) await new Promise((resolve) => setTimeout(resolve, 15));
      }
      assert.ok(blocked, "O login deve aguardar o bloqueio da conta.");
      await tx.administrativeUser.update({ where: { id: user.id }, data: { passwordHash } });
    });
    const error = await loginResult;
    assert.ok(error instanceof Error);
    assert.match(error.message, /incorretos/);
    assert.equal(await db.session.count({ where: { userId: user.id } }), 0);
  } finally {
    await db.session.deleteMany({ where: { userId: user.id } });
    await db.administrativeUser.delete({ where: { id: user.id } });
    await db.$disconnect();
  }
});
