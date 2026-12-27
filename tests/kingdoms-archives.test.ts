import { it, expect } from "vitest";
import {
  createRealm,
  endSeason,
  propose,
  realmKey,
} from "../src/kingdoms/realm";
import {
  loadRealm,
  storeRealm,
  saveRealmSlot,
  readRealmSlot,
  deleteRealmSlot,
  encodeRealm,
  decodeRealm,
} from "../src/kingdoms/archives";

function storage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, v: string) => {
      values.set(key, v);
    },
    removeItem: (key: string) => {
      values.delete(key);
    },
  };
}

it("旧天下图自动档和三份手动卷宗相互独立，保持盟约、来袭与攻守归属", () => {
  const s = storage();
  const old = createRealm("wu");
  s.setItem(realmKey, JSON.stringify(old));
  expect(loadRealm(s)).toEqual(old);
  const r = createRealm("shu");
  propose(r, "wu", "joint");
  saveRealmSlot(1, r, s);
  r.walls["汉中"] = 5;
  saveRealmSlot(2, r, s);
  const attacked = createRealm("wei");
  endSeason(attacked);
  expect(attacked.threat).toBeDefined();
  saveRealmSlot(3, attacked, s);
  expect(storeRealm(r, s)).toBe(true);
  expect(readRealmSlot(1, s)?.realm.walls["汉中"]).not.toBe(5);
  expect(readRealmSlot(1, s)?.realm.pact?.b).toBe("wu");
  expect(readRealmSlot(3, s)?.realm).toEqual(attacked);
  deleteRealmSlot(1, s);
  expect(readRealmSlot(1, s)).toBeNull();
  expect(readRealmSlot(2, s)?.realm.walls["汉中"]).toBe(5);
  expect(loadRealm(s)).toEqual(r);
  expect(() => saveRealmSlot(0, r, s)).toThrow();
  expect(() => deleteRealmSlot(4, s)).toThrow();
});

it("天下图损坏或存储空间不足时保留旧档，拒绝错误类别、非法国都及过期盟约", () => {
  const s = storage();
  const r = createRealm("shu");
  saveRealmSlot(1, r, s);
  const broken = structuredClone(r);
  broken.owner["成都"] = "wu";
  expect(() => saveRealmSlot(1, broken, s)).toThrow();
  expect(() =>
    saveRealmSlot(1, createRealm("wu"), {
      ...s,
      setItem: () => {
        throw Error("full");
      },
    }),
  ).toThrow();
  expect(readRealmSlot(1, s)?.realm).toEqual(r);
  const file = encodeRealm(r);
  expect(decodeRealm(file).realm).toEqual(r);
  expect(() => decodeRealm('{"format":"shanhe-save","version":1}')).toThrow();
  expect(() =>
    decodeRealm(file.replace('"成都":"shu"', '"成都":"wu"')),
  ).toThrow();
  expect(() => decodeRealm("a".repeat(130000))).toThrow();
  propose(r, "wu", "joint");
  r.season = 5;
  expect(() => encodeRealm(r)).toThrow();
});
