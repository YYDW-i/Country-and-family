import { z } from "zod";
import type { Ability, CareerState } from "./types";
import { worldMonth } from "./journey";
import { localGuests } from "./streets";

type Slot = "武器" | "护具";
type Item = {
  name: string;
  price: number;
} & (
  | { kind: Slot; ability: Ability; bonus: number }
  | { kind: "食物" | "丹药"; stamina: number; health: number }
);

export const goods = [
  { name: "桂花糕", kind: "食物", price: 2, stamina: 12, health: 0 },
  { name: "枣泥饼", kind: "食物", price: 3, stamina: 20, health: 0 },
  { name: "荷叶饭", kind: "食物", price: 5, stamina: 28, health: 3 },
  { name: "养心丹", kind: "丹药", price: 6, stamina: 0, health: 12 },
  { name: "参苓丸", kind: "丹药", price: 9, stamina: 12, health: 15 },
  { name: "回元丹", kind: "丹药", price: 18, stamina: 36, health: 25 },
  { name: "竹节鞭", kind: "武器", price: 9, ability: "leadership", bonus: 2 },
  { name: "雁翎刀", kind: "武器", price: 24, ability: "leadership", bonus: 4 },
  { name: "龙泉剑", kind: "武器", price: 48, ability: "leadership", bonus: 7 },
  { name: "藤护腕", kind: "护具", price: 8, ability: "insight", bonus: 2 },
  { name: "连环甲", kind: "护具", price: 22, ability: "insight", bonus: 4 },
  { name: "明光铠", kind: "护具", price: 46, ability: "insight", bonus: 7 },
] as const satisfies readonly Item[];

export type ItemName = (typeof goods)[number]["name"];
const catalogue = new Map<ItemName, Item>(goods.map((g) => [g.name, g]));
const itemSchema = z.enum(goods.map((g) => g.name));
const wornSchema = z.strictObject({
  name: itemSchema,
  gain: z.int().min(0).max(7),
});
const bagSchema = z.strictObject({
  counts: z.partialRecord(itemSchema, z.int().min(1).max(1000000)),
  武器: wornSchema.optional(),
  护具: wornSchema.optional(),
  month: z.int().nonnegative(),
  sold: z.record(z.string().max(80), z.array(itemSchema).max(8)),
});
export type Inventory = z.infer<typeof bagSchema>;

export function inventory(s: CareerState): Inventory {
  return (
    s.expansion!.life.inventory ?? {
      counts: { 桂花糕: 2, 养心丹: 1, 竹节鞭: 1, 藤护腕: 1 },
      month: 0,
      sold: {},
    }
  );
}
function mutableBag(s: CareerState) {
  return (s.expansion!.life.inventory ??= inventory(s));
}
export function validateInventory(s: CareerState) {
  const raw = s.expansion!.life.inventory;
  if (raw === undefined) return;
  const bag = bagSchema.parse(raw);
  const invalid = () => {
    throw Error("背包、装备或交易记录无效");
  };
  if (bag.month > worldMonth(s)) invalid();
  for (const slot of ["武器", "护具"] as const) {
    const equipped = bag[slot];
    if (!equipped) continue;
    const item = catalogue.get(equipped.name);
    if (
      !item ||
      item.kind !== slot ||
      equipped.gain > item.bonus ||
      !bag.counts[equipped.name]
    )
      invalid();
  }
  for (const [id, list] of Object.entries(bag.sold)) {
    if (
      !s.people.some((p) => p.id === id) ||
      new Set(list).size !== list.length
    )
      invalid();
  }
}
function ensureLive(s: CareerState) {
  if (
    !s.expansion ||
    s.expansion.life.ending ||
    s.expansion.military.pending ||
    (s.prologue?.path === "martial" && s.prologue.battle)
  )
    throw Error("当前无法整理行装。");
}
function add(bag: Inventory, name: ItemName) {
  bag.counts[name] = (bag.counts[name] ?? 0) + 1;
}
export function giveLoot(s: CareerState, seed: number): string {
  const item = goods[(seed >>> 0) % goods.length];
  add(mutableBag(s), item.name);
  return item.name;
}
function note(s: CareerState, text: string) {
  s.history.push({
    id: "goods-" + s.history.length,
    month: s.month,
    kind: "interaction",
    text,
  });
  if (s.prologue) s.prologue.feedback = text;
}
export function useItem(state: CareerState, name: ItemName) {
  ensureLive(state);
  const s = structuredClone(state),
    bag = mutableBag(s),
    item = catalogue.get(name);
  const count = bag.counts[name];
  if (!item || !count) throw Error("背包中没有这件物品。");
  const p = s.player;
  if ("ability" in item) {
    const old = bag[item.kind];
    if (old) {
      const prev = catalogue.get(old.name)!;
      if ("ability" in prev)
        p.abilities[prev.ability] = Math.max(
          0,
          p.abilities[prev.ability] - old.gain,
        );
      delete bag[item.kind];
    }
    if (old?.name === name) {
      note(s, "卸下" + name + "，收回背包。");
    } else {
      const gain = Math.min(item.bonus, 100 - p.abilities[item.ability]);
      p.abilities[item.ability] += gain;
      bag[item.kind] = { name, gain };
      note(
        s,
        "装备" +
          name +
          "，" +
          (item.kind === "武器" ? "统率" : "洞察") +
          " +" +
          gain +
          "。",
      );
    }
  } else {
    const energy = Math.min(p.stress, item.stamina),
      health = Math.min(100 - p.health, item.health);
    if (!energy && !health) throw Error("当前无需补充，物品已留在背包中。");
    p.stress -= energy;
    p.health += health;
    if (count === 1) delete bag.counts[name];
    else bag.counts[name] = count - 1;
    note(s, "服用" + name + "，体力 +" + energy + "，健康 +" + health + "。");
  }
  return s;
}
// 各人每月换货，每类两件。标价和售罄记录不受翻页、相识或读档影响。
export function goodsFor(s: CareerState, id: string) {
  const month = worldMonth(s),
    bag = inventory(s);
  const sold = bag.month === month ? (bag.sold[id] ?? []) : [];
  const n =
    [...id].reduce(
      (v, ch) => (Math.imul(v, 31) + ch.charCodeAt(0)) >>> 0,
      s.seed,
    ) + month;
  return goods
    .filter((_, i) => i % 3 !== (n + Math.floor(i / 3)) % 3)
    .map((item, i) => ({
      ...item,
      price: Math.max(1, item.price + ((n + i) % 3) - 1),
      sold: sold.includes(item.name),
    }));
}
export function buyItem(state: CareerState, id: string, name: ItemName) {
  ensureLive(state);
  const seller = localGuests(state).find((p) => p.id === id);
  if (!seller) throw Error("卖家已不在此地。");
  const item = goodsFor(state, id).find((g) => g.name === name);
  if (!item || item.sold) throw Error("此物本月已售罄。");
  if (state.treasury.household < item.price)
    throw Error("家财不足，不能挪用公款。");
  const s = structuredClone(state),
    bag = mutableBag(s),
    month = worldMonth(s);
  if (month !== bag.month) {
    bag.sold = {};
    bag.month = month;
  }
  (bag.sold[id] ??= []).push(name);
  add(bag, name);
  s.treasury.household -= item.price;
  note(
    s,
    "向" + seller.name + "买下" + name + "，花费 " + item.price + " 两。",
  );
  return s;
}
