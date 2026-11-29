import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { database } from "../src/lib/database";
import { digest } from "../src/lib/security";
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
