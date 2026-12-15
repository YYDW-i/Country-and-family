import { expect, it } from "vitest";
import { createWorld, strength } from "../src/core/world";
import { allScenarios } from "../src/history/catalog";
import { serialize, deserialize } from "../src/persistence/save";
import { issueOrder } from "../src/core/commands";
import { updateLogistics } from "../src/systems/logistics";
import { resolveCombat } from "../src/systems/combat";
import { distance, findPath } from "../src/systems/map";
import {
  attributeKeys,
  splitBattleArmy,
  mergeBattleArmies,
} from "../src/systems/reorganization";
import {
  initEconomy,
  validateEconomy,
  visibleEconomy,
  canAwaitFood,
  buildFort,
  fortDefense,
  recruit,
  raiseArmy,
  reorganize,
  dispatchConvoy,
  setSupplyRoute,
  routePreview,
  shareFood,
  updateEconomy,
  headquarters,
  COST,
  FORT_DEFENSE,
  FORT_BUILD_TICKS,
  FORT_HP,
  convoyGain,
  CONVOY_SPEED,
  RECRUIT_COUNT,
} from "../src/systems/economy";

function field(money = 1000, income = 0) {
  const w = createWorld(),
    [a, b] = w.armies,
    enemy = w.armies.find((a) => a.factionId === "shuo")!;
  w.armies = [a, b, enemy];
  w.map.cells.fill("plain");
  const base = headquarters(w, "sheng")!;
  base.position = { x: 20.5, y: 20.5 };
  a.position = { x: 32.5, y: 20.5 };
  b.position = { x: 36.5, y: 20.5 };
  enemy.position = { x: 100.5, y: 20.5 };
  a.food = b.food = 50;
  const account = { money, income };
  initEconomy(w, { sheng: account, shuo: account });
  const e = w.economy!;
  function run(ticks: number) {
    for (let i = 0; i < ticks; i++) {
      w.tick++;
      updateLogistics(w);
    }
  }
  return { w, a, b, enemy, base, e, run };
}

it("普通及长征的双方大本营能向同一片可通行地形内的初始部队发车，路径可存档", () => {
  for (const scenario of allScenarios) {
    const w = createWorld(scenario.id, 1948, 384);
    initEconomy(w);
    for (const a of w.armies) {
      a.food = 50;
      const result = dispatchConvoy(w, a.factionId, a.id);
      // Isolated pursuit forces (e.g. Xiangjiang) cannot receive supplies
      // through mountains or rivers that the main army itself cannot cross.
      if (!result.ok) {
        const base = headquarters(w, a.factionId)!;
        expect(
          findPath(w.map, base.position, a.position),
          w.scenarioId + a.name,
        ).toEqual([]);
      }
    }
    for (const faction of ["sheng", "shuo"] as const) {
      expect(w.economy!.convoys.some((c) => c.factionId === faction)).toBe(
        true,
      );
    }
    validateEconomy(w);
  }
}, 20000);

it("按时独立入账；按携粮优先发车，每军限一辆，驻守大营也无免费粮", () => {
  const { w, a, b, base, e, run } = field(0, 4);
  const stock = base.food;
  b.food = 10;
  run(59);
  expect(e.accounts.sheng.money).toBe(0);
  run(1);
  expect(e.accounts.sheng.money).toBe(4);
  run(240);
  expect(e.accounts.sheng.money).toBe(0);
  expect(
    e.convoys.filter((c) => c.factionId === "sheng").map((c) => c.armyId),
  ).toEqual([b.id]);
  expect(base.food).toBe(stock);
  expect(a.food).toBeLessThan(50);
  expect(b.food).toBeLessThan(10);
  e.accounts.sheng.money = 100;
  expect(dispatchConvoy(w, "sheng", b.id).ok).toBe(false);
  expect(e.accounts.sheng.money).toBe(100);
  expect(e.accounts.shuo.money).toBe(0);
});

