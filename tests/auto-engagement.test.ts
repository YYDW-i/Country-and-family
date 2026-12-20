import { it, expect } from "vitest";
import { createWorld, strength } from "../src/core/world";
import { step } from "../src/core/engine";
import { issueOrder, issueAttack } from "../src/core/commands";
import { resolveCombat } from "../src/systems/combat";
import { updateIntelligence } from "../src/systems/intelligence";
it("自动目标失踪后尊重玩家追加的具名攻击目标", () => {
  const w = duel(),
    manual = structuredClone(w.armies[1]),
    near = structuredClone(manual);
  manual.id = "n-manual";
  manual.cohorts.forEach((c) => (c.id += "m"));
  manual.position = { x: 40, y: 60 };
  near.id = "n-near";
  near.cohorts.forEach((c) => (c.id += "z"));
  near.position = { x: 30, y: 50 };
  w.armies.push(manual, near);
  step(w);
  issueAttack(w, "sheng", ["s0"], manual.id, true);
  w.armies[1].position = { x: 100, y: 60 };
  updateIntelligence(w);
  step(w);
  expect(w.armies[0].orders[0].targetArmyId).toBe(manual.id);
  expect(w.armies[0].orders[0].source).toBe("manual");
});
it("自动目标失去视野后改打新遭遇的可见敌军", () => {
  const w = duel(),
    b = structuredClone(w.armies[1]);
  b.id = "n-new";
  b.cohorts.forEach((c) => (c.id += "new"));
  b.position = { x: 100, y: 60 };
  w.armies.push(b);
  step(w);
  expect(w.armies[0].orders[0].targetArmyId).toBe("n0");
  w.armies[1].position = { x: 100, y: 60 };
  b.position = { x: 30, y: 50 };
  updateIntelligence(w);
  for (let i = 0; i < 20; i++) step(w);
  expect(w.armies[0].orders[0].targetArmyId).toBe("n-new");
});
it("敌军实际执行撤退时，防御军团只在射程内还击而不追出阵位", () => {
  const w = duel(),
    a = w.armies[0],
    b = w.armies[1];
  b.position = { x: 32, y: 60 };
  issueOrder(w, "sheng", [a.id], "defend");
  issueOrder(w, "shuo", [b.id], "retreat", { x: 45, y: 60 });
  for (let i = 0; i < 200; i++) step(w);
  expect(a.position).toEqual({ x: 30, y: 60 });
  expect(b.position.x).toBeGreaterThan(33);
  expect(strength(b)).toBeLessThan(4200);
  expect(a.orders[0].kind).toBe("defend");
});
function duel() {
  const w = createWorld();
  w.armies = [w.armies[0], w.armies[6]];
  w.map.cells.fill("plain");
  w.armies[0].position = { x: 30, y: 60 };
  w.armies[1].position = { x: 34, y: 60 };
  w.difficulty = "easy";
  return w;
}
it("同兵种同属性同地形正面对战，双方伤亡完全一致，无阵营伤害加成", () => {
  const w = duel();
  w.armies[1].position = { x: 32, y: 60 };
  for (let i = 0; i < 150; i++) resolveCombat(w);
  expect(strength(w.armies[0])).toBe(strength(w.armies[1]));
  expect(strength(w.armies[0])).toBeLessThan(4200);
});
it("双方待命军团遭遇后主动接敌并造成双方伤亡", () => {
  const w = duel();
  for (let i = 0; i < 150; i++) step(w);
  for (const a of w.armies) {
    expect(a.orders[0]?.kind).toBe("attack");
    expect(a.orders[0]?.targetArmyId).toBeTruthy();
    expect(strength(a)).toBeLessThan(4200);
  }
  expect(w.armies[0].position.x).toBeGreaterThan(30);
  expect(w.armies[1].position.x).toBeLessThan(34);
});
it("自动进攻会追击逃离射程的可见敌军", () => {
  const w = duel();
  for (let i = 0; i < 100; i++) step(w);
  const a = w.armies[0];
  w.armies[1].position = { x: 40, y: 60 };
  updateIntelligence(w);
  const x = a.position.x;
  for (let i = 0; i < 50; i++) step(w);
  expect(a.position.x).toBeGreaterThan(x);
  expect(a.orders[0].targetArmyId).toBe("n0");
});
it("防御会还击，但敌军离开后保持原地且不自动追击", () => {
  const w = duel();
  w.armies[1].position = { x: 31, y: 60 };
  issueOrder(w, "sheng", ["s0"], "defend");
  for (let i = 0; i < 50; i++) step(w);
  expect(strength(w.armies[1])).toBeLessThan(4200);
  w.armies[1].position = { x: 45, y: 60 };
  issueOrder(w, "shuo", ["n0"], "defend");
  updateIntelligence(w);
  for (let i = 0; i < 100; i++) step(w);
  expect(w.armies[0].position).toEqual({ x: 30, y: 60 });
  expect(w.armies[0].orders[0].kind).toBe("defend");
});
it("骑兵冲锋目标消灭后自动接续进攻新的可见敌军", () => {
  const w = duel(),
    a = w.armies[0],
    b = w.armies[1];
  a.cohorts.forEach((c) => (c.troopType = "lightCavalry"));
  b.position = { x: 42, y: 60 };
  const other = structuredClone(b);
  other.id = "n-new";
  other.cohorts.forEach((c) => (c.id += "new"));
  other.position = { x: 44, y: 65 };
  w.armies.push(other);
  updateIntelligence(w);
  issueAttack(w, "sheng", [a.id], b.id, false, "charge");
  for (let i = 0; i < 10; i++) step(w);
  b.cohorts.forEach((c) => (c.count = 0));
  updateIntelligence(w);
  for (let i = 0; i < 15; i++) step(w);
  expect(a.orders[0]?.kind).toBe("charge");
  expect(a.charge?.phase).toBe("preparing");
  expect(a.orders[0]?.targetArmyId).toBe("n-new");
});
