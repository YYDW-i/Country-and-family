import { expect, it } from "vitest";
import { createWorld, strength } from "../src/core/world";
import { step } from "../src/core/engine";
import * as merge from "../src/systems/reorganization";
import { distance } from "../src/systems/map";
import { serialize, deserialize } from "../src/persistence/save";
function pair() {
  const w = createWorld();
  w.map.cells.fill("plain");
  const a = w.armies[0],
    b = structuredClone(a);
  a.position = { x: 30, y: 60 };
  b.id = "same-type";
  b.name = "另一军团";
  b.position = { x: 43, y: 60 };
  b.cohorts.forEach((c, i) => (c.id = `same-type-${i}`));
  w.armies = [a, b];
  w.difficulty = "easy";
  return { w, a, b };
}
it("六格内湿地可直接通行时，不因快速道路绕远而拒绝合并", () => {
  const { w, a, b } = pair();
  w.map.cells.fill("marsh");
  a.position = { x: 30.5, y: 60.5 };
  b.position = { x: 36.5, y: 60.5 };
  for (let y = 56; y <= 60; y++) {
    w.map.cells[y * 128 + 30] = "road";
    w.map.cells[y * 128 + 36] = "road";
  }
  for (let x = 30; x <= 36; x++) w.map.cells[56 * 128 + x] = "road";
  const ids = [a.id, b.id];
  expect(merge.mergeProblem(w, ids)).toBe("");
  merge.mergeBattleArmies(w, ids, a.name);
  expect(w.armies).toHaveLength(1);
});
it("刚超过六格的两军不会一面显示距离6.0格一面拒绝合并", () => {
  const { w, a, b } = pair();
  b.position = { x: 36.02, y: 60 };
  expect(merge.mergeProblem(w, [a.id, b.id])).toContain("6.02格");
});
it("单选合并入口与实际合并资格分开，不再用两军距离禁用入口", () => {
  const { w, a, b } = pair();
  expect(typeof merge.mergeEntryProblem).toBe("function");
  expect(merge.mergeEntryProblem(w, [a.id])).toBe("");
  expect(merge.mergeEntryProblem(w, [a.id, b.id])).toBe("");
  expect(merge.mergeProblem(w, [a.id, b.id])).toContain("须靠近");
});
it("下令会合原地防御并真实行军，近距确认仍保持人数和来源", () => {
  const { w, a, b } = pair();
  a.food = 80;
  b.food = 40;
  a.cohorts[0].origin = "red1";
  b.cohorts[0].origin = "red3";
  const before = [{ ...a.position }, { ...b.position }],
    n = strength(a) + strength(b);
  const result = merge.issueMergeRendezvous(w, [a.id, b.id]);
  expect(result.ok, result.message).toBe(true);
  expect([a.position, b.position]).toEqual(before);
  expect(a.orders[0].kind).toBe("defend");
  expect(b.orders[0].kind).toBe("move");
  expect(b.orders[0].path.length).toBeGreaterThan(0);
  expect(() => deserialize(serialize(w))).not.toThrow();
  for (let i = 0; i < 250; i++) step(w);
  expect(a.position).toEqual(before[0]);
  expect(distance(a.position, b.position)).toBeLessThanOrEqual(6);
  expect(merge.mergeProblem(w, [a.id, b.id])).toBe("");
  merge.mergeBattleArmies(w, [a.id, b.id], "会合合军");
  expect(w.armies).toHaveLength(1);
  expect(strength(w.armies[0])).toBe(n);
  expect(w.armies[0].cohorts.some((c) => c.origin === "red1")).toBe(true);
  expect(w.armies[0].cohorts.some((c) => c.origin === "red3")).toBe(true);
});
it("没有渡口的河道阻断会合，失败保持世界和军令不变", () => {
  const { w, a, b } = pair();
  for (let y = 0; y < 128; y++) w.map.cells[y * 128 + 36] = "river";
  const before = JSON.stringify(w),
    p = merge.planMergeRendezvous(w, [a.id, b.id]);
  expect(p.ok).toBe(false);
  expect(merge.issueMergeRendezvous(w, [a.id, b.id]).ok).toBe(false);
  expect(JSON.stringify(w)).toBe(before);
});
it("隔河须绕真实渡口会合，不因直线接近而瞬间合并", () => {
  const { w, a, b } = pair();
  b.position = { x: 35, y: 60 };
  for (let y = 0; y < 128; y++) w.map.cells[y * 128 + 33] = "river";
  w.map.cells[90 * 128 + 33] = "bridge";
  expect(merge.mergeProblem(w, [a.id, b.id])).toContain("地形不连通");
  const p = merge.planMergeRendezvous(w, [a.id, b.id]);
  expect(p.ok).toBe(true);
  if (p.ok) {
    expect(p.path.some((q) => q.y >= 90)).toBe(true);
    expect(p.path.length).toBeGreaterThan(30);
  }
  const issued = merge.issueMergeRendezvous(w, [a.id, b.id]);
  expect(issued.ok, issued.message).toBe(true);
  expect(b.position).toEqual({ x: 35, y: 60 });
});
it("不兼容兵种、溃散与隐蔽状态都给明确原因，不能借会合绕过", () => {
  const { w, a, b } = pair();
  b.cohorts.forEach((c) => (c.troopType = "archers"));
  expect(merge.planMergeRendezvous(w, [a.id, b.id]).ok).toBe(false);
  b.cohorts.forEach((c) => (c.troopType = "heavyInfantry"));
  b.status = "routed";
  expect(merge.planMergeRendezvous(w, [a.id, b.id]).ok).toBe(false);
  b.status = "idle";
  b.ambush = {
    phase: "hidden",
    orderId: "h",
    progress: 100,
    expiresAt: 0,
    impactUntil: 0,
  };
  expect(merge.planMergeRendezvous(w, [a.id, b.id]).ok).toBe(false);
});
it("会合计划只考虑已知友军和地形，不使用隐蔽敌军坐标", () => {
  const { w, a, b } = pair(),
    enemy = structuredClone(a);
  enemy.id = "hidden-enemy";
  enemy.factionId = "shuo";
  enemy.ambush = {
    phase: "hidden",
    orderId: "h",
    progress: 100,
    expiresAt: 0,
    impactUntil: 0,
  };
  w.armies.push(enemy);
  enemy.position = { x: 34, y: 60 };
  const first = merge.planMergeRendezvous(w, [a.id, b.id]);
  enemy.position = { x: 34, y: 68 };
  expect(merge.planMergeRendezvous(w, [a.id, b.id])).toEqual(first);
});
it("兵员组容量已超上限时不会先诱导会合后再拒绝合并", () => {
  const { w, a, b } = pair();
  a.cohorts = Array.from({ length: 255 }, (_, i) => ({
    ...a.cohorts[0],
    id: `many-${i}`,
    count: 1,
  }));
  const p = merge.planMergeRendezvous(w, [a.id, b.id]);
  expect(p.ok).toBe(false);
  if (!p.ok) expect(p.message).toContain("容量");
});
it("会合替换突袭命令时立即清理状态，存档不会保留失效突袭", () => {
  const { w, a, b } = pair();
  a.orders = [
    {
      id: "old-ambush",
      kind: "attack",
      target: { x: 100, y: 100 },
      issuedAt: 0,
      path: [],
      state: "active",
    },
  ];
  a.ambush = {
    phase: "attacking",
    orderId: "old-ambush",
    progress: 100,
    expiresAt: 300,
    impactUntil: 0,
  };
  expect(merge.issueMergeRendezvous(w, [a.id, b.id]).ok).toBe(true);
  expect(a.ambush).toBeUndefined();
  expect(() => deserialize(serialize(w))).not.toThrow();
});