it("断粮清除行动，贴身友军和自然集结均无法免费恢复；送粮按人数守恒", () => {
  const { w, a, b, e, run } = field();
  a.food = 0.001;
  expect(issueOrder(w, "sheng", [a.id], "move", { x: 33.5, y: 30.5 }).ok).toBe(
    true,
  );
  run(10);
  expect(a).toMatchObject({
    food: 0,
    status: "routed",
    orders: [],
    supplied: false,
  });
  expect(reorganize(w, "sheng", a.id).ok).toBe(false);
  expect(e.accounts.sheng.money).toBe(1000);
  const total = () => a.food * strength(a) + b.food * strength(b);
  const before = total();
  expect(shareFood(w, "sheng", b.id, a.id).ok).toBe(true);
  expect(total()).toBeCloseTo(before);
  expect(a.food).toBeGreaterThan(0);
  expect(a.status).toBe("idle");
  expect(shareFood(w, "shuo", b.id, a.id).ok).toBe(false);
});

it("零军费不会透支，断粮能等待在途粮车或后续收入，基地沦陷阻止新发车", () => {
  const { w, a, b, e, base, run } = field(0);
  a.food = 0;
  run(1);
  expect(canAwaitFood(w, "sheng")).toBe(false);
  expect(dispatchConvoy(w, "sheng", a.id).ok).toBe(false);
  expect(raiseArmy(w, "sheng", "archers").ok).toBe(false);
  expect(buildFort(w, "sheng", b.position).ok).toBe(false);
  expect(reorganize(w, "sheng", b.id).ok).toBe(false);
  e.accounts.sheng.income = 1;
  expect(canAwaitFood(w, "sheng", a)).toBe(true);
  expect(canAwaitFood(w, "sheng", b)).toBe(false);
  e.accounts.sheng.money = COST.convoy;
  expect(dispatchConvoy(w, "sheng", a.id).ok).toBe(true);
  base.owner = "shuo";
  expect(canAwaitFood(w, "sheng")).toBe(true);
  expect(dispatchConvoy(w, "sheng", b.id).ok).toBe(false);
  expect(raiseArmy(w, "sheng", "archers").ok).toBe(false);
  run(39);
  expect(a.food).toBe(0);
  run(1);
  expect(a.food).toBeCloseTo(convoyGain(strength(a)));
  expect(a.status).toBe("idle");
  expect(e.convoys).toHaveLength(0);
});

it("粮道经指定渡口，送达时间按实际路径计算，改线不会瞬移在途车", () => {
  const { w, a, base, e, run } = field();
  for (let y = 0; y < w.map.size; y++)
    w.map.cells[26 + y * w.map.size] = "river";
  const bridge = { x: 26.5, y: 30.5 };
  w.map.cells[26 + 30 * w.map.size] = "bridge";
  expect(setSupplyRoute(w, "sheng", a.id, [{ x: 26, y: 20 }]).ok).toBe(false);
  expect(setSupplyRoute(w, "sheng", a.id, [bridge]).ok).toBe(true);
  const path = routePreview(w, "sheng", a.id);
  expect(path[0]).toEqual(base.position);
  expect(path).toContainEqual(bridge);
  expect(path.at(-1)).toEqual(a.position);
  const length = path.slice(1).reduce((n, p, i) => n + distance(path[i], p), 0);
  expect(length).toBeGreaterThan(distance(base.position, a.position));
  expect(dispatchConvoy(w, "sheng", a.id).ok).toBe(true);
  expect(setSupplyRoute(w, "sheng", a.id, []).ok).toBe(true);
  expect(e.convoys[0].path).toEqual(path.slice(1));
  run(Math.ceil(length / CONVOY_SPEED) - 1);
  expect(a.food).toBeLessThan(50);
  run(1);
  expect(a.food).toBeCloseTo(50 - 0.018 * w.tick + convoyGain(strength(a)));
});

