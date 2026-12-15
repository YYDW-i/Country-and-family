import { it, expect } from "vitest";
import { createTraining } from "../src/systems/training";
import { strength } from "../src/core/world";
import { serialize, deserialize } from "../src/persistence/save";
import { step } from "../src/core/engine";
import { checkVictory } from "../src/systems/campaign";
import { updateLogistics } from "../src/systems/logistics";
import { updateIntelligence, observe } from "../src/systems/intelligence";
import {
  raiseArmy,
  recruitCost,
  maxRecruitCount,
  buildFort,
  FORT_BUILD_TICKS,
  FORT_HP,
  FORT_DEFENSE,
  fortDefense,
  headquarters,
  dispatchConvoy,
  HQ_HP,
  updateEconomy,
  CONVOY_INTERVAL,
} from "../src/systems/economy";

function battle() {
  const w = createTraining("linchuan", "annihilate", 128);
  w.phase = "battle";
  w.map.cells.fill("plain");
  w.armies = [w.armies[0], w.armies[6]];
  const [a, b] = w.armies;
  const e = w.economy!;
  e.accounts.sheng = { money: 950, income: 33 };
  e.accounts.shuo = { money: 600, income: 50 };
  return { w, a, b, e };
}
it("按钱数确定人数，向上取整，坏输入与超支都不扣款", () => {
  const { w, e } = battle();
  const max = maxRecruitCount(950);
  expect(max).toBe(3166);
  expect(recruitCost(max)).toBe(950);
  for (const n of [max + 1, 0, -1, 0.5, NaN, Infinity, 100001])
    expect(raiseArmy(w, "sheng", "archers", n).ok).toBe(false);
  expect(e.accounts.sheng.money).toBe(950);
  expect(raiseArmy(w, "sheng", "archers", max).ok).toBe(true);
  expect(e.accounts.sheng.money).toBe(0);
  const army = deserialize(serialize(w)).armies.at(-1)!;
  expect(strength(army)).toBe(max);
  expect(army.cohorts[0]).toMatchObject({
    troopType: "archers",
    battleStartCount: max,
  });
});
it("敌方断粮后持续掉士气、组织和兵员，近距离情报呈现断粮，远处保密", () => {
  const { w, a, b, e } = battle();
  e.accounts.shuo = { money: 0, income: 0 };
  b.food = 0.001;
  a.position = { x: b.position.x - 9, y: b.position.y };
  for (let i = 0; i < 60; i++) {
    w.tick++;
    updateLogistics(w);
  }
  expect(b).toMatchObject({
    status: "routed",
    food: 0,
    orders: [],
    supplied: false,
  });
  expect(b.morale).toBeLessThan(80);
  expect(b.organization).toBeLessThan(85);
  expect(strength(b)).toBeLessThan(4200);
  updateIntelligence(w);
  expect(observe(w, "sheng").contacts[0].food).toBe(0);
  a.position.x -= 6;
  updateIntelligence(w);
  expect(observe(w, "sheng").contacts[0].food).toBeUndefined();
  for (let i = 0; i < 1200; i++) {
    w.tick++;
    updateLogistics(w);
  }
  expect(strength(b)).toBe(0);
  checkVictory(w);
  expect(w.result?.winner).toBe("sheng");
});
it("同车粮按抵达时兵力折算，小军也无法从断粮一车补满", () => {
  const { w, a } = battle();
  a.position = { ...headquarters(w, "sheng")!.position };
  for (const n of [500, 2000, 6000]) {
    a.food = 0;
    a.cohorts[0].count = 2000;
    a.cohorts[1].count = 0;
    expect(dispatchConvoy(w, "sheng", a.id).ok).toBe(true);
    a.cohorts[0].count = n;
    a.cohorts[1].count = 0;
    w.tick++;
    updateLogistics(w);
    expect(a.food).toBeCloseTo(1000 / n);
    expect(a.food).toBeLessThan(4);
  }
});
it("远程筑垒有工期，保护沿线，存档续建，受击可毁", () => {
  const { w, a, b, e } = battle();
  const p = { x: 72, y: 25 };
  expect(buildFort(w, "sheng", p, Math.PI / 2).ok).toBe(true);
  expect(buildFort(w, "sheng", p, NaN).ok).toBe(false);
  a.position = { x: 72, y: 30 };
  expect(fortDefense(w, a)).toBe(1);
  for (let i = 1; i < FORT_BUILD_TICKS; i++) {
    w.tick++;
    updateEconomy(w);
  }
  expect(fortDefense(w, a)).toBe(1);
  const loaded = deserialize(serialize(w));
  loaded.tick++;
  updateEconomy(loaded);
  expect(fortDefense(loaded, a)).toBe(FORT_DEFENSE);
  a.position = { x: 75, y: 25 };
  expect(fortDefense(loaded, a)).toBe(1);
  expect(e.forts[0].hp).toBe(FORT_HP);
  loaded.armies[1].position = { ...p };
  loaded.tick++;
  updateEconomy(loaded);
  expect(loaded.economy!.forts[0].hp).toBeLessThan(FORT_HP);
  for (let i = 0; i < FORT_HP; i++) {
    loaded.tick++;
    updateEconomy(loaded);
  }
  expect(
    loaded.economy!.forts.filter((f) => f.factionId === "sheng"),
  ).toHaveLength(0);
  expect(b.status).toBe("idle");
});
it.each(["sheng", "shuo"] as const)(
  "攻破 %s 大营后只划转一次，停止发车，夺回只恢复该营收入",
  (loser) => {
    const { w, e } = battle();
    const winner = loser === "sheng" ? "shuo" : "sheng";
    const base = headquarters(w, loser)!;
    const attacker = w.armies.find((a) => a.factionId === winner)!;
    const defender = w.armies.find((a) => a.factionId === loser)!;
    const income = e.accounts[loser].income;
    attacker.position = { ...base.position };
    checkVictory(w);
    expect(base.owner).toBe(loser);
    expect(e.bases[loser].hp).toBeLessThan(HQ_HP);
    const hp = e.bases[loser].hp;
    defender.position = { ...base.position };
    checkVictory(w);
    expect(e.bases[loser].hp).toBe(hp);
    defender.position = { x: 40, y: 35 };
    for (let i = 0; i < HQ_HP && base.owner === loser; i++) checkVictory(w);
    checkVictory(w);
    expect(base.owner).toBe(winner);
    expect(e.accounts[winner]).toEqual({ money: 1550, income: 83 });
    expect(e.accounts[loser]).toEqual({ money: 0, income: 0 });
    defender.food = 1;
    expect(dispatchConvoy(w, loser, defender.id).ok).toBe(false);
    w.tick = CONVOY_INTERVAL - 1;
    step(w);
    expect(e.convoys.some((c) => c.factionId === loser)).toBe(false);
    expect(deserialize(serialize(w)).economy).toEqual(e);
    attacker.position = { x: 65, y: 20 };
    defender.position = { ...base.position };
    for (let i = 0; i < HQ_HP && base.owner === winner; i++) checkVictory(w);
    expect(base.owner).toBe(loser);
    expect(e.accounts[loser]).toEqual({ money: 0, income });
    expect(e.accounts[winner].income).toBe(83 - income);
  },
);

