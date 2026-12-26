import { expect, it } from "vitest";
import { issueAttack, issueOrder, setAttackRoute } from "../src/core/commands";
import { step } from "../src/core/engine";
import { createWorld, strength } from "../src/core/world";
import type { Point, TroopType } from "../src/core/types";
import { receiveAction } from "../src/online/actions";
import { viewFor } from "../src/online/duel";
import { serialize, deserialize } from "../src/persistence/save";
import { attackRoutePreview } from "../src/systems/attackRoutes";
import { updateIntelligence } from "../src/systems/intelligence";
import { distance, passable } from "../src/systems/map";
import { createTraining } from "../src/systems/training";

const via = [
  { x: 40, y: 54 },
  { x: 54, y: 54 },
  { x: 54, y: 60 },
];
function field(type: TroopType = "lightInfantry") {
  const w = createTraining("linchuan", "annihilate", 128, "easy");
  const [a, b, other] = [w.armies[0], w.armies[6], w.armies[7]];
  w.map.cells.fill("plain");
  w.armies = [a, b];
  w.phase = "battle";
  w.duel = true;
  a.position = { x: 40, y: 60 };
  b.position = { x: 50, y: 60 };
  b.facing = Math.PI;
  a.cohorts.forEach((c) => (c.troopType = type));
  b.cohorts.forEach((c) => (c.troopType = "heavyInfantry"));
  issueOrder(w, "shuo", [b.id], "defend");
  updateIntelligence(w);
  const lock = (append = false) => {
    expect(issueAttack(w, "sheng", [a.id], b.id, append).ok).toBe(true);
    return a.orders.at(-1)!;
  };
  const run = (n: number) => {
    for (let i = 0; i < n; i++) step(w);
  };
  return { w, a, b, other, lock, run };
}

it("预览不会直接改令，确认后按序绕到敌后，接敌前不自行冲锋或改向", () => {
  const { w, a, b, lock } = field("lightCavalry");
  const order = lock();
  const original = structuredClone(order);
  const plan = attackRoutePreview(w, a, order, via);
  expect(plan?.path).toEqual(expect.arrayContaining(via));
  expect(plan?.destination.x).toBeGreaterThan(b.position.x);
  expect(order).toEqual(original);
  expect(setAttackRoute(w, "sheng", a.id, order.id, via).ok).toBe(true);
  expect(order.path).toEqual(plan?.path);
  const reached: Point[] = [];
  for (let i = 0; i < 480 && !a.combat; i++) {
    const next = via[reached.length];
    if (next) {
      expect(a.charge).toBeUndefined();
      expect(order.attackVia?.[0]).toEqual(next);
    }
    step(w);
    if (next && (order.attackVia?.length ?? 0) < via.length - reached.length) {
      expect(distance(a.position, next)).toBeLessThan(0.13);
      reached.push(next);
    }
  }
  expect(reached).toEqual(via);
  expect(a.combat).toMatchObject({ targetArmyId: b.id, direction: "rear" });
  expect(a.orders[0].id).toBe(order.id);
});

it("只随可见目标更新末段，丢失视野仍按原途经点搜索旧报位置", () => {
  const { w, a, b, lock, run } = field();
  const order = lock();
  setAttackRoute(w, "sheng", a.id, order.id, via);
  b.position = { x: 48, y: 63 };
  updateIntelligence(w);
  run(1);
  expect(order.target).toEqual(b.position);
  expect(order.attackVia).toEqual(via);
  expect(a.position.y).toBeLessThan(60);
  const last = { ...b.position };
  b.position = { x: 100, y: 100 };
  updateIntelligence(w);
  run(110);
  expect(order.target).toEqual(last);
  expect(a.position.y).toBeCloseTo(54, 1);
  expect(a.position.x).toBeGreaterThan(40);
  expect(order.path.every((p) => p.x < 60 && p.y < 70)).toBe(true);
  run(480);
  expect(a.orders).toHaveLength(0);
  expect(distance(a.position, last)).toBeLessThan(0.2);
});

