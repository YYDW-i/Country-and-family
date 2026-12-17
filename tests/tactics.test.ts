import { it, expect } from "vitest";
import { createWorld } from "../src/core/world";
import { issueAttack, issueOrder } from "../src/core/commands";
import { step, advance } from "../src/core/engine";
import { resolveCombat } from "../src/systems/combat";
import { updateIntelligence } from "../src/systems/intelligence";
import { defenseFormation, chargeMultiplier } from "../src/systems/tactics";
import { serialize, deserialize } from "../src/persistence/save";
import { nextCampaign } from "../src/systems/growth";
it("助跑不足被截住时转为普通进攻和冷却，不永久停在冲锋中", () => {
  const w = cavalry(),
    a = w.armies[0],
    b = w.armies[1];
  b.position = { x: 31, y: 60 };
  updateIntelligence(w);
  issueAttack(w, "sheng", [a.id], b.id);
  a.orders[0].kind = "charge";
  a.charge = {
    orderId: a.orders[0].id,
    phase: "charging",
    progress: 100,
    runup: 2,
    impactUntil: 0,
    readyAt: 600,
  };
  resolveCombat(w);
  expect(a.charge.phase).toBe("cooldown");
  expect(a.orders[0].kind).toBe("attack");
  expect(chargeMultiplier(w, a)).toBe(1);
});
it("跨战役整备清理冲锋冷却与上一战交战反馈", () => {
  const w = cavalry(),
    a = w.armies[0];
  w.tick = 10000;
  w.phase = "report";
  w.result = { winner: "sheng", reason: "胜利", tick: 10000 };
  a.charge = {
    orderId: "old",
    phase: "cooldown",
    progress: 100,
    runup: 4,
    impactUntil: 9000,
    readyAt: 10600,
  };
  const n = nextCampaign(w);
  expect(n.armies.find((c) => c.id === a.id)!.charge).toBeUndefined();
});
it("蓄势期间目标阵亡不会永久锁死后续冲锋", () => {
  const w = cavalry(),
    a = w.armies[0],
    b = w.armies[1];
  issueAttack(w, "sheng", [a.id], b.id, false, "charge");
  for (let i = 0; i < 10; i++) step(w);
  b.cohorts.forEach((c) => (c.count = 0));
  updateIntelligence(w);
  step(w);
  step(w);
  expect(a.charge?.phase).not.toBe("preparing");
  const next = structuredClone(b);
  next.id = "n-new";
  next.cohorts.forEach((c) => {
    c.id += "new";
    c.count = 500;
  });
  w.armies.push(next);
  updateIntelligence(w);
  expect(issueAttack(w, "sheng", [a.id], next.id, false, "charge").ok).toBe(
    true,
  );
});
it("冲锋途中存档和倍速重放一致，拒绝损坏冲锋数据", () => {
  const a = cavalry();
  issueAttack(a, "sheng", ["s3"], "n0", false, "charge");
  advance(a, 5, 1, false);
  const b = deserialize(serialize(a));
  advance(a, 10, 1, false);
  advance(b, 2.5, 4, false);
  expect(a).toEqual(b);
  a.armies[0].charge!.progress = 200;
  expect(() => deserialize(serialize(a))).toThrow("冲锋");
});
function cavalry() {
  const w = createWorld();
  w.armies = [w.armies[3], w.armies[6]];
  w.armies[0].position = { x: 30, y: 60 };
  w.armies[1].position = { x: 44, y: 60 };
  w.armies[0].cohorts.forEach((c) => (c.troopType = "lightCavalry"));
  w.difficulty = "easy";
  updateIntelligence(w);
  return w;
}
it("步兵防御为方阵，防御倍率1.5，骑兵无法结步兵方阵", () => {
  const w = createWorld();
  issueOrder(w, "sheng", ["s0"], "defend");
  expect(defenseFormation(w.armies[0])).toBe(1.5);
  issueOrder(w, "sheng", ["s3"], "defend");
  expect(defenseFormation(w.armies[3])).toBe(1.15);
});
it("步兵不能冲锋，骑兵蓄势期间保持位置，暂停不蓄力", () => {
  const w = cavalry();
  w.armies[0].cohorts.forEach((c) => (c.troopType = "heavyInfantry"));
  expect(issueAttack(w, "sheng", ["s3"], "n0", false, "charge").ok).toBe(false);
  w.armies[0].cohorts.forEach((c) => (c.troopType = "lightCavalry"));
  expect(issueAttack(w, "sheng", ["s3"], "n0", false, "charge").ok).toBe(true);
  for (let i = 0; i < 20; i++) step(w);
  expect(w.armies[0].position).toEqual({ x: 30, y: 60 });
  const before = structuredClone(w);
  advance(w, 10, 4, true);
  expect(w).toEqual(before);
  expect(w.armies[0].charge?.progress).toBeGreaterThan(0);
});
it("骑兵助跑接敌触发冲锋冲击且无法反复点击刷新", () => {
  const w = cavalry(),
    a = w.armies[0];
  issueAttack(w, "sheng", [a.id], "n0", false, "charge");
  for (let i = 0; i < 500 && a.charge?.phase !== "impact"; i++) step(w);
  expect(
    a.charge?.phase,
    JSON.stringify({
      charge: a.charge,
      p: a.position,
      status: a.status,
      enemy: w.armies[1].position,
      order: a.orders[0],
      combat: a.combat,
    }),
  ).toBe("impact");
  expect(a.charge!.runup).toBeGreaterThanOrEqual(4);
  expect(chargeMultiplier(w, a)).toBe(1.85);
  expect(a.stamina).toBeLessThan(85);
  expect(issueAttack(w, "sheng", [a.id], "n0", false, "charge").ok).toBe(false);
  for (let i = 0; i < 31; i++) step(w);
  expect(chargeMultiplier(w, a)).toBe(1);
});
it("侧击与背击显示明确加成，背击伤害高于正面", () => {
  const front = createWorld(),
    rear = createWorld();
  for (const w of [front, rear]) {
    w.armies = [w.armies[0], w.armies[6]];
    w.armies[1].position = { x: 30, y: 60 };
    w.armies[1].facing = 0;
  }
  front.armies[0].position = { x: 31, y: 60 };
  rear.armies[0].position = { x: 29, y: 60 };
  resolveCombat(front);
  resolveCombat(rear);
  expect(rear.armies[0].combat?.direction).toBe("rear");
  expect(rear.armies[0].combat?.directionMultiplier).toBe(1.25);
  expect(rear.armies[0].combat!.outgoing).toBeGreaterThan(
    front.armies[0].combat!.outgoing,
  );
});
