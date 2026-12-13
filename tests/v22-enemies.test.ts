import { expect, it } from "vitest";
import { createWorld, strength } from "../src/core/world";
import type { Army, World } from "../src/core/types";
import { updateAI } from "../src/systems/ai";
import { updateIntelligence } from "../src/systems/intelligence";
import { distance, findPath, passable } from "../src/systems/map";
import {
  deployMarchEnemies,
  marchEnemyBriefing,
} from "../src/history/enemyDeployment";
import { issueOrder } from "../src/core/commands";
import { step } from "../src/core/engine";
import { serialize, deserialize } from "../src/persistence/save";

function historyFixture() {
  const w = createWorld("lm-zunyi");
  w.map.cells.fill("plain");
  w.armies = [w.armies[0], w.armies.find((a) => a.factionId === "shuo")!];
  w.armies[0].position = { x: 20, y: 20 };
  const positions = {
    west: { x: 40, y: 300 },
    city: { x: 280, y: 110 },
    north: { x: 190, y: 100 },
    south: { x: 190, y: 260 },
    pass: { x: 300, y: 300 },
  };
  for (const f of w.map.facilities)
    if (f.id in positions)
      f.position = { ...positions[f.id as keyof typeof positions] };
  const a = w.armies[1];
  a.position = { x: 280, y: 110 };
  w.intelligence = { sheng: {}, shuo: {} };
  return { w, a };
}
function state(
  a: Army,
  role: "main" | "guard" | "flank",
  objectiveId?: string,
) {
  Object.assign(a, {
    ai: {
      role,
      objectiveId,
      decisionAt: 0,
      splitUsed: true,
      recovering: false,
      ambushUntil: 1200,
    },
  });
}
function refresh(w: World) {
  updateIntelligence(w);
  updateAI(w);
}

it("长征敌军无已见目标时守备真实任务目标，不统一远赴红军旧出发地", () => {
  const { w, a } = historyFixture();
  state(a, "main");
  refresh(w);
  expect(a.orders[0]?.kind).toBe("defend");
  expect(
    distance(
      a.orders[0].target,
      w.map.facilities.find((f) => f.id === "city")!.position,
    ),
  ).toBeLessThan(8);
});

it("已分配渡口的守备队保持通路，阵营共享的远方目标不能把它调离", () => {
  const { w, a } = historyFixture();
  a.position = { x: 190, y: 100 };
  state(a, "guard", "north");
  const scout = structuredClone(a);
  scout.id = "near-scout";
  scout.cohorts.forEach((c) => (c.id += "-scout"));
  scout.position = { x: 45, y: 100 };
  w.armies[0].position = { x: 40, y: 100 };
  w.armies.push(scout);
  refresh(w);
  expect(a.orders[0]?.kind).toBe("defend");
  expect(distance(a.orders[0].target, { x: 190, y: 100 })).toBeLessThan(8);
});

it("历史机动队按指定公共路线锚点前进，不去固定west", () => {
  const { w, a } = historyFixture();
  a.position = { x: 310, y: 280 };
  state(a, "flank", "north");
  refresh(w);
  expect(distance(a.orders[0].target, { x: 190, y: 100 })).toBeLessThan(8);
});

it("有局部可见目标时守军仍会还击，不以守渡为由忽略接敌", () => {
  const { w, a } = historyFixture();
  a.position = { x: 190, y: 100 };
  state(a, "guard", "north");
  w.armies[0].position = { x: 184, y: 100 };
  refresh(w);
  expect(a.orders[0]?.targetArmyId).toBe(w.armies[0].id);
});

it("历史守备计划对未被观察的红军位置变化不敏感", () => {
  const { w, a } = historyFixture();
  state(a, "main");
  const shifted = structuredClone(w);
  shifted.armies[0].position = { x: 350, y: 350 };
  refresh(w);
  refresh(shifted);
  expect(shifted.armies[1].orders).toEqual(w.armies[1].orders);
  expect(shifted.aiLog).toEqual(w.aiLog);
});