it("可以修改排队的进攻，先完成行军，敌军阵亡后保留后续军令", () => {
  const { w, a, b, other, lock, run } = field();
  issueOrder(w, "sheng", [a.id], "move", { x: 42, y: 60 });
  const order = lock(true);
  issueOrder(w, "sheng", [a.id], "move", { x: 44, y: 48 }, true);
  const [first, , last] = structuredClone(a.orders);
  const stop = { x: 42, y: 54 };
  expect(setAttackRoute(w, "sheng", a.id, order.id, [stop]).ok).toBe(true);
  expect(a.orders[0]).toEqual(first);
  expect(a.orders[2]).toEqual(last);
  expect(a.marchUntil).toBe(100);
  run(15);
  expect(a.position.y).toBe(60);
  run(25);
  expect(a.orders[0].id).toBe(order.id);
  expect(a.position.x).toBeCloseTo(42);
  expect(a.position.y).toBeLessThan(60);
  other.position = { x: 47, y: 62 };
  w.armies.push(other);
  b.cohorts.forEach((c) => (c.count = 0));
  updateIntelligence(w);
  run(1);
  expect(a.orders[0].id).toBe(last.id);
});

it("跨河依次经桥，拒绝越界、山水、不可达、超限与过期编辑，清空恢复直接接敌", () => {
  const { w, a, b, lock } = field();
  const order = lock();
  for (let y = 0; y < 128; y++) w.map.cells[y * 128 + 45] = "river";
  const edit = (points: Point[]) =>
    setAttackRoute(w, "sheng", a.id, order.id, points);
  const before = structuredClone(a);
  expect(edit(via).ok).toBe(false);
  w.map.cells[51 * 128 + 45] = "bridge";
  w.map.cells[55 * 128 + 43] = "mountain";
  for (const invalid of [
    [{ x: -1, y: 20 }],
    [{ x: 128, y: 20 }],
    [{ x: NaN, y: 0 }],
    [{ x: 45, y: 55 }],
    [{ x: 43, y: 55 }],
    [...via, ...via, ...via],
  ])
    expect(edit(invalid).ok).toBe(false);
  expect(a).toEqual(before);
  expect(edit(via).ok).toBe(true);
  expect(order.path.every((p) => passable(w.map, p))).toBe(true);
  expect(
    order.path.some((p) => Math.floor(p.x) === 45 && Math.floor(p.y) === 51),
  ).toBe(true);
  expect(edit([]).ok).toBe(true);
  expect(order.attackVia).toBeUndefined();
  expect(order.targetArmyId).toBe(b.id);
  issueOrder(w, "sheng", [a.id], "forcedMarch", { x: 39, y: 52 });
  expect(edit(via).ok).toBe(false);
  expect(a.orders[0].kind).toBe("forcedMarch");
});

it("旧进攻令仍可编辑，存档续走未完成的途经点，复盘包含路线，损坏途经点拒读", () => {
  const { w, a, lock, run } = field();
  const o = lock();
  delete o.source;
  delete w.duel;
  expect(setAttackRoute(w, "sheng", a.id, o.id, via).ok).toBe(true);
  expect(w.review?.at(-1)?.label).toContain("攻击路线");
  w.duel = true;
  run(110);
  delete w.duel;
  const saved = deserialize(serialize(w));
  expect(saved.armies[0].orders[0].attackVia).toEqual(via.slice(1));
  saved.duel = w.duel = true;
  for (let i = 0; i < 25; i++) {
    step(w);
    step(saved);
  }
  expect(saved.armies[0].position).toEqual(a.position);
  delete w.duel;
  o.attackVia = [{ x: 400, y: 1 }];
  expect(() => deserialize(serialize(w))).toThrow();
});

it("联机服务端拒绝跨军团、伪造、隐藏与过期目标，东军可独立编路", () => {
  const { w, a, b } = field();
  expect(issueAttack(w, "shuo", [b.id], a.id).ok).toBe(true);
  const o = b.orders[0];
  const action = { op: "attackRoute", id: b.id, orderId: o.id, via: [via[1]] };
  expect(receiveAction(w, "sheng", action).ok).toBe(false);
  expect(receiveAction(w, "shuo", { ...action, orderId: "other" }).ok).toBe(
    false,
  );
  expect(
    receiveAction(w, "shuo", { ...action, via: Array(9).fill(via[0]) }).ok,
  ).toBe(false);
  expect(receiveAction(w, "shuo", action).ok).toBe(true);
  expect(viewFor(w, "shuo").armies[0].orders[0].attackVia).toEqual(action.via);
  expect(JSON.stringify(viewFor(w, "sheng"))).not.toContain("attackVia");
  a.position.x = 1;
  updateIntelligence(w);
  expect(receiveAction(w, "shuo", action).ok).toBe(false);
});

