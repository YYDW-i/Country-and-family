import { gameStorage } from "../persistence/player";
import { checkRealm, realmKey, type Realm } from "./realm";

type Directory = Pick<Storage, "getItem" | "setItem" | "removeItem">;
export const manualSlots = [1, 2, 3] as const;
export const MAX_REALM_FILE = 128_000;
const format = "shanhe-realm";
export interface RealmRecord {
  savedAt: number;
  realm: Realm;
}

function slotKey(id: number) {
  if (!Number.isInteger(id) || id < 1 || id > manualSlots.length)
    throw Error("天下图档位无效");
  return realmKey + ":manual:" + id;
}

// Keep the raw v3.5 autosave and the manual records in separate keys.
// Validating before writing preserves the previous slot on failure.
export function loadRealm(storage?: Directory) {
  try {
    const text = (storage ?? gameStorage()).getItem(realmKey);
    if (text === null) return null;
    const data = JSON.parse(text);
    checkRealm(data);
    return data as Realm;
  } catch {
    return "error" as const;
  }
}
export function storeRealm(r: Realm, storage?: Directory) {
  try {
    checkRealm(r);
    (storage ?? gameStorage()).setItem(realmKey, JSON.stringify(r));
    return true;
  } catch {
    return false;
  }
}

export function encodeRealm(realm: Realm) {
  checkRealm(realm);
  const text = JSON.stringify({
    format,
    version: 1,
    savedAt: Date.now(),
    realm,
  });
  if (new Blob([text]).size > MAX_REALM_FILE) throw Error("天下图文件过大");
  return text;
}

export function decodeRealm(text: string): RealmRecord {
  try {
    if (text.length > MAX_REALM_FILE) throw Error();
    const data = JSON.parse(text);
    if (
      data?.format !== format ||
      data.version !== 1 ||
      !Number.isSafeInteger(data.savedAt) ||
      data.savedAt <= 0 ||
      data.savedAt > 8640000000000000
    )
      throw Error();
    checkRealm(data.realm);
    return { realm: data.realm, savedAt: data.savedAt };
  } catch {
    throw Error(
      "无法读取天下图，请检查文件是否完整，战场卷宗请从「战场卷宗」读取。",
    );
  }
}

export function readRealmSlot(id: number, storage: Directory = gameStorage()) {
  const value = storage.getItem(slotKey(id));
  return value === null ? null : decodeRealm(value);
}

export function saveRealmSlot(
  id: number,
  realm: Realm,
  storage: Directory = gameStorage(),
) {
  storage.setItem(slotKey(id), encodeRealm(realm));
}

export function deleteRealmSlot(
  id: number,
  storage: Directory = gameStorage(),
) {
  storage.removeItem(slotKey(id));
}
