// The Windows owner key stays outside the repository and the packaged game.
import { createHash, createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { ownerFile, readPrivate } from "./admin-store.mjs";
import { publicKey } from "./roster.mjs";
import { requestCloud } from "../electron/cloud.mjs";

export const issuer = new URL("../electron/issuer.json", import.meta.url);
export function loadOwner() {
  const owner = readPrivate(ownerFile);
  if (publicKey(owner) !== JSON.parse(readFileSync(issuer, "utf8")).publicKey)
    throw Error("本机密钥与发行公钥不匹配。");
  return owner;
}
function credential(owner) {
  return createHmac("sha256", Buffer.from(owner.directoryKey, "base64"))
    .update("shanhe/supabase-admin/v1")
    .digest("hex");
}
export function verifier(owner) {
  return createHash("sha256").update(credential(owner)).digest("hex");
}
export async function manageAccount(owner, operation, name, password, id) {
  const result = await requestCloud({
    action: "admin",
    admin: credential(owner),
    operation,
    name,
    password,
    id,
  });
  if (result.error)
    throw Error("云端账号管理失败（" + result.error + "），请刷新后重试。");
  return result;
}