it("粮车可以追上持续行军的部队，抵达之前不补粮", () => {
  const { w, a, e, run } = field();
  expect(dispatchConvoy(w, "sheng", a.id).ok).toBe(true);
  while (w.tick < 120 && e.convoys.length) {
    a.position.x += 0.1;
    run(1);
    if (e.convoys.length) expect(a.food).toBeLessThan(50);
  }
  expect(w.tick).toBeGreaterThan(40);
  expect(a.food).toBeCloseTo(50 - 0.018 * w.tick + convoyGain(strength(a)));
  expect(e.convoys).toHaveLength(0);
});

it("可见车不泄露目标或路线；截车者获得有限粮食，失车一方继续断粮", () => {
  const { w, a, enemy, e, run } = field();
  a.food = 0;
  enemy.food = 18;
  run(1);
  dispatchConvoy(w, "sheng", a.id);
  expect(visibleEconomy(w, "shuo").convoys).toHaveLength(0);
  enemy.position = { x: 26.5, y: 20.5 };
  expect(visibleEconomy(w, "shuo").convoys[0]).toMatchObject({
    armyId: "",
    path: [],
  });
  run(13);
  expect(e.convoys.length).toBe(1);
  run(1);
  expect(e.convoys).toHaveLength(0);
  expect(enemy.food).toBeCloseTo(
    18 - 0.018 * w.tick + convoyGain(strength(enemy)),
  );
  expect(a).toMatchObject({ food: 0, status: "routed" });
  expect(e.accounts.sheng.money).toBe(1000 - COST.convoy);
  expect(
    w.events
      .filter((ev) => ev.factionId === "sheng")
      .some((ev) => ev.text.includes(enemy.name)),
  ).toBe(false);
});

it("隐蔽军团不会暴露目的地或自动截车", () => {
  const { w, a, enemy, run } = field();
  enemy.position = { x: 26.5, y: 20.5 };
  enemy.ambush = a.ambush = {
    phase: "hidden",
    orderId: "test",
    progress: 100,
    expiresAt: 0,
    impactUntil: 0,
  };
  dispatchConvoy(w, "sheng", a.id);
  expect(visibleEconomy(w, "shuo").convoys).toHaveLength(0);
  run(40);
  expect(a.food).toBeCloseTo(50 - 0.018 * w.tick + convoyGain(strength(a)));
});

it("隔河不能借粮或发车，工事可远程建在对岸", () => {
  const { w, a, b, e } = field();
  a.position = { x: 32.5, y: 20.5 };
  b.position = { x: 36.5, y: 20.5 };
  for (let y = 0; y < w.map.size; y++)
    w.map.cells[34 + y * w.map.size] = "river";
  expect(shareFood(w, "sheng", a.id, b.id).ok).toBe(false);

  expect(dispatchConvoy(w, "sheng", b.id).ok).toBe(false);
  expect(e.accounts.sheng.money).toBe(1000);
  expect(buildFort(w, "sheng", b.position).ok).toBe(true);
});

it("工事只保护周围友军，实际战损与加成吻合，重整不补粮", () => {
  const { w, a, enemy, e } = field();
  enemy.position = { x: 33.5, y: 20.5 };
  const copy = structuredClone(w);
  expect(buildFort(w, "sheng", a.position).ok).toBe(true);
  expect(buildFort(w, "sheng", a.position).ok).toBe(false);
  e.forts[0].progress = FORT_BUILD_TICKS;
  expect(fortDefense(w, enemy)).toBe(1);
  expect(reorganize(w, "sheng", a.id).ok).toBe(true);
  expect(a).toMatchObject({
    organization: 100,
    stamina: 100,
    morale: 100,
    food: 50,
  });
  expect(e.accounts.sheng.money).toBe(1000 - COST.fort - COST.reorganize);
  resolveCombat(copy);
  resolveCombat(w);
  expect(enemy.combat!.outgoing * FORT_DEFENSE).toBeCloseTo(
    copy.armies[2].combat!.outgoing,
  );
});

