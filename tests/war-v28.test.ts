import { it, expect, vi } from "vitest";
import { createTraining } from "../src/systems/training";
import { issueSiteAttack, issueOrder } from "../src/core/commands";
import { step } from "../src/core/engine";
import { updateControl } from "../src/systems/campaign";
import { canStrike } from "../src/systems/combat";
import { updateIntelligence } from "../src/systems/intelligence";
import {
  siteDefense,
  siteState,
  HQ_HP,
  PASS_HP,
  ownedBases,
  occupies,
} from "../src/systems/structures";
import {
  toggleSupply,
  routePreview,
  raiseArmy,
  dispatchConvoy,
  updateEconomy,
  CONVOY_INTERVAL,
  CONVOY_SPEED,
  setSupplyRoute,
} from "../src/systems/economy";
import {
  template,
  placeSite,
  loadMaps,
  storeMaps,
} from "../src/systems/customMaps";
import { serialize, deserialize } from "../src/persistence/save";
import { distance, passable } from "../src/systems/map";
import { strength } from "../src/core/world";

function battle(custom?: ReturnType<typeof template>) {
  const w = createTraining("linchuan", "annihilate", 128, "easy", custom);
  w.phase = "battle";
  w.armies = [w.armies[0], w.armies[6]];
  w.map.cells.fill("plain");
  const [a, b] = w.armies;
  const city = w.map.facilities.find((f) => f.id === "city")!;
  a.position = { x: city.position.x - 4, y: city.position.y };
  b.position = { ...city.position };
  updateIntelligence(w);
  return { w, a, b, city, e: w.economy! };
}
it("有守军时仍可锁定攻城，破防后须进入城格，易主后修复，收复须再破防", () => {
  const { w, a, b, city, e } = battle();
  expect(siteDefense(w, b)).toBe(1.35);
  expect(issueSiteAttack(w, "sheng", [a.id], "west").ok).toBe(false);
  expect(issueSiteAttack(w, "sheng", [a.id], "city").ok).toBe(true);
  expect(distance(a.orders[0].destination!, b.position)).toBeLessThan(2.3);
  e.bases.shuo.hp = 1;
  updateControl(w);
  expect(e.bases.shuo.hp).toBe(1);
  expect(city.owner).toBe("shuo");
  expect(siteDefense(w, b)).toBe(1.35);
  expect(deserialize(serialize(w)).armies[0].orders[0].targetSiteId).toBe(
    "city",
  );
  b.position.x += 4;
  a.position.x = city.position.x - 0.01;
  updateControl(w);
  expect(city.owner).toBe("shuo");
  expect(e.bases.shuo.hp).toBe(0);
  a.position.x += 0.02;
  updateControl(w);
  expect(city.owner).toBe("sheng");
  expect(e.bases.shuo.hp).toBe(HQ_HP / 4);
  expect(e.accounts.shuo).toEqual({ money: 0, income: 0 });
  e.accounts.shuo.money = 500;
  b.food = 1;
  expect(raiseArmy(w, "shuo", "archers").ok).toBe(false);
  expect(dispatchConvoy(w, "shuo", b.id).ok).toBe(false);
  b.position.x += 10;
  w.tick++;
  updateControl(w);
  expect(e.bases.shuo.hp).toBe(HQ_HP / 4 + 1);
  a.position.x -= 10;
  b.position = { ...city.position };
  expect(issueSiteAttack(w, "shuo", [b.id], "city").ok).toBe(true);
  updateControl(w);
  expect(city.owner).toBe("sheng");
  for (let i = 0; i < 100; i++) updateControl(w);
  expect(city.owner).toBe("shuo");
  expect(e.accounts.shuo).toEqual({ money: 500, income: 60 });
  expect(e.accounts.sheng.income).toBe(60);
});
it("锁定城格后近战接敌，守军离开后自动进驻，不丢失攻城令", () => {
  const { w, a, b, city, e } = battle();
  issueOrder(w, "shuo", [b.id], "defend");
  issueSiteAttack(w, "sheng", [a.id], "city");
  for (let i = 0; i < 53; i++) step(w);
  expect(canStrike(w, a, b)).toBe(true);
  expect(a.orders[0].targetSiteId).toBe(city.id);
  b.position.x += 19;
  e.bases.shuo.hp = 1;
  e.accounts.shuo = { money: 0, income: 0 };
  for (let i = 0; i < 100 && city.owner === "shuo"; i++) step(w);
  expect(occupies(a, city)).toBe(true);
  expect(city.owner).toBe("sheng");
});
it("营寨能独立告警，按军费连续组织两批援军，失守即停", () => {
  const { w, a, b, e, city } = battle();
  b.position.x = 20;
  updateIntelligence(w);
  expect(w.intelligence.shuo[a.id]?.current).toBeFalsy();
  issueSiteAttack(w, "sheng", [a.id], "city");
  for (const tick of [120, 240]) {
    w.tick = tick;
    updateControl(w);
    updateEconomy(w);
    expect(w.armies.filter((u) => u.id.startsWith("levy-"))).toHaveLength(
      tick / 120,
    );
  }
  expect(e.accounts.shuo.money).toBe(820);
  for (const u of w.armies.slice(2)) u.position.x -= 14;
  e.bases.shuo.hp = 1;
  a.position = { ...city.position };
  updateControl(w);
  w.tick = 360;
  updateEconomy(w);
  expect(w.armies).toHaveLength(4);
  expect(e.accounts.shuo.money).toBe(0);
});
it("关隘单独结算攻防，不能招兵、提供军费或作为粮车起点", () => {
  const { w, a, e } = battle();
  const gate = w.map.facilities.find((f) => f.id === "pass")!;
  const before = structuredClone(e.accounts);
  a.position = { ...gate.position };
  expect(siteState(w, gate).hp).toBe(PASS_HP);
  expect(issueSiteAttack(w, "sheng", [a.id], gate.id).ok).toBe(true);
  updateControl(w);
  expect(siteState(w, gate).hp).toBe(PASS_HP);
  expect(gate.owner).toBe("sheng");
  expect(siteDefense(w, a)).toBe(1.65);
  expect(e.accounts).toEqual(before);
  expect(raiseArmy(w, "sheng", "archers", 100, gate.id).ok).toBe(false);
  expect(routePreview(w, "sheng", a.id)[0]).not.toEqual(gate.position);
  a.position.x -= 8;
  w.armies[1].position = { ...gate.position };
  updateControl(w);
  expect(siteState(w, gate).hp).toBeLessThan(PASS_HP);
  siteState(w, gate).hp = 1;
  updateControl(w);
  expect(gate.owner).toBe("shuo");
  expect(
    deserialize(serialize(w)).map.facilities.find((f) => f.id === gate.id)?.hp,
  ).toBe(PASS_HP / 4);
});
it("多营按份额划转收入，分营可独立招募，主营失守即停粮", () => {
  const m = template();
  m.customName = "山间营地";
  placeSite(m, "campB", { x: 83, y: 73 });
  placeSite(m, "gate", { x: 65, y: 40 });
  placeSite(m, "campA", { x: 34, y: 44 });
  const { w, a, b, city, e } = battle(m);
  const camp = w.map.facilities.find((f) => f.id === "site-1")!;
  b.position = { x: 82, y: 77 };
  a.position = { ...city.position };
  e.bases.shuo.hp = 1;
  updateControl(w);
  expect(e.accounts.shuo).toEqual({ money: 500, income: 30 });
  expect(ownedBases(w, "shuo")).toEqual([camp]);
  expect(routePreview(w, "shuo", b.id)).toEqual([]);
  expect(raiseArmy(w, "shuo", "archers", 100, camp.id).ok).toBe(true);
  expect(raiseArmy(w, "shuo", "archers", 100, city.id).ok).toBe(false);
  w.armies[2].position.x -= 14;
  a.position = { ...camp.position };
  siteState(w, camp).hp = 1;
  issueSiteAttack(w, "sheng", [a.id], camp.id);
  updateControl(w);
  expect(e.accounts.shuo).toEqual({ money: 0, income: 0 });
  expect(e.accounts.sheng.income).toBe(120);
  expect(deserialize(serialize(w)).map.facilities).toEqual(w.map.facilities);
});
it("自绘图增删后编号稳定，兼容旧五点模板且不再生成南北哨", () => {
  let raw = "";
  vi.stubGlobal("localStorage", {
    getItem: () => raw,
    setItem: (_: string, s: string) => (raw = s),
  });
  try {
    const m = template();
    m.customName = "天险";
    placeSite(m, "gate", { x: 45, y: 62 });
    placeSite(m, "campA", { x: 46, y: 90 });
    placeSite(m, "remove", { x: 45, y: 62 });
    placeSite(m, "gate", { x: 55, y: 50 });
    storeMaps([m]);
    expect(loadMaps()).toEqual([m]);
    const data = JSON.parse(raw);
    data[0].sites = [
      [21, 70],
      [45, 25],
      [45, 96],
      [100, 63],
      [65, 49],
    ];
    raw = JSON.stringify(data);
    expect(loadMaps()[0].facilities.map((f) => f.position)).toEqual([
      { x: 21, y: 70 },
      { x: 100, y: 63 },
      { x: 65, y: 49 },
    ]);
  } finally {
    vi.unstubAllGlobals();
  }
});
it.each(["move", "forcedMarch"] as const)(
  "%s 提前到达也执行完整100步停火，过后恢复接敌",
  (kind) => {
    const { w, a, b } = battle();
    a.position = { x: 25, y: 44 };
    b.position = { x: 27.2, y: 44 };
    issueOrder(w, "shuo", [b.id], "defend");
    issueOrder(w, "sheng", [a.id], kind, { x: 25.1, y: 44 });
    const count = strength(b);
    for (let i = 0; i < 100; i++) step(w);
    expect(strength(b)).toBe(count);
    expect(canStrike(w, a, b)).toBe(false);
    expect(a.orders).toHaveLength(0);
    step(w);
    expect(canStrike(w, a, b)).toBe(true);
    expect(a.orders[0].targetArmyId).toBe(b.id);
  },
);
it("行军直线收尾，标记被占时紧邻落位，转弯不得穿越河岸", () => {
  const { w, a, b } = battle();
  a.position = { x: 23.5, y: 42.5 };
  b.position = { x: 88, y: 91 };
  const goal = { x: 31.25, y: 45.7 };
  issueOrder(w, "sheng", [a.id], "move", goal);
  expect(a.orders[0].path).toEqual([goal]);
  for (let i = 0; i < 200 && a.orders.length; i++) {
    const d = distance(a.position, goal);
    step(w);
    expect(distance(a.position, goal)).toBeLessThan(d);
  }
  expect(distance(a.position, goal)).toBeLessThan(0.01);
  b.position = { x: 39, y: 43 };
  updateIntelligence(w);
  issueOrder(w, "sheng", [a.id], "move", b.position);
  expect(distance(a.orders[0].destination!, b.position)).toBeLessThanOrEqual(4);
  b.position.x = 100;
  for (let y = 0; y < 50; y++) w.map.cells[y * 128 + 34] = "river";
  const end = { x: 37.5, y: 45.5 };
  issueOrder(w, "sheng", [a.id], "move", end);
  let p = a.position;
  for (const q of a.orders[0].path) {
    for (let j = 0; j <= 100; j++)
      expect(
        passable(w.map, {
          x: p.x + ((q.x - p.x) * j) / 100,
          y: p.y + ((q.y - p.y) * j) / 100,
        }),
      ).toBe(true);
    p = q;
  }
  expect(p).toEqual(end);
});
it("断粮仅暂停本军新车，保存路线、在途车和开关，恢复后可手动派车", () => {
  const { w, a, e } = battle();
  a.food = 1;
  setSupplyRoute(w, "sheng", a.id, [{ x: 41, y: 61 }]);
  toggleSupply(w, "sheng", a.id);
  w.tick = CONVOY_INTERVAL;
  updateEconomy(w);
  expect(e.convoys).toHaveLength(0);
  expect(dispatchConvoy(w, "sheng", a.id).ok).toBe(false);
  expect(deserialize(serialize(w)).armies[0].supplyPaused).toBe(true);
  toggleSupply(w, "sheng", a.id);
  expect(dispatchConvoy(w, "sheng", a.id).ok).toBe(true);
  toggleSupply(w, "sheng", a.id);
  const start = { ...e.convoys[0].position };
  w.tick++;
  updateEconomy(w);
  expect(distance(start, e.convoys[0].position)).toBeCloseTo(CONVOY_SPEED);
  expect(e.routes[a.id]).toEqual([{ x: 41, y: 61 }]);
});

it("长距离斜行保持方向，标记点有友军原地防御时不偏离九格", () => {
  const { a, w } = battle();
  a.position = { x: 10.5, y: 10.5 };
  const goal = { x: 40.5, y: 34.5 };
  expect(issueOrder(w, "sheng", [a.id], "move", goal).ok).toBe(true);
  expect(a.orders[0].path).toEqual([goal]);
  const friend = structuredClone(a);
  friend.id = "guard";
  friend.position = goal;
  w.armies.push(friend);
  issueOrder(w, "sheng", [friend.id], "defend");
  issueOrder(w, "sheng", [a.id], "move", goal);
  expect(distance(a.orders[0].destination!, goal)).toBeCloseTo(3.6);
});
