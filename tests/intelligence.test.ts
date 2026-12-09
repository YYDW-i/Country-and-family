import { it, expect } from "vitest";
import { createWorld } from "../src/core/world";
import { observe, updateIntelligence } from "../src/systems/intelligence";
import { updateLogistics } from "../src/systems/logistics";
it("不可见设施的易手与占领进度不泄漏到地图", () => {
  const w = createWorld();
  const f = w.map.facilities.find((f) => f.id === "north")!;
  f.owner = "shuo";
  f.capture = -50;
  updateIntelligence(w);
  const s = observe(w, "sheng");
  expect(s.map.facilities.find((f) => f.id === "north")!.owner).toBeNull();
  expect(s.map.facilities.find((f) => f.id === "north")!.capture).toBe(0);
});
it("未知军团位置不出现在玩家快照且历史情报不随敌军移动", () => {
  const w = createWorld();
  updateIntelligence(w);
  expect(observe(w, "sheng").contacts).toEqual([]);
  w.armies[6].position = { x: 43, y: 45 };
  updateIntelligence(w);
  expect(observe(w, "sheng").contacts[0].position).toEqual({ x: 43, y: 45 });
  w.tick = 100;
  w.armies[6].position = { x: 110, y: 60 };
  updateIntelligence(w);
  const c = observe(w, "sheng").contacts[0];
  expect(c.position).toEqual({ x: 43, y: 45 });
  expect(c.current).toBe(false);
  expect(c.seenAt).toBe(0);
  expect(observe(w, "sheng").armies.every((a) => a.factionId === "sheng")).toBe(
    true,
  );
});
it("观察快照不能修改真实战场", () => {
  const w = createWorld();
  const s = observe(w, "sheng");
  s.armies[0].position.x = 999;
  expect(w.armies[0].position.x).toBe(32);
});
it("断粮先消耗携带储备且有限仓储不会凭空增加", () => {
  const w = createWorld(),
    a = w.armies[0];
  a.supplied = false;
  w.map.facilities.forEach((f) => (f.food = 0));
  const before = a.food;
  updateLogistics(w);
  expect(a.food).toBeLessThan(before);
  expect(a.cohorts.reduce((n, c) => n + c.count, 0)).toBe(4200);
  a.status = "resting";
  a.stamina = 30;
  updateLogistics(w);
  expect(a.stamina).toBeGreaterThan(30);
});
