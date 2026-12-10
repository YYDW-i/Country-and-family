import { expect, it } from "vitest";
import * as commands from "../src/core/commands";
import { createWorld, strength } from "../src/core/world";
import { step, advance } from "../src/core/engine";
import { updateIntelligence, observe } from "../src/systems/intelligence";
import { canStrike, resolveCombat } from "../src/systems/combat";
import { controlAt } from "../src/systems/territory";
import { checkVictory } from "../src/systems/campaign";
import { updateLogistics } from "../src/systems/logistics";
import { serialize, deserialize } from "../src/persistence/save";
import { splitBattleArmy, attributeKeys } from "../src/systems/reorganization";
import type { World } from "../src/core/types";
import { terrainAt } from "../src/systems/map";
function field(type: "forest" | "hill" = "forest") {
  const w = createWorld(),
    a = w.armies[0],
    b = w.armies.find((a) => a.id === "n0")!;
  w.armies = [a, b];
  w.map.cells.fill("plain");
  for (let y = 57; y <= 63; y++)
    for (let x = 29; x <= 34; x++) w.map.cells[y * 128 + x] = type;
  a.position = { x: 32, y: 60 };
  b.position = { x: 50, y: 60 };
  return { w, a, b };
}
function conceal(w: World, id: string) {
  expect(commands.issueOrder(w, "sheng", [id], "ambush").ok).toBe(true);
  for (let i = 0; i < 20; i++) step(w);
  expect(w.armies.find((a) => a.id === id)!.ambush?.phase).toBe("hidden");
}
function launch(w: World, ids: string[], target: string) {
  const fn = (
    commands as unknown as { issueAmbushAttack?: typeof commands.issueAttack }
  ).issueAmbushAttack;
  expect(fn).toBeTypeOf("function");
  return fn!(w, "sheng", ids, target);
}
it("丘陵和森林可就地埋伏，准备受暂停约束且不自动攻击", () => {
  for (const type of ["forest", "hill"] as const) {
    const { w, a } = field(type);
    expect(commands.issueOrder(w, "sheng", [a.id], "ambush").ok).toBe(true);
    advance(w, 10, 4, true);
    expect(a.ambush?.phase).toBe("preparing");
    for (let i = 0; i < 19; i++) step(w);
    expect(a.ambush?.phase).toBe("preparing");
    step(w);
    expect(a.ambush?.phase).toBe("hidden");
    expect(a.orders[0].kind).toBe("ambush");
  }
});
it("平地、陡峰、近敌、交战或溃散不能进入埋伏", () => {
  for (const kind of ["plain", "mountain", "enemy", "fighting", "routed"]) {
    const { w, a, b } = field();
    if (kind === "plain" || kind === "mountain")
      w.map.cells[60 * 128 + 32] = kind;
    if (kind === "enemy") {
      b.position.x = 37;
      updateIntelligence(w);
    }
    if (kind === "fighting" || kind === "routed") a.status = kind;
    expect(commands.issueOrder(w, "sheng", [a.id], "ambush").ok, kind).toBe(
      false,
    );
    expect(a.ambush).toBeUndefined();
  }
});
it("准备时受到弓箭攻击会中断，潜伏部队饥饿覆灭后清除状态", () => {
  const { w, a, b } = field();
  b.position.x = 40.8;
  b.cohorts.forEach((c) => (c.troopType = "archers"));
  updateIntelligence(w);
  expect(commands.issueOrder(w, "sheng", [a.id], "ambush").ok).toBe(true);
  step(w);
  expect(a.ambush).toBeUndefined();
  const quiet = field();
  conceal(quiet.w, quiet.a.id);
  quiet.a.cohorts.forEach((c, i) => (c.count = i ? 0 : 1));
  quiet.a.food = 0;
  quiet.a.supplied = false;
  quiet.w.map.facilities.forEach((f) => (f.food = 0));
  quiet.w.tick = 60;
  updateLogistics(quiet.w);
  expect(strength(quiet.a)).toBe(0);
  expect(quiet.a.ambush).toBeUndefined();
});
it("可以先行军到林地，抵达后才准备；准备时敌军靠近会打断", () => {
  const { w, a, b } = field();
  a.position = { x: 24, y: 60 };
  expect(
    commands.issueOrder(w, "sheng", [a.id], "ambush", { x: 32, y: 60 }).ok,
  ).toBe(true);
  for (let i = 0; i < 10; i++) step(w);
  expect(a.ambush?.progress).toBe(0);
  for (let i = 0; i < 1000 && a.ambush?.phase !== "hidden"; i++) step(w);
  expect(a.ambush?.phase).toBe("hidden");
  commands.issueOrder(w, "sheng", [a.id], "defend");
  b.position = { x: 50, y: 60 };
  expect(commands.issueOrder(w, "sheng", [a.id], "ambush").ok).toBe(true);
  b.position = { x: 37, y: 60 };
  step(w);
  expect(a.ambush).toBeUndefined();
});
it("隐蔽时只留敌方旧报，不实时泄漏位置，敌我均不会自动攻击", () => {
  const { w, a, b } = field();
  updateIntelligence(w);
  const old = structuredClone(w.intelligence.shuo[a.id]);
  conceal(w, a.id);
  a.position.x = 32.5;
  b.position = { x: 33.8, y: 60 };
  updateIntelligence(w);
  expect(w.intelligence.shuo[a.id].current).toBe(false);
  expect(w.intelligence.shuo[a.id].position).toEqual(old.position);
  expect(
    observe(w, "shuo").contacts.some((c) => c.id === a.id && c.current),
  ).toBe(false);
  expect(canStrike(w, b, a)).toBe(false);
  expect(canStrike(w, a, b)).toBe(false);
  const counts = w.armies.map(strength);
  resolveCombat(w);
  expect(w.armies.map(strength)).toEqual(counts);
});
it("隐蔽部队不提供控制、占领或支援集结，仍消耗粮食", () => {
  const { w, a } = field();
  conceal(w, a.id);
  expect(controlAt(w, a.position)).toBeNull();
  const f = w.map.facilities.find((f) => f.id === "north")!;
  f.position = { ...a.position };
  f.owner = null;
  checkVictory(w);
  expect(f.capture).toBe(0);
  const c = structuredClone(a);
  c.id = "routed-friend";
  c.position = { x: 36, y: 60 };
  c.ambush = undefined;
  c.orders = [];
  c.status = "routed";
  c.morale = 0;
  c.organization = 0;
  c.cohorts.forEach((c, i) => (c.id = `routed-${i}`));
  w.armies.push(c);
  w.tick = 21;
  a.supplied = false;
  const food = a.food;
  updateLogistics(w);
  expect(c.status).toBe("routed");
  expect(a.food).toBeLessThan(food);
});
it("主动伏击指定6格敌军，立即现身并规划侧翼路线，不瞬移", () => {
  const { w, a, b } = field();
  conceal(w, a.id);
  b.position = { x: 35.8, y: 60 };
  b.facing = 0;
  updateIntelligence(w);
  const from = { ...a.position };
  expect(launch(w, [a.id], b.id).ok).toBe(true);
  expect(a.position).toEqual(from);
  expect(a.ambush?.phase).toBe("attacking");
  expect(a.orders[0].targetArmyId).toBe(b.id);
  expect(a.orders[0].destination!.y).not.toBe(b.position.y);
  expect(w.intelligence.shuo[a.id].current).toBe(true);
});
it("首次侧翼接触触发3秒突袭，加成仅作用指定目标，结束后恢复普通战斗", () => {
  const { w, a, b } = field();
  conceal(w, a.id);
  b.position = { x: 35.8, y: 60 };
  updateIntelligence(w);
  expect(launch(w, [a.id], b.id).ok).toBe(true);
  a.position = { ...a.orders[0].destination! };
  a.orders[0].path = [];
  b.facing = Math.atan2(
    a.position.y - b.position.y,
    a.position.x - b.position.x,
  );
  const ordinary = structuredClone(w);
  delete ordinary.armies[0].ambush;
  resolveCombat(w);
  resolveCombat(ordinary);
  expect(a.combat?.ambushMultiplier).toBe(1.3);
  expect(a.combat!.directionMultiplier).toBeGreaterThanOrEqual(1.12);
  expect(a.combat!.outgoing / ordinary.armies[0].combat!.outgoing).toBeCloseTo(
    1.3 * 1.12,
  );
  w.tick = a.ambush!.impactUntil;
  resolveCombat(w);
  expect(a.combat?.ambushMultiplier ?? 1).toBe(1);
});
it("绕侧途中提前接敌立即突袭，不会等走完路线才还击", () => {
  const { w, a, b } = field();
  conceal(w, a.id);
  b.position = { x: 33.8, y: 60 };
  updateIntelligence(w);
  expect(launch(w, [a.id], b.id).ok).toBe(true);
  expect(a.orders[0].path.length).toBeGreaterThan(0);
  resolveCombat(w);
  expect(a.combat?.outgoing).toBeGreaterThan(0);
  expect(a.ambush?.phase).toBe("impact");
  expect(a.combat?.ambushMultiplier).toBe(1.3);
});
it("伏击条件不合格不会暴露：过远、旧报、混入未隐蔽部队、无侧翼路线", () => {
  for (const kind of ["far", "old", "mixed", "path"]) {
    const { w, a, b } = field();
    conceal(w, a.id);
    b.position = { x: 35.8, y: 60 };
    if (kind === "far") b.position.x = 39;
    if (kind === "old") b.position.x = 100;
    if (kind === "path")
      for (let y = 0; y < 128; y++) w.map.cells[y * 128 + 34] = "river";
    const ids = [a.id];
    if (kind === "mixed") {
      const c = structuredClone(a);
      c.id = "other";
      c.ambush = undefined;
      c.status = "idle";
      c.orders = [];
      w.armies.push(c);
      ids.push(c.id);
    }
    updateIntelligence(w);
    expect(launch(w, ids, b.id).ok, kind).toBe(false);
    expect(a.ambush?.phase).toBe("hidden");
  }
});
it("真实临川河边的侧翼终点必须能近战，不会到位却隔河无法攻击", () => {
  const w = createWorld(),
    a = w.armies[0],
    b = w.armies.find((a) => a.id === "n0")!;
  w.armies = [a, b];
  w.difficulty = "easy";
  a.position = { x: 64.5, y: 10.5 };
  b.position = { x: 90, y: 60 };
  conceal(w, a.id);
  b.position = { x: 69.5, y: 13.5 };
  b.facing = 0;
  commands.issueOrder(w, "shuo", [b.id], "defend");
  updateIntelligence(w);
  const result = launch(w, [a.id], b.id);
  if (result.ok) {
    const p = a.orders[0].destination!;
    expect(
      terrainAt(w.map, {
        x: (p.x + b.position.x) / 2,
        y: (p.y + b.position.y) / 2,
      }),
    ).not.toBe("river");
    a.position = { ...p };
    a.orders[0].path = [];
    expect(canStrike(w, a, b)).toBe(true);
  } else expect(a.ambush?.phase).toBe("hidden");
});
it("换令解除隐蔽，未接敌突袭超时失效，隐蔽期间不能分合", () => {
  const { w, a, b } = field();
  conceal(w, a.id);
  const opts = {
    frontName: a.name,
    rearName: "后队",
    frontCounts: Object.fromEntries(a.cohorts.map((c) => [c.id, c.count / 2])),
    frontAttributes: Object.fromEntries(attributeKeys.map((k) => [k, a[k]])),
  };
  expect(() => splitBattleArmy(w, a.id, opts)).toThrow("埋伏");
  commands.issueOrder(w, "sheng", [a.id], "defend");
  expect(a.ambush).toBeUndefined();
  updateIntelligence(w);
  expect(w.intelligence.shuo[a.id].current).toBe(true);
  conceal(w, a.id);
  b.position = { x: 35.8, y: 60 };
  updateIntelligence(w);
  launch(w, [a.id], b.id);
  w.tick = a.ambush!.expiresAt;
  step(w);
  expect(a.ambush).toBeUndefined();
});
it("埋伏各阶段可存读档且旧档无状态，非法状态被拒绝", () => {
  const { w, a, b } = field();
  conceal(w, a.id);
  expect(deserialize(serialize(w))).toEqual(w);
  b.position = { x: 35.8, y: 60 };
  updateIntelligence(w);
  launch(w, [a.id], b.id);
  expect(deserialize(serialize(w))).toEqual(w);
  for (const bad of [
    { phase: "unknown" },
    { progress: 101 },
    { impactUntil: -1 },
  ]) {
    const n = structuredClone(w);
    Object.assign(n.armies[0].ambush!, bad);
    expect(() => deserialize(serialize(n))).toThrow();
  }
  const old = createWorld();
  expect(deserialize(serialize(old)).armies[0].ambush).toBeUndefined();
});