it("自动接敌不能冒充点名进攻，冲锋中改道仍保留已付出的体力与冷却", () => {
  const { w, a, b, run } = field("lightCavalry");
  run(1);
  expect(a.orders[0].source).toBe("auto");
  expect(setAttackRoute(w, "sheng", a.id, a.orders[0].id, via).ok).toBe(false);
  expect(issueAttack(w, "sheng", [a.id], b.id).ok).toBe(true);
  run(32);
  expect(a.charge?.phase).toBe("charging");
  const ready = a.charge!.readyAt;
  const stamina = a.stamina;
  const order = a.orders[0];
  expect(setAttackRoute(w, "sheng", a.id, order.id, via).ok).toBe(true);
  expect(order.kind).toBe("attack");
  expect(a.charge).toMatchObject({ phase: "cooldown", readyAt: ready });
  expect(a.stamina).toBe(stamina);
  const gap = distance(a.position, via[0]);
  run(1);
  expect(distance(a.position, via[0])).toBeLessThan(gap);
});

it("友军中途占用首点，绕开占位仍保留后续途经点和指定敌军", () => {
  const { w, a, b, lock, run } = field();
  const o = lock();
  expect(setAttackRoute(w, "sheng", a.id, o.id, via).ok).toBe(true);
  const ally = structuredClone(a);
  ally.id = "s-block";
  ally.position = { ...via[0] };
  w.armies.push(ally);
  issueOrder(w, "sheng", [ally.id], "defend");
  run(40);
  expect(o.attackVia).toEqual(via.slice(1));
  expect(o.targetArmyId).toBe(b.id);
  expect(distance(a.position, ally.position)).toBeGreaterThanOrEqual(3.599);
});

it.each(["rifleInfantry", "machineGunners", "archers"] as const)(
  "%s 编路中不提前射击、后撤或改令，清空后恢复射击",
  (type) => {
    const { w, a, b, lock, run } = field(type);
    b.position.x = 43;
    const order = lock();
    const before = strength(b);
    setAttackRoute(w, "sheng", a.id, order.id, [via[0]]);
    run(15);
    expect(a.position.y).toBeLessThan(60);
    expect(a.position.x).toBeCloseTo(40);
    expect(a.skill).toBeUndefined();
    expect(strength(b)).toBe(before);
    expect(setAttackRoute(w, "sheng", a.id, order.id, []).ok).toBe(true);
    run(2);
    expect(a.combat?.targetArmyId).toBe(b.id);
    expect(a.position.x).toBeLessThan(40);
  },
);

it.each([
  ["rifleInfantry", 7],
  ["machineGunners", 10],
] as const)(
  "长征%s自动就近射击并按本兵种射程拉距，防御与点名军令优先",
  (type, range) => {
    const w = createWorld("lm-ruijin");
    w.map.cells.fill("plain");
    const a = w.armies[0];
    const [b, other] = w.armies.filter((u) => u.factionId === "shuo");
    w.armies = [...w.armies.filter((u) => u.factionId === "sheng"), b, other];
    a.cohorts.forEach((c) => (c.troopType = type));
    a.position = { x: 300, y: 301 };
    b.position = { x: 321, y: 301 };
    other.position = { x: 350, y: 301 };
    w.phase = "battle";
    w.duel = true;
    issueOrder(w, "shuo", [b.id, other.id], "defend");
    step(w);
    expect(a.orders[0].targetArmyId).toBe(b.id);
    other.position = { x: 303.5, y: 301 };
    updateIntelligence(w);
    for (let i = 0; i < 250; i++) step(w);
    expect(a.orders[0].targetArmyId).toBe(other.id);
    expect(distance(a.position, other.position)).toBeCloseTo(range * 0.75, 1);
    const here = { ...a.position };
    issueOrder(w, "sheng", [a.id], "defend");
    other.position.x = here.x + 3;
    step(w);
    expect(a.position).toEqual(here);
    b.position = { x: here.x + 18, y: 301 };
    expect(issueAttack(w, "sheng", [a.id], b.id).ok).toBe(true);
    expect(
      setAttackRoute(w, "sheng", a.id, a.orders[0].id, [{ x: 305, y: 290 }]).ok,
    ).toBe(true);
    step(w);
    expect(a.orders[0].targetArmyId).toBe(b.id);
    expect(a.position.y).toBeLessThan(here.y);
  },
);