it("普通大营新募六兵种，长征仅向原建制补员并保留来源和损失基准", () => {
  const { w, e } = field();
  const draft = raiseArmy(w, "sheng", "archers");
  expect(draft.ok).toBe(true);
  expect(raiseArmy(w, "sheng", "machineGunners").ok).toBe(false);
  const added = w.armies.find((a) => a.id === draft.id)!;
  expect(strength(added)).toBe(RECRUIT_COUNT);
  expect(added.position).toEqual(headquarters(w, "sheng")!.position);
  expect(e.accounts.sheng.money).toBe(1000 - COST.recruit);
  const h = createWorld("lm-ruijin"),
    first = h.armies[0],
    before = first.initialStrength;
  initEconomy(h);
  first.position = { ...headquarters(h, "sheng")!.position };
  expect(raiseArmy(h, "sheng", "archers").ok).toBe(false);
  expect(recruit(h, "sheng", first.id).ok).toBe(true);
  expect(first.initialStrength).toBe(before + RECRUIT_COUNT);
  expect(first.cohorts.at(-1)!.origin).toEqual(first.cohorts[0].origin);
});

it("AI与玩家共用派车、工事、招兵和重整的价格，禁止透支", () => {
  const { w, enemy, e } = field();
  enemy.morale = 10;
  enemy.status = "defending";
  enemy.food = 10;
  w.tick = 600;
  updateEconomy(w);
  expect(enemy.morale).toBe(100);
  expect(e.accounts.shuo.money).toBe(
    1000 - COST.fort - COST.convoy - COST.recruit - COST.reorganize,
  );
  expect(w.armies.filter((a) => a.factionId === "shuo")).toHaveLength(2);
  expect(e.forts).toHaveLength(1);
  const poor = field(0);
  poor.w.tick = 600;
  poor.enemy.status = "defending";
  poor.enemy.morale = 10;
  updateEconomy(poor.w);
  expect(poor.e.accounts.shuo.money).toBe(0);
  expect(poor.w.armies).toHaveLength(3);
  expect(poor.e.forts).toHaveLength(0);
  expect(poor.enemy.morale).toBe(10);
});

it("分军继承粮道，合并保留一车并更新军团编号，可存读档", () => {
  const { w, a, e } = field();
  const waypoint = { x: 25, y: 24 };
  setSupplyRoute(w, "sheng", a.id, [waypoint]);
  const rearId = splitBattleArmy(w, a.id, {
    frontName: a.name,
    rearName: "后队",
    frontCounts: Object.fromEntries(a.cohorts.map((c) => [c.id, c.count / 2])),
    frontAttributes: Object.fromEntries(attributeKeys.map((k) => [k, a[k]])),
  });
  expect(e.routes[rearId]).toEqual([waypoint]);
  expect(dispatchConvoy(w, "sheng", rearId).ok).toBe(true);
  mergeBattleArmies(w, [a.id, rearId], "合军");
  expect(e.convoys[0].armyId).toBe(a.id);
  expect(e.routes[rearId]).toBeUndefined();
  validateEconomy(w);
  expect(deserialize(serialize(w)).economy).toEqual(e);
});

it("存档能续运并拒绝错方车、越界军费、非法工事及跳跃路径", () => {
  const { w, a, e, run } = field();
  dispatchConvoy(w, "sheng", a.id);
  run(5);
  const restored = deserialize(serialize(w));
  for (let i = 0; i < 35; i++) {
    restored.tick++;
    updateLogistics(restored);
  }
  expect(restored.armies[0].food).toBeCloseTo(
    50 - 40 * 0.018 + convoyGain(strength(a)),
  );
  const saved = structuredClone(e);
  for (const change of [
    () => (w.economy!.accounts.shuo.income = 1999999),
    () => (w.economy!.accounts.sheng.money = -1),
    () => (w.economy!.convoys[0].factionId = "shuo"),
    () => (w.economy!.convoys[0].path = [a.position]),
    () =>
      w.economy!.forts.push({
        factionId: "sheng",
        position: { x: -1, y: 20 },
        angle: 0,
        progress: 0,
        hp: FORT_HP,
      }),
    () => (w.economy!.routes.bad = [a.position]),
  ]) {
    w.economy = structuredClone(saved);
    change();
    expect(() => validateEconomy(w)).toThrow();
  }
});
