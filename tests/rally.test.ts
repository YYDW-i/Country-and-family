import { expect, it } from "vitest";
import { createWorld, strength } from "../src/core/world";
import { resolveCombat } from "../src/systems/combat";
import { updateLogistics } from "../src/systems/logistics";
import { nextCampaign } from "../src/systems/growth";
import { applyArmySetup } from "../src/systems/setup";
import { serialize, deserialize } from "../src/persistence/save";
import {
  splitBattleArmy,
  mergeBattleArmies,
  attributeKeys,
} from "../src/systems/reorganization";
import { step, advance } from "../src/core/engine";
function field() {
  const w = createWorld(),
    a = w.armies[0],
    support = w.armies[1],
    enemy = w.armies.find((a) => a.id === "n0")!;
  w.armies = [a, support, enemy];
  a.position = { x: 32, y: 60 };
  support.position = { x: 36, y: 60 };
  enemy.position = { x: 96, y: 60 };
  a.status = "routed";
  a.morale = 0;
  a.organization = 0;
  a.orders = [];
  return { w, a, support, enemy };
}
it("军团初始人数独立于每战基准，跨战役保留并供12%溃散判定", () => {
  const w = createWorld(),
    a = w.armies[0];
  a.cohorts[0].count = 600;
  a.cohorts[1].count = 400;
  w.result = { winner: "sheng", reason: "继承", tick: 0 };
  w.phase = "report";
  const n = nextCampaign(w),
    inherited = n.armies.find((b) => b.id === a.id)!;
  expect(inherited.initialStrength).toBe(1000);
  expect(inherited.formationStrength).toBe(4200);
  n.phase = "camp";
  expect(
    applyArmySetup(n, [
      {
        armyId: inherited.id,
        troopType: "archers",
        count: 5000,
        veteranPercent: 50,
        training: 70,
      },
    ]).ok,
  ).toBe(true);
  expect(inherited.formationStrength).toBe(5000);
});
it("仅改训练或兵种而未改变人数，不降低伤亡后军团的初始基准", () => {
  const w = createWorld(),
    a = w.armies[0];
  a.cohorts.forEach((c, i) => (c.count = i ? 0 : 1000));
  w.phase = "camp";
  expect(
    applyArmySetup(w, [
      {
        armyId: a.id,
        count: 1000,
        troopType: "archers",
        veteranPercent: 30,
        training: 90,
      },
    ]).ok,
  ).toBe(true);
  expect(a.formationStrength).toBe(4200);
});
it("12%严格边界以军团初始人数计算，重整后不因同一次低兵力立即再次溃散", () => {
  for (const count of [480, 479]) {
    const w = createWorld(),
      a = w.armies[0],
      b = w.armies.find((a) => a.id === "n0")!;
    w.armies = [a, b];
    a.position = { x: 32, y: 60 };
    b.position = { x: 37, y: 60 };
    a.formationStrength = 4000;
    a.initialStrength = 1000;
    a.morale = 100;
    a.organization = 100;
    a.cohorts.forEach((c, i) => {
      c.troopType = "archers";
      c.count = i ? 0 : count;
    });
    resolveCombat(w);
    expect(a.status).toBe(count === 480 ? "fighting" : "routed");
    if (count === 479) {
      expect(a.strengthRoutTriggered).toBe(true);
      a.status = "idle";
      a.morale = 100;
      a.organization = 50;
      resolveCombat(w);
      expect(a.status).toBe("fighting");
      a.organization = 9;
      resolveCombat(w);
      expect(a.status).toBe("routed");
    }
  }
});
it("友军6格内地面可达支援后组织精确50士气100，不恢复其他资源和人数", () => {
  const { w, a } = field();
  a.stamina = 20;
  a.food = 70;
  a.equipmentReserve = 30;
  w.tick = 1;
  a.supplied = false;
  const count = strength(a);
  updateLogistics(w);
  expect(a.status).toBe("idle");
  expect(a.organization).toBe(50);
  expect(a.morale).toBe(100);
  expect(strength(a)).toBe(count);
  expect(a.stamina).toBeLessThan(21);
  expect(a.food).toBeLessThanOrEqual(70);
  expect(a.equipmentReserve).toBe(30);
  expect(
    w.events.some((e) => e.text.includes("支援") && e.text.includes(a.name)),
  ).toBe(true);
});
it("敌我支援规则一致，暂停不触发集结", () => {
  const { w, a, support, enemy } = field();
  a.factionId = support.factionId = "shuo";
  enemy.factionId = "sheng";
  advance(w, 10, 4, true);
  expect(a.status).toBe("routed");
  updateLogistics(w);
  expect(a.organization).toBe(50);
  expect(a.morale).toBe(100);
});
it("同一批贴身援军不反复刷新，离开再靠近可重新支援", () => {
  const { w, a, support } = field();
  updateLogistics(w);
  a.status = "routed";
  a.morale = 0;
  a.organization = 0;
  updateLogistics(w);
  expect(a.status).toBe("routed");
  expect(a.morale).toBeLessThan(1);
  support.position = { x: 50, y: 60 };
  updateLogistics(w);
  support.position = { x: 36, y: 60 };
  updateLogistics(w);
  expect(a.status).toBe("idle");
  expect(a.morale).toBe(100);
  expect(a.organization).toBe(50);
});
it("分离贴身援军不会凭新番号绕过已消耗的支援记录", () => {
  const { w, a, support } = field();
  updateLogistics(w);
  a.status = "routed";
  a.morale = 0;
  a.organization = 0;
  const opts = {
    frontName: support.name,
    rearName: "援军后队",
    frontCounts: Object.fromEntries(
      support.cohorts.map((c) => [c.id, c.count / 2]),
    ),
    frontAttributes: Object.fromEntries(
      attributeKeys.map((k) => [k, support[k]]),
    ),
  };
  const rear = splitBattleArmy(w, support.id, opts);
  expect(a.rallyBlockedSupportIds).toContain(rear);
  updateLogistics(w);
  expect(w.armies.find((b) => b.id === a.id)!.status).toBe("routed");
});
it("合并回到12%线上会重新启用人数判定，下一次受损跌破会溃散", () => {
  const { w, a, support, enemy } = field();
  a.status = "idle";
  a.morale = 100;
  a.organization = 100;
  a.formationStrength = 1000;
  a.strengthRoutTriggered = true;
  support.formationStrength = 1000;
  support.cohorts.forEach((c, i) => {
    c.count = i ? 0 : 140;
    c.troopType = "heavyInfantry";
  });
  a.cohorts.forEach((c, i) => (c.count = i ? 0 : 100));
  a.lossCarry = 0.999;
  support.lossCarry = 0;
  enemy.position = { x: 33.5, y: 60 };
  const id = mergeBattleArmies(w, [a.id, support.id], "重整合军"),
    merged = w.armies.find((a) => a.id === id)!;
  expect(strength(merged)).toBe(240);
  expect(merged.strengthRoutTriggered).toBe(false);
  resolveCombat(w);
  expect(strength(merged)).toBeLessThan(240);
  expect(merged.status).toBe("routed");
});
it("隔河未参与支援的友军不消耗资格，随后取得短通路可正常支援", () => {
  const { w, a, support } = field();
  w.map.cells.fill("plain");
  for (let y = 0; y < 85; y++) w.map.cells[y * 128 + 61] = "river";
  a.position = { x: 63.5, y: 77.5 };
  support.position = { x: 67.5, y: 77.5 };
  const other = structuredClone(support);
  other.id = "across-river";
  other.name = "渡河援军";
  other.position = { x: 60.5, y: 80.5 };
  other.cohorts.forEach((c, i) => (c.id = `river-support-${i}`));
  w.armies.push(other);
  updateLogistics(w);
  expect(a.morale).toBe(100);
  expect(a.rallyBlockedSupportIds).not.toContain(other.id);
  a.status = "routed";
  a.morale = 0;
  a.organization = 0;
  support.position = { x: 90, y: 90 };
  w.map.cells[82 * 128 + 61] = "bridge";
  other.position = { x: 60.5, y: 81.5 };
  updateLogistics(w);
  expect(a.status).toBe("idle");
  expect(a.morale).toBe(100);
  expect(a.organization).toBe(50);
});
it("距离、隔河、敌军、溃散援军、覆灭军团均不满足支援条件", () => {
  for (const kind of ["far", "river", "enemy", "routed", "dead", "self"]) {
    const { w, a, support } = field();
    if (kind === "far") support.position.x = 38.01;
    if (kind === "river")
      for (let y = 0; y < 128; y++) w.map.cells[y * 128 + 34] = "river";
    if (kind === "enemy") support.factionId = "shuo";
    if (kind === "routed") {
      support.status = "routed";
      support.morale = 0;
      support.organization = 0;
    }
    if (kind === "dead") a.cohorts.forEach((c) => (c.count = 0));
    if (kind === "self") w.armies = w.armies.filter((b) => b.id !== support.id);
    updateLogistics(w);
    expect(a.status, kind).toBe("routed");
    expect(a.morale, kind).toBeLessThan(1);
  }
});
it("无援军仍保留自然集结条件，不会凭空恢复到100士气", () => {
  const { w, a, support } = field();
  support.position.x = 50;
  a.morale = 36;
  a.organization = 41;
  updateLogistics(w);
  expect(a.status).toBe("idle");
  expect(a.morale).toBeLessThan(37);
});
it("新集结的部队本步不连锁支援，下一步可正常支援其他友军", () => {
  const { w, a, support } = field();
  support.position.x = 28;
  const b = structuredClone(a);
  b.id = "second-routed";
  b.position.x = 36;
  b.cohorts.forEach((c, i) => (c.id = `second-${i}`));
  w.armies.push(b);
  updateLogistics(w);
  expect(a.status).toBe("idle");
  expect(b.status).toBe("routed");
  updateLogistics(w);
  expect(b.status).toBe("idle");
  expect(b.organization).toBe(50);
});
it("支援集结后可自动攻击，兵力低于12%也能继续作战", () => {
  const { w, a, support, enemy } = field();
  a.cohorts.forEach((c, i) => (c.count = i ? 0 : 200));
  a.strengthRoutTriggered = true;
  support.position = { x: 28, y: 60 };
  enemy.position = { x: 33.8, y: 60 };
  step(w);
  expect(a.status).not.toBe("routed");
  expect(a.morale).toBe(100);
  expect(a.organization).toBe(50);
  step(w);
  expect(a.status).toBe("fighting");
  expect(a.orders[0]?.targetArmyId).toBe(enemy.id);
});
it("支援记录与初始基准存读档保留，读档不能重复刷支援", () => {
  const { w, a } = field();
  updateLogistics(w);
  const n = deserialize(serialize(w)),
    copy = n.armies.find((b) => b.id === a.id)!;
  expect(copy.formationStrength).toBe(4200);
  copy.status = "routed";
  copy.morale = 0;
  copy.organization = 0;
  updateLogistics(n);
  expect(copy.status).toBe("routed");
  const legacy = { ...createWorld(), schemaVersion: 0 };
  legacy.armies.forEach((a) => delete a.formationStrength);
  expect(deserialize(JSON.stringify(legacy)).armies[0].formationStrength).toBe(
    4200,
  );
});
it("初始基准、兵力触发和支援记录分离/合并后保留守恒", () => {
  const w = createWorld(),
    a = w.armies[0];
  a.formationStrength = 80000;
  a.strengthRoutTriggered = true;
  a.rallyBlockedSupportIds = ["s1"];
  const opts = {
    frontName: a.name,
    rearName: "玄甲后军",
    frontCounts: Object.fromEntries(a.cohorts.map((c) => [c.id, c.count / 2])),
    frontAttributes: Object.fromEntries(attributeKeys.map((k) => [k, a[k]])),
  };
  const rear = splitBattleArmy(w, a.id, opts),
    front = w.armies.find((b) => b.id === a.id)!,
    back = w.armies.find((b) => b.id === rear)!;
  expect(front.formationStrength! + back.formationStrength!).toBe(80000);
  expect(back.strengthRoutTriggered).toBe(true);
  mergeBattleArmies(w, [front.id, rear], "玄甲合军");
  expect(w.armies[0].formationStrength).toBe(80000);
  expect(w.armies[0].strengthRoutTriggered).toBe(true);
  expect(w.armies[0].rallyBlockedSupportIds).toContain("s1");
});
it("存档拒绝非法初始人数、溃散标记和支援记录", () => {
  for (const bad of [
    { formationStrength: -1 },
    { formationStrength: NaN },
    { strengthRoutTriggered: "yes" },
    { rallyBlockedSupportIds: "s1" },
    { rallyBlockedSupportIds: [12] },
  ]) {
    const w = createWorld();
    Object.assign(w.armies[0], bad);
    expect(() => deserialize(serialize(w))).toThrow();
  }
});
