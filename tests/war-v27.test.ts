import { it, expect, vi } from "vitest";
import { createTraining } from "../src/systems/training";
import { createWorld, strength } from "../src/core/world";
import { step } from "../src/core/engine";
import { issueOrder } from "../src/core/commands";
import { deserialize, serialize } from "../src/persistence/save";
import {
  template,
  startingPositions,
  storeMaps,
  loadMaps,
} from "../src/systems/customMaps";
import { distance, findPath, passable } from "../src/systems/map";
import {
  attackRange,
  activateSkill,
  activeSkill,
  specialty,
} from "../src/systems/tactics";
import { resolveCombat, canStrike } from "../src/systems/combat";
import { finishBattle } from "../src/systems/campaign";
import { observe } from "../src/systems/intelligence";
import { snapshot } from "../src/systems/review";

it("三张地图独立成局，标准和大型的出生点、五座据点均连通", () => {
  for (const size of [128, 256]) {
    const worlds = ["linchuan", "cangling", "dongan"].map((id) =>
      createWorld(id, 1948, size),
    );
    const [water, mountains, roads] = worlds.map((w) => w.map.cells);
    expect(water.includes("bridge")).toBe(true);
    expect(mountains.includes("river")).toBe(true);
    expect(roads.includes("mountain")).toBe(false);
    expect(roads.filter((t) => t === "road").length).toBeGreaterThan(
      mountains.filter((t) => t === "road").length,
    );
    for (const w of worlds) {
      for (const { position } of [...w.armies, ...w.map.facilities]) {
        expect(passable(w.map, position)).toBe(true);
        expect(
          findPath(w.map, w.map.facilities[0].position, position).length,
        ).toBeGreaterThan(0);
      }
      expect(deserialize(serialize(w)).map).toEqual(w.map);
    }
  }
}, 15000);

it("地图拒绝绝路，可架桥通行，持久化保留落点和道路且重开清除占领", () => {
  const m = template();
  for (let y = 0; y < 128; y++) m.cells[y * 128 + 55] = "river";
  expect(() => startingPositions(m)).toThrow(/不可达/);
  m.cells[70 * 128 + 55] = "bridge";
  m.customName = "芦苇渡";
  let raw = "";
  vi.stubGlobal("localStorage", {
    setItem: (_: string, s: string) => (raw = s),
    getItem: () => raw,
  });
  try {
    storeMaps([m]);
    expect(loadMaps()).toEqual([m]);
    const w = createTraining(
      "linchuan",
      "capture",
      256,
      "normal",
      loadMaps()[0],
    );
    expect(w.map.cells[140 * 256 + 110]).toBe("bridge");
    expect(deserialize(serialize(w)).map.customName).toBe(m.customName);
    w.map.facilities.find((f) => f.id === "city")!.owner = "sheng";
    expect(
      createTraining(
        "linchuan",
        "capture",
        256,
        "normal",
        w.map,
      ).map.facilities.find((f) => f.id === "city")!.owner,
    ).toBe("shuo");
    raw = '[{"name":"坏档","grid":""}]';
    expect(loadMaps()).toEqual([]);
  } finally {
    vi.unstubAllGlobals();
  }
});

