import { describe, expect, it } from "vitest";
import {
  createRealm,
  beginBattle,
  endSeason,
  finishCampaignBattle,
  checkRealm,
} from "../src/kingdoms/realm";
import { createTraining } from "../src/systems/training";
import { issueGarrison, issueAttack } from "../src/core/commands";
import { step } from "../src/core/engine";
import { strength } from "../src/core/world";
import { updateControl, finishBattle } from "../src/systems/campaign";
import { siteDefense } from "../src/systems/structures";
import { serialize, deserialize } from "../src/persistence/save";
import { applyArmySetup } from "../src/systems/setup";
import { raiseArmy, configureOpening } from "../src/systems/economy";
import { cities } from "../src/kingdoms/atlas";
import {
  enlist,
  transferTroops,
  national,
  service,
  reserve,
  headcount,
  battlePool,
} from "../src/kingdoms/register";
import { seatMap } from "../src/kingdoms/seatMap";
import { findPath, passable } from "../src/systems/map";
const start = () => beginBattle(createRealm("shu"), "汉中", "长安");
function garrison() {
  const w = start();
  w.phase = "battle";
  w.map.cells.fill("plain");
  const gate = w.map.facilities.find((f) => f.type === "pass")!;
  gate.owner = "sheng";
  const [a, b] = w.armies;
  const e = w.armies.find((x) => x.factionId === "shuo")!;
  w.armies = [a, b, e];
  a.position = { x: gate.position.x - 1, y: gate.position.y };
  b.position = { x: 15, y: 15 };
  e.position = { x: gate.position.x + 13, y: gate.position.y };
  return { w, gate, a, b, e };
}
describe("城关", () => {
  it("训练中立，三国攻守关隘属于守方", () => {
    const gates = (w: ReturnType<typeof start>) =>
      w.map.facilities.filter((f) => f.type === "pass").map((f) => f.owner);
    expect(gates(createTraining("linchuan", "capture"))).toEqual([null]);
    expect(new Set(gates(start()))).toEqual(new Set(["shuo"]));
    const r = createRealm("shu");
    r.threat = { from: "长安", to: "汉中" };
    expect(new Set(gates(beginBattle(r, "长安", "汉中", true)))).toEqual(
      new Set(["sheng"]),
    );
  });
  it("关隘只能一军预约，登楼防御只射程内还击，读档仍驻守，可点名出关", () => {
    const { w, a, b, e, gate } = garrison();
    expect(issueGarrison(w, "sheng", [a.id, b.id], gate.id).ok).toBe(false);
    expect(issueGarrison(w, "sheng", [a.id], gate.id).ok).toBe(true);
    expect(issueGarrison(w, "sheng", [b.id], gate.id).ok).toBe(false);
    for (let i = 0; i < 70; i++) step(w);
    expect(a.orders[0]).toMatchObject({ kind: "defend", garrisonId: gate.id });
    expect(a.position).toEqual(gate.position);
    expect(siteDefense(w, a)).toBe(1.65);
    expect(deserialize(serialize(w)).armies[0].orders[0].garrisonId).toBe(
      gate.id,
    );
    expect(a.combat).toBeUndefined();
    e.position = { x: a.position.x + 2.1, y: a.position.y };
    step(w);
    expect(a.combat?.tick).toBe(w.tick);
    expect(a.status).toBe("defending");
    e.position.x += 9;
    for (let i = 0; i < 20; i++) step(w);
    expect(a.position).toEqual(gate.position);
    expect(issueAttack(w, "sheng", [a.id], e.id).ok).toBe(true);
    expect(a.orders[0].garrisonId).toBeUndefined();
  });
  it("城防清零后占城的部队自动驻城，守关不被电脑改令", () => {
    const { w, a, b, e, gate } = garrison();
    const city = w.map.facilities.find((f) => f.id === "city")!;
    w.economy!.bases.shuo.hp = 0;
    a.position = { ...city.position };
    updateControl(w);
    expect(a.orders[0]).toMatchObject({ kind: "defend", garrisonId: "city" });
    gate.owner = "shuo";
    e.position = { ...gate.position };
    w.training!.victory = "annihilate";
    expect(issueGarrison(w, "shuo", [e.id], gate.id).ok).toBe(true);
    b.position = { x: gate.position.x - 10, y: gate.position.y };
    for (let i = 0; i < 135; i++) step(w);
    expect(e.orders[0]).toMatchObject({ kind: "defend", garrisonId: gate.id });
  });
});
it("战前无法超编或修改敌军，拒绝时不改变人数", () => {
  const w = start(),
    a = w.armies[0];
  const cfg = {
    armyId: a.id,
    troopType: a.cohorts[0].troopType,
    count: 100000,
    veteranPercent: 100,
    training: 100,
  };
  const old = strength(a);
  expect(applyArmySetup(w, [cfg]).ok).toBe(false);
  expect(strength(a)).toBe(old);
  expect(
    applyArmySetup(w, [{ ...cfg, armyId: w.armies.at(-1)!.id, count: 1 }]).ok,
  ).toBe(false);
});
it("三国户籍、征募与调防守恒，新军资历随季增长，旧档补齐兵籍", () => {
  const r = createRealm("shu"),
    name = "汉中";
  expect(national(r, "wei").people).toBe(4432881);
  expect(national(r, "wu")).toMatchObject({ people: 2300000, total: 230000 });
  expect(national(r, "shu")).toMatchObject({ people: 940000, total: 102000 });
  const before = service(r.rolls.towns[name].guard);
  expect(enlist(r, name, 100)).toBe(true);
  expect(national(r, "shu")).toMatchObject({ people: 939900, total: 102100 });
  expect(service(r.rolls.towns[name].guard).training).toBeLessThan(
    before.training,
  );
  expect(enlist(r, name, 999999)).toBe(false);
  expect(transferTroops(r, name, 500, "out")).toBe(true);
  expect(transferTroops(r, "成都", 500, "in")).toBe(true);
  expect(transferTroops(r, "长安", 1, "out")).toBe(false);
  expect(national(r, "shu").total).toBe(102100);
  const old = JSON.parse(JSON.stringify(r));
  delete old.rolls;
  old.version = 1;
  checkRealm(old);
  expect(national(old, "shu").total).toBe(102000);
  const bad = structuredClone(r);
  bad.rolls.field.shu[0] = -20;
  expect(() => checkRealm(bad)).toThrow();
  const prev = national(r, "shu");
  endSeason(r);
  expect(national(r, "shu").people).toBeGreaterThan(prev.people);
  expect(service(r.rolls.towns[name].guard).training).toBeGreaterThan(
    before.training,
  );
});
it("战场后备不会因阵亡恢复，撤兵按实际损失扣减且原图不变", () => {
  const w = start();
  const r = w.theater!.realm;
  const a = w.armies[0];
  const available = reserve(w, "sheng");
  w.phase = "battle";
  w.economy!.accounts.sheng.money = 90000;
  expect(raiseArmy(w, "sheng", "archers", available + 1).ok).toBe(false);
  a.cohorts[0].count -= 77;
  expect(reserve(w, "sheng")).toBe(available);
  finishBattle(w, "shuo", "退兵");
  const after = finishCampaignBattle(w);
  expect(national(after, "shu").total).toBe(national(r, "shu").total - 77);
  expect(headcount(battlePool(w.theater!, "sheng"))).toBe(
    headcount(r.rolls.field.shu),
  );
});
it("攻城时守关军团计入当地守军，耐久与军令可读回，军费不超本国预算", () => {
  const w = start(),
    e = w.economy!;
  const guards = w.armies.filter(
    (a) => a.factionId === "shuo" && a.orders[0]?.garrisonId,
  );
  expect(new Set(guards.map((a) => a.orders[0].garrisonId)).size).toBe(3);
  expect(guards.every((a) => siteDefense(w, a) === 1.65)).toBe(true);
  expect(reserve(w, "shuo")).toBe(0);
  const copy = deserialize(serialize(w));
  expect(copy.armies.filter((a) => a.orders[0]?.garrisonId)).toHaveLength(3);
  expect(() =>
    configureOpening(
      w,
      { ...e.accounts, sheng: { money: 999999, income: 1000 } },
      e.rations,
      "standard",
    ),
  ).toThrow(/预算/);
  expect(w.economy!.accounts.sheng.money).toBe(850);
});
it("所有城市地图不同，攻守方的营地和三路关隘可通行", () => {
  const shapes = new Set<string>();
  for (const c of cities) {
    for (const defense of [true, false]) {
      const map = seatMap(c.name, defense);
      if (!defense) shapes.add(map.cells.join(","));
      for (const f of map.facilities) {
        expect(passable(map, f.position), c.name + f.id).toBe(true);
        expect(
          findPath(map, map.facilities[0].position, f.position).length,
          c.name + f.id,
        ).toBeGreaterThan(0);
      }
    }
  }
  expect(shapes.size).toBe(cities.length);
}, 30000);
