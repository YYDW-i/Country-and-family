import type { Faction, World } from "../core/types";
import { cities, codes, type State } from "./atlas";
import type { Realm, Theater } from "./realm";

// Civil registration and army totals use different years. See the historical notes.
// Per-seat population weights, garrison weights and productivity (1–5) are scenarios.
const baseline = {
  wei: [4432881, 420000, 160000],
  shu: [940000, 102000, 36000],
  wu: [2300000, 230000, 80000],
} as const;
const weights: Record<string, [number, number, number]> = {
  敦煌: [3, 4, 2],
  张掖: [6, 5, 3],
  武威: [9, 6, 4],
  金城: [7, 7, 3],
  天水: [10, 15, 3],
  长安: [32, 23, 5],
  洛阳: [48, 31, 5],
  上党: [13, 9, 3],
  太原: [15, 10, 4],
  蓟: [18, 11, 4],
  辽东: [9, 8, 3],
  乐浪: [4, 4, 2],
  邺: [38, 16, 5],
  许昌: [32, 18, 5],
  临淄: [33, 9, 5],
  下邳: [22, 11, 4],
  寿春: [16, 20, 4],
  合肥: [11, 19, 3],
  襄阳: [17, 22, 4],
  上庸: [5, 12, 2],
  武都: [5, 6, 2],
  汉中: [14, 15, 4],
  剑阁: [4, 8, 2],
  成都: [39, 14, 5],
  江州: [12, 6, 4],
  永安: [6, 8, 3],
  牂牁: [4, 3, 2],
  建宁: [7, 4, 3],
  永昌: [3, 2, 2],
  西陵: [5, 12, 2],
  江陵: [17, 18, 5],
  武昌: [18, 16, 5],
  柴桑: [9, 9, 4],
  建业: [30, 23, 5],
  吴: [32, 10, 5],
  会稽: [24, 9, 5],
  长沙: [19, 10, 4],
  武陵: [10, 8, 3],
  豫章: [22, 8, 4],
  建安: [8, 5, 3],
  苍梧: [6, 5, 3],
  番禺: [12, 6, 4],
  交趾: [11, 6, 4],
  九真: [5, 3, 2],
  日南: [2, 2, 1],
};
// Index is completed seasons of service. The last bucket holds everyone at 12+.
type Roll = number[];
interface Town {
  people: number;
  guard: Roll;
  drafted: number;
}
export interface Rolls {
  towns: Record<string, Town>;
  field: Record<State, Roll>;
}
export const headcount = (r: Roll) => r.reduce((s, n) => s + n, 0);
function portion(weights: number[], n: number) {
  const base = headcount(weights);
  if (!base) return weights.map(() => 0);
  let sum = 0;
  return weights.map((w) => {
    const old = Math.floor((sum * n) / base);
    sum += w;
    return Math.floor((sum * n) / base) - old;
  });
}
const initial = (count: number, trained: boolean) =>
  portion(
    trained
      ? [0, 3, 5, 6, 8, 12, 7, 8, 10, 10, 10, 8, 13]
      : [0, 6, 9, 10, 15, 16, 8, 8, 7, 6, 6, 5, 4],
    count,
  );
export function openRolls(owners: Realm["owner"]): Rolls {
  const rolls: Rolls = { towns: {}, field: { wei: [], shu: [], wu: [] } };
  for (const k of codes) {
    const towns = cities.filter((c) => c.nation === k);
    const [pop, total, field] = baseline[k];
    const people = portion(
      towns.map((c) => weights[c.name][0]),
      pop,
    );
    const guards = portion(
      towns.map((c) => weights[c.name][1]),
      total - field,
    );
    rolls.field[k] = initial(
      cities.some((c) => owners[c.name] === k) ? field : 0,
      true,
    );
    towns.forEach(
      ({ name }, i) =>
        (rolls.towns[name] = {
          people: people[i],
          guard: initial(guards[i], weights[name][1] >= 12),
          drafted: 0,
        }),
    );
  }
  return rolls;
}
export function checkRolls(data: Rolls) {
  const valid = (n: number) =>
    Number.isSafeInteger(n) && n >= 0 && n <= 50000000;
  const army = (a: Roll) =>
    Array.isArray(a) &&
    a.length === 13 &&
    a.every(valid) &&
    headcount(a) <= 50000000;
  if (
    !data ||
    codes.some((k) => !army(data.field?.[k])) ||
    cities.some(({ name }) => {
      const t = data.towns?.[name];
      return !t || !valid(t.people) || !valid(t.drafted) || !army(t.guard);
    })
  )
    throw Error("城邑户籍或军团兵籍损坏");
}
export const output = (r: Realm, name: string) =>
  Math.floor((r.rolls.towns[name].people * weights[name][2]) / 26000) +
  weights[name][2];
