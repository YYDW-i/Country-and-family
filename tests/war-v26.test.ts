import { it, expect } from "vitest";
import { createWorld, strength } from "../src/core/world";
import { issueOrder, issueAttack } from "../src/core/commands";
import { step } from "../src/core/engine";
import { serialize, deserialize } from "../src/persistence/save";
import {
  initEconomy,
  dispatchConvoy,
  headquarters,
  updateEconomy,
  updateFoodStatus,
  CONVOY_INTERVAL,
} from "../src/systems/economy";
import {
  convoyQuote,
  DEFAULT_RATIONS,
  validRations,
} from "../src/systems/rations";
import { updateLogistics, surrounded } from "../src/systems/logistics";
import { updateIntelligence, observe } from "../src/systems/intelligence";
import { resolveCombat, battlePower } from "../src/systems/combat";
import { createTraining } from "../src/systems/training";
import { nextLongMarch } from "../src/history/campaign";
import {
  attributeKeys,
  splitBattleArmy,
  mergeBattleArmies,
} from "../src/systems/reorganization";
import { updateAI } from "../src/systems/ai";
import { HQ_HP } from "../src/systems/structures";
function field() {
  const w = createTraining("linchuan", "annihilate", 128);
  w.phase = "battle";
  w.map.cells.fill("plain");
  const a = w.armies[0],
    b = w.armies[6];
  w.armies = [a, b];
  a.position = { x: 34.5, y: 60.5 };
  b.position = { x: 92.5, y: 60.5 };
  const base = headquarters(w, "sheng")!;
  base.position = { x: 20.5, y: 60.5 };
  const home = headquarters(w, "shuo")!;
  home.position = { x: 105.5, y: 60.5 };
  return { w, a, b, base, home, e: w.economy! };
}
it("自定天数、千人日价和进位，全天按时间扣粮，余粮耗尽时双方同时断粮", () => {
  const { w, a, b } = field();
  const r = { capacity: 1.5, load: 0.8, price: 12 };
  expect(convoyQuote(4000, r)).toEqual({ cargo: 3200, cost: 39 });
  expect(convoyQuote(1, r).cost).toBe(1);
  expect(convoyQuote(1000, { ...r, load: 0.7, price: 10 }).cost).toBe(7);
  for (const invalid of [
    { load: 1.6 },
    { capacity: -1 },
    { price: 0 },
    { load: 0.15 },
    { price: NaN },
  ])
    expect(validRations({ ...r, ...invalid })).toBe(false);
  const zero = { money: 0, income: 0 };
  initEconomy(w, { sheng: zero, shuo: zero }, r);
  b.cohorts[0].count = 100;
  expect(a.food).toBe(1.5);
  for (w.tick = 1; w.tick <= 1440; w.tick++) updateLogistics(w);
  expect(a.food).toBeCloseTo(0.5, 8);
  expect(b.food).toBeCloseTo(0.5, 8);
  for (; w.tick <= 2160; w.tick++) updateLogistics(w);
  for (const army of [a, b])
    expect(army).toMatchObject({
      food: 0,
      status: "routed",
      autoResting: false,
    });
});
it("每八小时按需发车，余额不够大军时能先补给小军", () => {
  const { w, a, e } = field();
  const second = structuredClone(a);
  second.id = "s1";
  second.position.y += 8;
  second.cohorts[0].count = 1000;
  second.cohorts[1].count = 0;
  w.armies.push(second);
  a.food = 1;
  second.food = 2;
  e.accounts.sheng = { money: 5, income: 0 };
  w.tick = 300;
  updateEconomy(w);
  expect(e.convoys).toHaveLength(0);
  w.tick = CONVOY_INTERVAL;
  updateEconomy(w);
  expect(e.convoys).toHaveLength(1);
  expect(e.convoys[0]).toMatchObject({ armyId: second.id, cargo: 500 });
  expect(e.accounts.sheng.money).toBe(0);
});
it("同车截获按实际人数折算，近旁经过不会劫车，途中损失兵员不改变载量", () => {
  for (const n of [1050, 2100, 8400]) {
    const { w, a, b, e } = field();
    a.food = 1;
    b.food = 1;
    b.cohorts[0].count = n;
    b.cohorts[1].count = 0;
    expect(dispatchConvoy(w, "sheng", a.id).ok).toBe(true);
    a.cohorts[0].count = 1;
    b.position = { x: 23.5, y: 63 };
    for (w.tick = 1; w.tick <= 10; w.tick++) updateEconomy(w);
    expect(e.convoys[0].cargo).toBe(2100);
    b.position.y = 60.5;
    updateEconomy(w);
    expect(b.food).toBeCloseTo(1 + 2100 / n);
    expect(e.convoys).toHaveLength(0);
  }
});
it("旧战局的军团、详细情报与在途车同步换算，只转换一次，坏数据拒读", () => {
  const { w, a, b, e } = field();
  a.food = 2;
  dispatchConvoy(w, "sheng", a.id);
  a.food = 50;
  b.food = 75;
  b.position.x = a.position.x + 8;
  updateIntelligence(w);
  Reflect.deleteProperty(e, "rations");
  Reflect.deleteProperty(e.convoys[0], "cargo");
  const loaded = deserialize(serialize(w));
  expect(loaded.economy?.rations).toEqual(DEFAULT_RATIONS);
  expect(loaded.armies[0].food).toBe(2);
  expect(loaded.intelligence.sheng[b.id].food).toBe(3);
  expect(loaded.economy?.convoys[0].cargo).toBe(1200);
  expect(deserialize(serialize(loaded)).economy).toEqual(loaded.economy);
  const rules = loaded.economy!.rations;
  rules.load = 6;
  expect(() => deserialize(serialize(loaded))).toThrow();
  rules.load = 1;
  loaded.armies[0].food = 4.1;
  expect(() => deserialize(serialize(loaded))).toThrow();
  loaded.armies[0].food = 2;
  loaded.economy!.convoys[0].cargo = 0;
  expect(() => deserialize(serialize(loaded))).toThrow();
});
it("长征换章沿用自定义粮制，对继承部队只扣8%容量", () => {
  const w = createWorld("lm-ruijin");
  const r = { capacity: 7, load: 1, price: 8 };
  initEconomy(w, undefined, r);
  const a = w.armies[0];
  a.food = 3;
  w.result = { winner: "sheng", tick: 1, reason: "到达" };
  w.phase = "report";
  const next = nextLongMarch(w);
  expect(next.economy?.rations).toEqual(r);
  expect(next.armies.find((x) => x.id === a.id)?.food).toBeCloseTo(2.44);
  expect(next.armies.every((x) => x.food <= 7)).toBe(true);
  expect(deserialize(serialize(next)).economy!.rations).toEqual(r);
});
it("体力为零时停步自动休整，恢复后接着走，交战中不恢复", () => {
  const { w, a, b } = field();
  a.stamina = 0;
  expect(issueOrder(w, "sheng", [a.id], "move", { x: 60, y: 60 }).ok).toBe(
    true,
  );
  const pos = { ...a.position };
  step(w);
  expect(a.position).toEqual(pos);
  expect(a.autoResting).toBe(true);
  expect(a.stamina).toBeCloseTo(0.035);
  step(w);
  expect(a.position).not.toEqual(pos);
  expect(a.autoResting).toBe(false);
  b.position = { ...a.position };
  a.stamina = 0;
  step(w);
  expect(a.stamina).toBe(0);
  expect(a.autoResting).toBe(false);
});
it("设伏、潜伏、待命自动休整，驻防半速恢复，士气最多自然恢复至100", () => {
  for (const kind of ["ambush", "defend", "rest", null] as const) {
    const { w, a } = field();
    w.map.cells[60 * 128 + 34] = "forest";
    if (kind) expect(issueOrder(w, "sheng", [a.id], kind).ok).toBe(true);
    a.stamina = a.organization = 50;
    a.morale = 99.99;
    for (let i = 0; i < 23; i++) step(w);
    expect(a.autoResting).toBe(kind !== "defend");
    const factor = kind === "defend" ? 0.5 : 1;
    expect(a.stamina).toBeCloseTo(50 + 23 * 0.035 * factor);
    expect(a.organization).toBeCloseTo(50 + 23 * 0.035 * 0.65 * factor);
    expect(a.morale).toBe(100);
    if (kind === "ambush") expect(a.ambush?.phase).toBe("hidden");
    a.morale = 114;
    step(w);
    expect(a.morale).toBe(114);
  }
});
it("远程受击者不会休整，敌我脱战后无当前交战指示", () => {
  const { w, a, b } = field();
  b.cohorts.forEach((c) => (c.troopType = "archers"));
  b.position.x = a.position.x + 5;
  issueOrder(w, "sheng", [a.id], "defend");
  a.stamina = 70;
  step(w);
  expect(b.status).toBe("fighting");
  expect(a.autoResting).toBe(false);
  expect(a.stamina).toBeLessThan(70);
  const exhausted = a.stamina;
  b.position.x += 38;
  step(w);
  expect(b.status).not.toBe("fighting");
  expect(a.autoResting).toBe(false);
  expect(a.status).toBe("defending");
  expect(a.stamina).toBeCloseTo(exhausted + 0.0175);
  expect(b.combat?.tick).not.toEqual(w.tick);
});
it("歼灭后士气突破100并提高攻击，死者清除交战、目标和军令，不重复计奖", () => {
  const { w, a, b } = field();
  a.morale = 100;
  b.position.x = a.position.x + 1;
  const power = battlePower(a, 4);
  a.morale = 130;
  expect(battlePower(a, 4) / power).toBeCloseTo(1.255);
  a.morale = 100;
  b.cohorts[0].count = 1;
  b.cohorts[1].count = 0;
  b.lossCarry = 0.9999;
  updateIntelligence(w);
  resolveCombat(w);
  expect(strength(b)).toBe(0);
  expect(a.morale).toBeGreaterThan(111);
  expect(b.status).not.toBe("fighting");
  expect(b.combat).toBeUndefined();
  expect(observe(w, "sheng").contacts).toHaveLength(0);
  const after = a.morale;
  resolveCombat(w);
  expect(a.morale).toBe(after);
  expect(deserialize(serialize(w)).armies[0].morale).toBe(after);
});
it("追击实际移动才鼓舞，撤退降士气，双侧夹击有惩罚，单侧及溃军无效", () => {
  const { w, a, b } = field();
  b.position.x = a.position.x + 10;
  updateIntelligence(w);
  a.morale = b.morale = 100;
  expect(issueOrder(w, "shuo", [b.id], "retreat", { x: 85, y: 60 }).ok).toBe(
    true,
  );
  expect(issueAttack(w, "sheng", [a.id], b.id).ok).toBe(true);
  expect(a.morale).toBe(100);
  step(w);
  expect(a.morale).toBeGreaterThan(100);
  expect(b.morale).toBeLessThan(100);
  b.position = { x: a.position.x + 5, y: a.position.y };
  const other = structuredClone(b);
  other.id = "n2";
  other.position.x = a.position.x - 5;
  w.armies.push(other);
  expect(surrounded(w, a)).toBe(true);
  const before = a.morale;
  w.tick = 10;
  updateLogistics(w);
  expect(a.morale).toBeCloseTo(before - 0.65);
  other.status = "routed";
  expect(surrounded(w, a)).toBe(false);
  other.status = "idle";
  other.position.x = a.position.x + 3;
  expect(surrounded(w, a)).toBe(false);
});
it("分合守恒，粮食和高士气不会越界，断粮后撤销自动休整", () => {
  const { w, a } = field();
  a.morale = 120;
  const options = {
    frontName: a.name,
    rearName: "护军",
    frontCounts: Object.fromEntries(a.cohorts.map((c) => [c.id, c.count / 2])),
    frontAttributes: Object.fromEntries(attributeKeys.map((k) => [k, a[k]])),
  };
  options.frontAttributes.food = 5;
  expect(() => splitBattleArmy(w, a.id, options)).toThrow();
  options.frontAttributes.food = 4;
  options.frontAttributes.morale = 130;
  const rearId = splitBattleArmy(w, a.id, options);
  expect(w.armies.at(-1)?.morale).toBe(110);
  mergeBattleArmies(w, [a.id, rearId], a.name);
  expect(deserialize(serialize(w)).armies[0]).toMatchObject({
    food: 4,
    morale: 120,
  });
  const army = w.armies[0];
  army.food = 0;
  army.autoResting = true;
  updateFoodStatus(w, army);
  expect(army.autoResting).toBe(false);
});
it("大营受袭时打断旧命令，失守后低粮也会回防，夺回后恢复收入和派车", () => {
  const { w, b, home, e } = field();
  b.position.x = 75;
  b.food = 0.7;
  issueOrder(w, "shuo", [b.id], "attack", { x: 40, y: 50 });
  e.bases.shuo.hp = HQ_HP - 10;
  w.tick = 29;
  step(w);
  expect(b.orders[0]).toMatchObject({ kind: "move", target: home.position });
  home.owner = "sheng";
  e.bases.shuo = { hp: HQ_HP, capturedIncome: 60 };
  e.accounts.sheng.income = 120;
  e.accounts.shuo = { money: 0, income: 0 };
  issueOrder(w, "shuo", [b.id], "attack", { x: 40, y: 50 });
  updateAI(w);
  expect(b.orders[0]).toMatchObject({
    kind: "attack",
    targetSiteId: home.id,
    target: home.position,
  });
  for (let i = 0; i < 900 && home.owner === "sheng"; i++) step(w);
  expect(headquarters(w, "shuo")).toBe(home);
  expect(e.accounts.shuo.income).toBe(60);
  expect(e.accounts.sheng.income).toBe(60);
  for (let i = 0; i < 60; i++) step(w);
  expect(dispatchConvoy(w, "shuo", b.id).ok).toBe(true);
});
