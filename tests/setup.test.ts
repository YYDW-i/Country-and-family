import { it, expect } from "vitest";
import { createWorld, strength, veterans, average } from "../src/core/world";
import { applyArmySetup } from "../src/systems/setup";
it("军营直接设兵种、人数、老兵比例和训练，不扣资源或消耗时间", () => {
  const w = createWorld();
  w.phase = "camp";
  const resources = structuredClone(w.resources),
    other = structuredClone(w.armies[1]);
  const result = applyArmySetup(w, [
    {
      armyId: "s0",
      troopType: "archers",
      count: 5000,
      veteranPercent: 60,
      training: 90,
    },
  ]);
  expect(result.ok).toBe(true);
  expect(strength(w.armies[0])).toBe(5000);
  expect(veterans(w.armies[0])).toBe(3000);
  expect(average(w.armies[0], "training")).toBe(90);
  expect(w.armies[0].cohorts.every((c) => c.troopType === "archers")).toBe(
    true,
  );
  expect(w.resources).toEqual(resources);
  expect(w.campDays).toBe(0);
  expect(w.armies[1]).toEqual(other);
});
it("非法配置整批拒绝，战中不能配置，支持0%和100%老兵", () => {
  const w = createWorld(),
    config = {
      armyId: "s0",
      troopType: "heavyInfantry" as const,
      count: 1000,
      veteranPercent: 0,
      training: 0,
    };
  expect(applyArmySetup(w, [config]).ok).toBe(false);
  w.phase = "camp";
  const before = structuredClone(w);
  expect(
    applyArmySetup(w, [config, { ...config, armyId: "s1", count: -5 }]).ok,
  ).toBe(false);
  expect(w).toEqual(before);
  expect(applyArmySetup(w, [config]).ok).toBe(true);
  expect(veterans(w.armies[0])).toBe(0);
  expect(
    applyArmySetup(w, [{ ...config, veteranPercent: 100, training: 100 }]).ok,
  ).toBe(true);
  expect(veterans(w.armies[0])).toBe(1000);
});