export function national(r: Realm, k: State) {
  const own = cities.filter((c) => r.owner[c.name] === k);
  const field = headcount(r.rolls.field[k]);
  const guards = own.reduce(
    (s, c) => s + headcount(r.rolls.towns[c.name].guard),
    0,
  );
  const people = own.reduce((s, c) => s + r.rolls.towns[c.name].people, 0);
  const income = own.reduce((s, c) => s + output(r, c.name), 0);
  return { people, field, guards, total: field + guards, income };
}
export function service(pool: Roll) {
  const n = headcount(pool);
  return {
    training: n ? pool.reduce((s, v, i) => s + v * (30 + 5 * i), 0) / n : 0,
    veteranPercent: n ? (100 * headcount(pool.slice(6))) / n : 0,
  };
}
function move(pool: Roll, n: number, target?: Roll) {
  if (!Number.isSafeInteger(n) || n < 0 || n > headcount(pool))
    throw Error("兵籍不足");
  portion(pool, n).forEach((v, i) => {
    pool[i] -= v;
    if (target) target[i] += v;
  });
}
export function transferTroops(
  r: Realm,
  name: string,
  n: number,
  direction: "in" | "out",
  k = r.player,
) {
  if (r.owner[name] !== k || r.threat || !Number.isSafeInteger(n) || n < 1)
    return false;
  const local = r.rolls.towns[name].guard,
    field = r.rolls.field[k];
  const [from, to] = direction === "in" ? [field, local] : [local, field];
  if (n > headcount(from) - (from === local ? 1 : 0)) return false;
  move(from, n, to);
  return true;
}
export const levyCost = (n: number) => Math.ceil(n / 10);
export function householdQuota(r: Realm, name: string) {
  const t = r.rolls.towns[name];
  const cap = Math.floor(
    ((t.people + t.drafted) * (5 + weights[name][2])) / 1000,
  );
  return Math.max(0, Math.min(cap - t.drafted, t.people));
}
export function availableLevy(r: Realm, name: string) {
  return Math.min(householdQuota(r, name), r.gold[r.owner[name]] * 10);
}
export function enlist(r: Realm, name: string, n: number, k = r.player) {
  if (
    r.owner[name] !== k ||
    r.threat ||
    !Number.isSafeInteger(n) ||
    n <= 0 ||
    n > availableLevy(r, name)
  )
    return false;
  const t = r.rolls.towns[name];
  t.people -= n;
  t.drafted += n;
  t.guard[0] += n;
  r.gold[k] -= levyCost(n);
  return true;
}
function age(a: Roll) {
  a[11] += a.pop()!;
  a.unshift(0);
}
export function grow(r: Realm) {
  for (const k of codes) age(r.rolls.field[k]);
  for (const { name } of cities) {
    const t = r.rolls.towns[name];
    age(t.guard);
    t.drafted = 0;
    t.people = Math.min(
      50000000,
      t.people + Math.floor((t.people * (6 + weights[name][2])) / 5000),
    );
  }
}
export function battlePool(t: Theater, side: Faction) {
  const defending = (side === "sheng") === t.defending;
  return defending
    ? t.realm.rolls.towns[t.to].guard
    : t.realm.rolls.field[t.realm.owner[t.from]];
}
export function committed(w: World, side: Faction) {
  return w.armies.reduce(
    (s, a) => s + (a.factionId === side ? a.initialStrength : 0),
    0,
  );
}
export function reserve(w: World, side: Faction) {
  const t = w.theater;
  // A defensive levy spends field money. Strategic gold was already used
  // for any seasonal recruits and must not be charged again.
  if (t?.defending && side === "sheng")
    return Math.max(0, householdQuota(t.realm, t.to) - (t.levied ?? 0));
  return w.theater
    ? Math.max(0, headcount(battlePool(w.theater, side)) - committed(w, side))
    : Infinity;
}
export function battleBudget(t: Theater, side: Faction) {
  const r = t.realm,
    defending = (side === "sheng") === t.defending;
  const k = r.owner[defending ? t.to : t.from];
  const aid = r.pact?.kind === "joint" && (r.pact.a === k || r.pact.b === k);
  return {
    money: 850 + (defending ? r.walls[t.to] * 200 : 0) + (aid ? 400 : 0),
    income: 35 + Math.min(50, Math.floor(national(r, k).income / 10)),
  };
}
export function fieldSize(r: Realm, from: string, to: string) {
  const field = headcount(r.rolls.field[r.owner[from]]);
  const guard = headcount(r.rolls.towns[to].guard);
  return Math.min(
    field,
    Math.max(6000, Math.floor(guard * 1.2)),
    Math.max(18000, Math.floor(field * 0.38)),
    80000,
  );
}
export function losses(
  r: Realm,
  from: string,
  to: string,
  attack: number,
  defense: number,
) {
  const pool = r.rolls.field[r.owner[from]],
    guard = r.rolls.towns[to].guard;
  move(pool, Math.min(attack, headcount(pool)));
  move(guard, Math.min(defense, headcount(guard)));
}
export function changeGarrison(
  r: Realm,
  from: string,
  to: string,
  survivors: number,
) {
  const local = r.rolls.towns[to].guard;
  move(local, headcount(local), r.rolls.field[r.owner[to]]);
  const field = r.rolls.field[r.owner[from]];
  move(
    field,
    Math.min(headcount(field), Math.max(1, Math.floor(survivors * 0.25))),
    local,
  );
}