it("依手工地理锚点部署分散守备与机动，不重建人数、不刷补给、不涂改地形", () => {
  const { w, a } = historyFixture(),
    b = structuredClone(a);
  b.id = "second-enemy";
  b.cohorts.forEach((c) => (c.id += "-second"));
  w.armies.push(b);
  const before = w.armies
    .filter((a) => a.factionId === "shuo")
    .map((a) => ({
      count: strength(a),
      food: a.food,
      training: a.cohorts[0].training,
    }));
  const terrain = [...w.map.cells];
  deployMarchEnemies(w, [
    { facilityId: "north", role: "guard", position: { x: 196, y: 100 } },
    { facilityId: "city", role: "flank", position: { x: 250, y: 130 } },
  ]);
  expect(a.position).toEqual({ x: 196, y: 100 });
  expect(b.position).toEqual({ x: 250, y: 130 });
  expect(a.ai?.objectiveId).toBe("north");
  expect(a.orders[0].kind).toBe("defend");
  expect(b.ai?.objectiveId).toBe("city");
  expect(b.orders[0].kind).toBe("attack");
  expect(
    w.armies
      .filter((a) => a.factionId === "shuo")
      .map((a) => ({
        count: strength(a),
        food: a.food,
        training: a.cohorts[0].training,
      })),
  ).toEqual(before);
  expect(w.map.cells).toEqual(terrain);
  expect(Object.keys(w.intelligence.sheng)).toHaveLength(0);
});

it("重复锚点会合法散开，堵塞地形不会被部署函数抹成平地", () => {
  const { w, a } = historyFixture(),
    b = structuredClone(a);
  b.id = "second-enemy";
  b.cohorts.forEach((c) => (c.id += "-second"));
  w.armies.push(b);
  deployMarchEnemies(w, [{ facilityId: "north", role: "guard" }]);
  expect(distance(a.position, b.position)).toBeGreaterThanOrEqual(3);
  expect(passable(w.map, a.position)).toBe(true);
  expect(passable(w.map, b.position)).toBe(true);
  expect(findPath(w.map, a.position, b.position).length).toBeGreaterThan(0);
  w.map.cells.fill("mountain");
  const before = [...w.map.cells];
  expect(() =>
    deployMarchEnemies(w, [{ facilityId: "north", role: "guard" }]),
  ).toThrow("合法站位");
  expect(w.map.cells).toEqual(before);
});

it("沿目标通路实际行军会发现守军并产生交火，不再与全体敌军错开", () => {
  const { w, a } = historyFixture(),
    player = w.armies[0];
  player.position = { x: 245, y: 110 };
  w.longMarch!.initialStrength = strength(player);
  deployMarchEnemies(w, [{ facilityId: "city", role: "main" }]);
  issueOrder(w, "sheng", [player.id], "move", { x: 280, y: 110 });
  const initial = strength(a) + strength(player);
  let seen = false;
  for (let i = 0; i < 650 && !w.result; i++) {
    step(w);
    seen ||= !!w.intelligence.sheng[a.id]?.current;
  }
  expect(seen).toBe(true);
  expect(strength(a) + strength(player)).toBeLessThan(initial);
});

it("自然险境的敌情说明明确东侧松潘封锁，不能以空白计数冒充无敌", () => {
  expect(marchEnemyBriefing("lm-snow")).toContain("松潘");
  expect(marchEnemyBriefing("lm-snow")).toContain("绕开");
  expect(marchEnemyBriefing("lm-snow")).not.toContain("必须歼敌");
});

it("部署任务和合法站位存读后继续保持，依然只显示实际观察", () => {
  const { w, a } = historyFixture();
  deployMarchEnemies(w, [
    { facilityId: "north", role: "guard", position: { x: 196, y: 100 } },
  ]);
  const saved = deserialize(serialize(w)),
    b = saved.armies.find((b) => b.id === a.id)!;
  expect(b.ai?.objectiveId).toBe("north");
  expect(b.position).toEqual(a.position);
  updateIntelligence(saved);
  updateAI(saved);
  expect(b.ai?.objectiveId).toBe("north");
  expect(b.orders[0].kind).toBe("defend");
  expect(saved.intelligence.sheng[a.id]?.current).not.toBe(true);
});

it("守备被诱出阻击范围后边还击边回位，不沿附近诱饵无限追远", () => {
  const { w, a } = historyFixture();
  a.position = { x: 245, y: 100 };
  state(a, "guard", "north");
  a.status = "fighting";
  w.armies[0].position = { x: 250, y: 100 };
  refresh(w);
  expect(a.orders[0].kind).toBe("move");
  expect(distance(a.orders[0].target, { x: 190, y: 100 })).toBeLessThan(8);
});