function duel() {
  const w = createTraining("linchuan", "annihilate", 128);
  w.phase = "battle";
  w.map.cells.fill("plain");
  w.armies = [w.armies[0], w.armies[6]];
  w.armies[0].position = { x: 30.5, y: 60.5 };
  w.armies[1].position = { x: 44.5, y: 60.5 };
  return w;
}
it("万箭齐发提升射程，波及近邻且无法伤及射程外敌人，冷却随档", () => {
  const w = duel(),
    [a, b] = w.armies;
  for (const c of a.cohorts) c.troopType = "archers";
  b.position.x = a.position.x + 18;
  for (const [id, dx, dy] of [
    ["n1", 0, 4],
    ["n2", 0, -4],
    ["n3", 4, 0],
  ] as const) {
    const t = structuredClone(b);
    t.id = id;
    t.cohorts.forEach((c) => (c.id += id));
    t.position.x += dx;
    t.position.y += dy;
    w.armies.push(t);
  }
  expect(attackRange(w, a)).toBe(16);
  expect(canStrike(w, a, b)).toBe(false);
  expect(activateSkill(w, "sheng", [a.id]).ok).toBe(true);
  expect(attackRange(w, a)).toBe(21);
  expect(canStrike(w, a, b)).toBe(true);
  const combat = resolveCombat(w);
  expect(combat.size).toBe(4);
  expect(combat.has("n3")).toBe(false);
  expect(deserialize(serialize(w)).armies[0].skill).toEqual(a.skill);
  w.tick = 40;
  expect(canStrike(w, a, b)).toBe(false);
  expect(activateSkill(w, "sheng", [a.id]).ok).toBe(false);
  w.tick = 360;
  expect(activateSkill(w, "sheng", [a.id]).ok).toBe(true);
});
it("方阵不刷新防御乘数，红军四类技能各有用法", () => {
  const w = duel(),
    [a, b] = w.armies;
  b.position.x = a.position.x + 2;
  const ordinary = structuredClone(w);
  resolveCombat(ordinary);
  activateSkill(w, "sheng", [a.id]);
  resolveCombat(w);
  expect(a.combat!.outgoing / ordinary.armies[0].combat!.outgoing).toBeCloseTo(
    1.3,
  );
  expect(a.combat!.incoming / ordinary.armies[0].combat!.incoming).toBeCloseTo(
    1 / 1.4,
  );
  issueOrder(w, "sheng", [a.id], "defend");
  resolveCombat(w);
  expect(b.combat?.defenseMultiplier).toBe(1.5);
  for (const type of [
    "rifleInfantry",
    "machineGunners",
    "engineers",
    "mountedRifles",
  ] as const) {
    delete a.skill;
    for (const c of a.cohorts) c.troopType = type;
    if (type === "mountedRifles") expect(specialty(a)).toBeNull();
    else {
      expect(activateSkill(w, "sheng", [a.id]).ok).toBe(true);
      expect(activeSkill(w, a)?.attack).toBeGreaterThan(1);
    }
  }
});
it("同一路程急行军提速，实际移动才额外消耗，抵达后正常休整", () => {
  const normal = duel(),
    fast = duel();
  for (const w of [normal, fast]) {
    w.armies[1].position.x = 100;
    issueOrder(w, "sheng", ["s0"], w === normal ? "move" : "forcedMarch", {
      x: 33.5,
      y: 60.5,
    });
    for (let i = 0; i < 20; i++) step(w);
  }
  const a = normal.armies[0],
    b = fast.armies[0];
  expect(b.position.x - 30.5).toBeGreaterThan((a.position.x - 30.5) * 1.5);
  expect(b.stamina).toBeLessThan(a.stamina);
  expect(b.organization).toBeLessThan(a.organization);
  expect(a.food * 2.5 - b.food).toBeCloseTo(6);
  const loaded = deserialize(serialize(fast));
  expect(loaded.armies[0].orders[0].kind).toBe("forcedMarch");
  for (let i = 0; i < 90; i++) step(fast);
  const { food, stamina } = b;
  step(fast);
  expect(b.orders).toHaveLength(0);
  expect(b.stamina).toBeGreaterThan(stamina);
  expect(food - b.food).toBeCloseTo(1 / 1440, 9);
});
it("双方相向冲击全程不叠位，步兵仍能近战", () => {
  const w = duel(),
    [a, b] = w.armies;
  for (let i = 0; i < 210; i++) {
    step(w);
    expect(distance(a.position, b.position)).toBeGreaterThanOrEqual(2 - 1e-7);
  }
  expect(strength(a)).toBeLessThan(a.initialStrength);
  expect(strength(b)).toBeLessThan(b.initialStrength);
});
it("复盘只记有效军令，自动接战不冒充玩家决策，战中观察不泄露复盘", () => {
  const w = duel();
  issueOrder(w, "sheng", ["s0"], "defend");
  issueOrder(w, "sheng", ["invalid"], "move", { x: 20, y: 44 });
  for (let i = 0; i < 61; i++) step(w);
  expect(w.review!.filter((p) => p.kind === "order")).toHaveLength(1);
  expect(w.review!.some((p) => p.tick === 60)).toBe(true);
  expect(observe(w, "sheng")).not.toHaveProperty("review");
  const before = snapshot(w, "", "sample");
  w.armies[0].status = "routed";
  expect(snapshot(w, "", "sample").chance).toBeLessThan(before.chance);
  finishBattle(w, "shuo", "主力崩溃");
  expect(w.review!.at(-1)?.kind).toBe("end");
  expect(deserialize(serialize(w)).review).toEqual(w.review);
  w.review![0].chance = 500;
  expect(() => deserialize(serialize(w))).toThrow(/复盘/);
});
