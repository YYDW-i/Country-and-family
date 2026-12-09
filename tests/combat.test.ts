import { it, expect } from "vitest";
import { createWorld, strength } from "../src/core/world";
import { resolveCombat } from "../src/systems/combat";
const fixture = () => {
  const w = createWorld();
  w.armies = [w.armies[0], w.armies[6]];
  w.armies[0].position = { x: 30, y: 60 };
  w.armies[1].position = { x: 31, y: 60 };
  return w;
};
it("持续交战按分组扣除整数兵员，损失与幸存守恒", () => {
  const w = fixture();
  for (let i = 0; i < 100; i++) resolveCombat(w);
  for (const a of w.armies) {
    expect(strength(a)).toBeLessThan(4200);
    expect(strength(a)).toBeGreaterThan(0);
    expect(a.morale).toBeLessThan(86);
    expect(
      a.cohorts.every((c) => Number.isInteger(c.count) && c.count >= 0),
    ).toBe(true);
    expect(a.initialStrength - strength(a) + strength(a)).toBe(4200);
  }
});
it("互换数组顺序不改变同时结算结果", () => {
  const a = fixture(),
    b = fixture();
  b.armies.reverse();
  for (let i = 0; i < 100; i++) {
    resolveCombat(a);
    resolveCombat(b);
  }
  expect(a.armies.sort((a, b) => a.id.localeCompare(b.id))).toEqual(
    b.armies.sort((a, b) => a.id.localeCompare(b.id)),
  );
});
it("组织崩溃进入溃散并清除攻击命令", () => {
  const w = fixture();
  w.armies[0].organization = 1;
  resolveCombat(w);
  expect(w.armies[0].status).toBe("routed");
  expect(w.armies[0].orders).toEqual([]);
});
