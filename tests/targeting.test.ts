import { it, expect } from "vitest";
import { createWorld, strength } from "../src/core/world";
import { issueOrder, issueAttack } from "../src/core/commands";
import { step } from "../src/core/engine";
import { updateIntelligence } from "../src/systems/intelligence";
import { resolveCombat } from "../src/systems/combat";
import { serialize, deserialize } from "../src/persistence/save";
import { useUI } from "../src/store/ui";
function duel() {
  const w = createWorld();
  w.armies = [w.armies[0], w.armies[6]];
  const [a, b] = w.armies;
  a.position = { x: 30, y: 60 };
  b.position = { x: 36, y: 60 };
  b.cohorts.forEach((c) => (c.troopType = "archers"));
  w.difficulty = "easy";
  updateIntelligence(w);
  return w;
}
it("近战受弓箭攻击后继续接敌，双方均承担战损", () => {
  const w = duel();
  issueOrder(w, "sheng", ["s0"], "attack", { x: 36, y: 60 });
  // 弓弩兵能边射边退，重步兵持续追击仍能在战场内接敌。
  for (let i = 0; i < 420 && strength(w.armies[1]) === 4200; i++) step(w);
  expect(w.armies[0].position.x).toBeGreaterThan(32);
  expect(strength(w.armies[0])).toBeLessThan(4200);
  expect(strength(w.armies[1])).toBeLessThan(4200);
});
it("明确锁定敌军，优先攻击目标，不对范围内所有敌军均摊", () => {
  const w = duel();
  w.armies[1].position = { x: 31, y: 60 };
  const b = structuredClone(w.armies[1]);
  b.id = "n-extra";
  b.cohorts.forEach((c) => (c.id += "-extra"));
  b.position = { x: 30, y: 61 };
  w.armies.push(b);
  updateIntelligence(w);
  expect(issueAttack(w, "sheng", ["s0"], "n0").ok).toBe(true);
  expect(w.armies[0].orders[0].targetArmyId).toBe("n0");
  for (let i = 0; i < 100; i++) resolveCombat(w);
  expect(strength(w.armies[1])).toBeLessThan(4200);
  expect(strength(b)).toBe(4200);
  expect(deserialize(serialize(w)).armies[0].orders[0].targetArmyId).toBe("n0");
});
it("只追踪可见位置，失去视野不读取敌军隐藏坐标", () => {
  const w = duel();
  issueAttack(w, "sheng", ["s0"], "n0");
  w.armies[1].position = { x: 40, y: 60 };
  updateIntelligence(w);
  step(w);
  expect(w.armies[0].orders[0].target.x).toBe(40);
  w.armies[1].position = { x: 110, y: 60 };
  updateIntelligence(w);
  step(w);
  expect(w.armies[0].orders[0].target.x).toBe(40);
  expect(issueAttack(w, "sheng", ["s0"], "n0").ok).toBe(false);
});
it("切换军团保留自己的军令输入模式", () => {
  useUI.getState().setOrderMode(["s0"], "attack");
  useUI.getState().setOrderMode(["s1"], "defend");
  useUI.getState().select(["s0"]);
  expect(useUI.getState().orderModes.s0).toBe("attack");
  useUI.getState().select(["s1"]);
  expect(useUI.getState().orderModes.s1).toBe("defend");
});
