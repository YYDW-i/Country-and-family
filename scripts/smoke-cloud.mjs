// Opt-in. Create only a random disposable player. Never play as the owner.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { spawnSync } from "node:child_process";
import { createAccountClient } from "../electron/cloud.mjs";
import { loadOwner, manageAccount } from "./cloud-admin.mjs";
import { gzipSync } from "node:zlib";

const owner = loadOwner();
const name = "验收" + randomBytes(10).toString("hex");
const password = randomBytes(18).toString("base64url");
const { id } = await manageAccount(owner, "add", name, password);
try {
  const script = process.argv[2];
  if (script) {
    if (
      !/^smoke-(?:desktop|portable|career|career-portable|full-career|v22|online)\.cjs$/.test(
        script,
      )
    )
      throw Error("只允许指定仓库中的桌面测试脚本。");
    const run = spawnSync(
      process.execPath,
      ["scripts/" + script, ...process.argv.slice(3)],
      {
        env: {
          ...process.env,
          SHANHE_TEST_ACCOUNT: name,
          SHANHE_TEST_PASSWORD: password,
        },
        windowsHide: true,
        stdio: "inherit",
      },
    );
    if (run.status !== 0) throw Error("桌面测试失败");
  } else {
    const a = createAccountClient(),
      b = createAccountClient(),
      c = createAccountClient();
    const login = (client, secret = password) =>
      client("login", { name, password: secret });
    const data = await login(a);
    assert.equal(data.player?.id, id);
    assert.equal(data.player.nickname, name.slice(0, 16));
    assert.equal(data.token, undefined);
    assert.equal((await login(b)).revision, 0);
    const saves = gzipSync(JSON.stringify({ "shanhe.maps.v1": "[]" })).toString(
      "base64",
    );
    assert.equal((await a("sync", { revision: 0, saves })).revision, 1);
    assert.equal((await b("sync", { revision: 0, saves })).error, "conflict");
    assert.equal((await b("pull")).saves, saves);
    const next = randomBytes(18).toString("base64url");
    assert.equal(
      (await a("password", { current: password, password: next })).ok,
      true,
    );
    assert.equal((await b("pull")).error, "expired");
    await manageAccount(owner, "disable", name, undefined, id);
    assert.equal((await a("pull")).error, "expired");
    assert.equal((await login(c, next)).error, "invalid");
    await manageAccount(owner, "reset", name, password, id);
    assert.equal((await login(c)).error, "invalid");
    await manageAccount(owner, "enable", name, undefined, id);
    assert.equal((await login(c)).saves, saves);
    assert.equal((await c("logout")).ok, true);
    console.log(
      "PASS 长账号、版本冲突、跨设备改密、停用、重置、恢复与存档保留",
    );
  }
} finally {
  await manageAccount(owner, "delete", name, undefined, id);
}