it("兼容旧版已完工工事，拒绝损坏的工期、方向和大营耐久", () => {
  const { w, e } = battle();
  const old = JSON.parse(JSON.stringify(w));
  delete old.economy.bases;
  old.economy.forts.push({ position: { x: 55, y: 20 }, factionId: "sheng" });
  const loaded = deserialize(serialize(old)).economy!;
  expect(loaded.bases.sheng.hp).toBe(HQ_HP);
  expect(loaded.forts[0]).toMatchObject({
    angle: 0,
    progress: FORT_BUILD_TICKS,
    hp: FORT_HP,
  });
  buildFort(w, "sheng", { x: 10, y: 10 });
  for (const data of [
    { hp: -1 },
    { hp: FORT_HP + 1 },
    { progress: 0.2 },
    { progress: FORT_BUILD_TICKS + 1 },
    { angle: 4 },
  ]) {
    const broken = structuredClone(w);
    Object.assign(broken.economy!.forts[0], data);
    expect(() => deserialize(serialize(broken))).toThrow("工事");
  }
  e.bases.shuo.hp = -1;
  expect(() => deserialize(serialize(w))).toThrow("大本营");
});
it("高收入合并可存读，受损大营的攻势可跨存档继续", () => {
  const { w, a, e } = battle();
  for (const account of Object.values(e.accounts)) account.income = 999999;
  a.position = { ...headquarters(w, "shuo")!.position };
  checkVictory(w);
  const loaded = deserialize(serialize(w));
  expect(loaded.economy!.bases.shuo.hp).toBe(HQ_HP - 5);
  for (let i = 1; i < HQ_HP / 5; i++) checkVictory(loaded);
  expect(deserialize(serialize(loaded)).economy!.accounts.sheng.income).toBe(
    1999998,
  );
});
it("工事施工中也会受损，断粮军团不能继续破坏", () => {
  const { w, b, e } = battle();
  buildFort(w, "sheng", b.position);
  w.tick = 1;
  updateEconomy(w);
  expect(e.forts[0].hp).toBe(FORT_HP - 5);
  b.food = 0;
  b.status = "routed";
  w.tick++;
  updateEconomy(w);
  expect(e.forts[0].hp).toBe(FORT_HP - 5);
});

it("攻破恰逢发车时刻，失守方不能再发新车", () => {
  const { w, a, b, e } = battle();
  e.bases.shuo.hp = 1;
  a.position = { ...headquarters(w, "shuo")!.position };
  b.position = { x: 56, y: 24 };
  b.food = 1.2;
  w.tick = CONVOY_INTERVAL - 1;
  step(w);
  expect(headquarters(w, "shuo")).toBeUndefined();
  expect(e.convoys.some((c) => c.factionId === "shuo")).toBe(false);
  expect(e.accounts.shuo).toEqual({ money: 0, income: 0 });
  expect(e.accounts.sheng.income).toBe(83);
});
