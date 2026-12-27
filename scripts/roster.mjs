// Owner only. None of the scripts in this directory ship with the game.
import {
  generateKeyPairSync,
  randomBytes,
  sign,
  createCipheriv,
  createDecipheriv,
  createPrivateKey,
  createPublicKey,
} from "node:crypto";
import {
  accountName,
  grantFor,
  limit,
  verifyRegistry,
} from "../electron/access.mjs";

export function newOwner() {
  const { privateKey } = generateKeyPairSync("ed25519");
  return {
    signing: privateKey.export({ type: "pkcs8", format: "pem" }),
    directoryKey: randomBytes(32).toString("base64"),
  };
}

export function publicKey(owner) {
  return createPublicKey(createPrivateKey(owner.signing))
    .export({ format: "der", type: "spki" })
    .toString("base64");
}

function grants(accounts) {
  return accounts
    .filter((a) => a.enabled)
    .map((a) => a.grant)
    .sort();
}

function encrypt(key, value) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  return Buffer.concat([
    iv,
    cipher.update(JSON.stringify(value), "utf8"),
    cipher.final(),
    cipher.getAuthTag(),
  ]).toString("base64");
}

function decrypt(key, ciphertext) {
  const buf = Buffer.from(ciphertext, "base64");
  const cipher = createDecipheriv("aes-256-gcm", key, buf.subarray(0, 12));
  cipher.setAuthTag(buf.subarray(-16));
  return JSON.parse(
    Buffer.concat([
      cipher.update(buf.subarray(12, -16)),
      cipher.final(),
    ]).toString("utf8"),
  );
}

export function backup(owner) {
  const key = randomBytes(32);
  return { file: encrypt(key, owner), code: key.toString("base64url") };
}

export function restore(file, code, expectedKey) {
  try {
    const owner = decrypt(Buffer.from(code, "base64url"), file);
    if (publicKey(owner) === expectedKey) return owner;
  } catch {}
  throw Error("备份、恢复码或发行公钥不匹配。");
}

// The administrator's encrypted directory includes inactive accounts, but
// never contains a password. A fresh IV is generated on each change.
export function seal(owner, accounts, revision) {
  const directory = encrypt(
    Buffer.from(owner.directoryKey, "base64"),
    accounts,
  );
  const payload = JSON.stringify({
    version: 1,
    revision,
    grants: grants(accounts),
    directory,
  });
  const signature = sign(null, Buffer.from(payload), owner.signing).toString(
    "base64",
  );
  const text = JSON.stringify({ payload, signature }) + "\n";
  if (Buffer.byteLength(text) > limit) throw Error("授权文件过大，未发布");
  return text;
}

export async function openRoster(owner, text) {
  const data = await verifyRegistry(text, publicKey(owner));
  const accounts = decrypt(
    Buffer.from(owner.directoryKey, "base64"),
    data.directory,
  );
  if (
    !Array.isArray(accounts) ||
    !accounts.every(
      (a) =>
        a.name &&
        a.name === accountName(a.name) &&
        typeof a.enabled === "boolean" &&
        /^[0-9a-f]{64}$/.test(a.grant),
    ) ||
    JSON.stringify(grants(accounts)) !== JSON.stringify(data.grants)
  )
    throw Error("账号目录与授权名单不一致");
  return { accounts, revision: data.revision };
}

export async function edit(accounts, operation, input) {
  const name = accountName(input);
  if (!name) throw Error("账号限 2～24 个汉字、英文字母、数字、下划线或短横线");
  const row = accounts.find((a) => a.name === name);
  if (!row && operation !== "add") throw Error("账号不存在");
  if (row && operation === "add") throw Error("该账号已存在");
  if (operation === "add" || operation === "reset") {
    const password = randomBytes(18).toString("base64url");
    const grant = await grantFor(name, password);
    if (row) row.grant = grant;
    else accounts.push({ name, grant, enabled: true });
    return { name, password };
  }
  if (operation === "delete") accounts.splice(accounts.indexOf(row), 1);
  else if (operation === "enable" || operation === "disable")
    row.enabled = operation === "enable";
  else throw Error("未知操作");
}
