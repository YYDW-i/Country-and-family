import { expect, it } from "vitest";
import { createTraining, type Victory } from "../src/systems/training";
import { step } from "../src/core/engine";
import { strength } from "../src/core/world";
import { issueOrder, issueAttack, issueGarrison } from "../src/core/commands";
import { resolveCombat } from "../src/systems/combat";
import { updateLogistics } from "../src/systems/logistics";
import {
  updateEconomy,
  dispatchConvoy,
  headquarters,
  CONVOY_INTERVAL,
} from "../src/systems/economy";
import { updateIntelligence } from "../src/systems/intelligence";
import { distance } from "../src/systems/map";
import { isGuard } from "../src/systems/structures";
import { serialize, deserialize } from "../src/persistence/save";
import { checkOutcome } from "../src/systems/campaign";
import { Duel, viewFor, duelMission } from "../src/online/duel";
function duel(mode: Victory = "annihilate", days = 16) {
  const w = createTraining("linchuan", mode, 128, "normal", undefined, days);
  w.map.cells.fill("plain");
  const [a, b] = [w.armies[0], w.armies[6]];
  a.position = { x: 40, y: 60 };
  b.position = { x: 50, y: 60 };
  const allies = w.armies.slice(1, 4);
  w.armies = [a, b];
  w.phase = "battle";
  const run = (n: number) => {
    for (let i = 0; i < n; i++) step(w);
  };
  return { w, a, b, allies, run };
}
it.each(["capture", "defend", "annihilate"] as const)(
  "可选战期 %s，读档与东西两军目标使用同一时限",
  (kind) => {
    const { w } = duel(kind, 27);
    const n = deserialize(serialize(w));
    expect(n.training?.limit).toBe(27 * 1440);
    n.tick = 27 * 1440 - 1;
    checkOutcome(n);
    expect(n.result).toBeFalsy();
    n.tick++;
    checkOutcome(n);
    expect(n.result?.winner).toBe(kind === "defend" ? "sheng" : "shuo");
    w.phase = "camp";
    new Duel(w);
    expect(duelMission(viewFor(w, "shuo"), true).description).toContain("27");
    expect(() => duel(kind, 0)).toThrow();
    expect(() => duel(kind, 366)).toThrow();
  },
);
it("自动齐射、冷却普攻、再次齐射，休整不主动释放", () => {
  const { w, a, b, run } = duel();
  w.duel = true;
  for (const c of a.cohorts) c.troopType = "archers";
  issueOrder(w, "shuo", [b.id], "defend");
  run(1);
  expect(a.combat?.skillName).toBe("万箭齐发");
  run(40);
  expect(a.combat?.tick).toBe(41);
  expect(a.combat?.skillName).toBeUndefined();
  run(320);
  expect(a.combat?.skillName).toBe("万箭齐发");
  expect(a.skill?.readyAt).toBe(721);
});
it("骑兵贴身时自行拉开间距，助跑后冲击，冷却普攻，防御令不出阵", () => {
  const { w, a, b, run } = duel();
  w.duel = true;
  a.cohorts.forEach((c) => (c.troopType = "lightCavalry"));
  a.position.x = 47.8;
  issueOrder(w, "shuo", [b.id], "defend");
  run(1);
  expect(a.orders[0].runupUntil).toBeGreaterThan(1);
  const x = a.position.x;
  run(40);
  expect(a.position.x).toBeLessThan(x - 2);
  for (let i = 0; i < 220 && a.charge?.phase !== "impact"; i++) step(w);
  expect(a.charge?.phase).toBe("impact");
  expect(a.combat?.chargeMultiplier).toBe(1.85);
  run(35);
  expect(a.combat?.chargeMultiplier).toBe(1);
  issueOrder(w, "sheng", [a.id], "defend");
  const pos = { ...a.position };
  run(40);
  expect(a.position).toEqual(pos);
});
it("进驻不会攻打己方，抵达后进入防御，途中易帜则取消", () => {
  const { w, a, b, run } = duel();
  b.position.x = 112;
  const home = headquarters(w, "sheng")!;
  a.position = { x: home.position.x + 6, y: home.position.y };
  expect(issueGarrison(w, "shuo", [b.id], home.id).ok).toBe(false);
  expect(issueGarrison(w, "sheng", [a.id], home.id).ok).toBe(true);
  expect(deserialize(serialize(w)).armies[0].orders[0].garrisonId).toBe("west");
  run(115);
  expect(a.orders[0].kind).toBe("defend");
  expect(isGuard(w, home, a)).toBe(true);
  issueGarrison(w, "sheng", [a.id], home.id);
  home.owner = "shuo";
  run(1);
  expect(a.orders).toHaveLength(0);
});
it("东军可进驻己方主营，命令按客方视角显示", () => {
  const { w, b } = duel();
  w.phase = "camp";
  const d = new Duel(w);
  d.prepare(1);
  d.pump(60001);
  expect(d.submit("shuo", { op: "garrison", ids: [b.id], id: "west" }).ok).toBe(
    true,
  );
  expect(b.orders[0].garrisonId).toBe("city");
  expect(viewFor(w, "shuo").armies[0].orders[0].garrisonId).toBe("west");
});
it("三军同攻从不同方向同时接敌，不重叠", () => {
  const { w, a, b, allies, run } = duel();
  w.duel = true;
  const team = [a, ...allies.slice(0, 2)];
  w.armies = [...team, b];
  team.forEach((u, i) => {
    u.position = { x: 39 - i * 4, y: 60 };
    u.cohorts.forEach((c) => (c.troopType = "heavyInfantry"));
  });
  b.cohorts.forEach((c) => (c.count *= 4));
  issueOrder(w, "shuo", [b.id], "defend");
  updateIntelligence(w);
  expect(
    issueAttack(
      w,
      "sheng",
      team.map((u) => u.id),
      b.id,
    ).ok,
  ).toBe(true);
  const slots = team.map((u) => u.orders[0].destination!);
  expect(
    slots.every((p, i) =>
      slots.slice(i + 1).every((q) => distance(p, q) >= 3.599),
    ),
  ).toBe(true);
  run(820);
  expect(
    team
      .map((u) => [
        u.id,
        Math.round(distance(u.position, b.position) * 10) / 10,
        u.combat?.targetArmyId,
      ])
      .filter((v) => v[2] !== b.id),
  ).toEqual([]);
  expect(
    team.every((u, i) =>
      team.slice(i + 1).every((v) => distance(u.position, v.position) >= 3.599),
    ),
  ).toBe(true);
});
it("两面夹击减防并额外打击组织士气，单面密集不触发", () => {
  const { w, a, b, allies } = duel();
  const other = allies[0];
  w.armies.push(other);
  b.position.x = a.position.x + 2.1;
  other.position = { x: b.position.x + 2.2, y: b.position.y + 0.45 };
  w.tick = 10;
  resolveCombat(w);
  expect(b.encircled).toBe(true);
  expect(a.combat?.defenseMultiplier).toBeCloseTo(0.8);
  const before = [b.organization, b.morale];
  updateLogistics(w, new Set(), new Set([b.id]));
  expect(b.organization).toBeCloseTo(before[0] - 0.45);
  expect(b.morale).toBeCloseTo(before[1] - 0.65);
  other.position = { x: a.position.x - 4, y: a.position.y };
  resolveCombat(w);
  expect(b.encircled).toBe(false);
  expect(a.combat?.defenseMultiplier).toBe(1);
});
it("十万人长途供粮按人日连续派车，途经友军不领粮，送达后物资守恒", () => {
  const { w, a, b, allies } = duel();
  const other = allies[0];
  w.armies.push(other);
  const h = headquarters(w, "sheng")!;
  h.position = { x: 4.5, y: 60.5 };
  a.position = { x: 125.5, y: 60.5 };
  b.position.y = 106;
  other.position = { x: 7.5, y: 60.5 };
  other.supplyPaused = true;
  a.cohorts[0].count = 70000;
  a.cohorts[1].count = 30000;
  a.food = 1;
  other.food = 0.5;
  w.economy!.accounts.sheng.money = 4000;
  expect(dispatchConvoy(w, "sheng", a.id).ok).toBe(true);
  const carts = () => w.economy!.convoys.filter((c) => c.armyId === a.id);
  expect(carts()[0].cargo).toBe(strength(a) * 0.5);
  expect(w.economy!.accounts.sheng.money).toBe(3500);
  for (w.tick = 1; w.tick <= CONVOY_INTERVAL; w.tick++) updateEconomy(w);
  expect(carts().length).toBe(2);
  expect(deserialize(serialize(w)).economy?.convoys.length).toBe(2);
  for (; w.tick < 605; w.tick++) updateEconomy(w);
  expect(a.food).toBe(1.5);
  expect(other.food).toBe(0.5);
});
it("骑兵保留目标，冷却结束再退开并完成第二轮冲锋", () => {
  const { w, a, b, run } = duel();
  w.duel = true;
  a.cohorts.forEach((c) => (c.troopType = "heavyCavalry"));
  b.cohorts.forEach((c) => {
    c.training = 0;
    c.equipment = 10;
    c.experience = 0;
  });
  b.organization = 100;
  issueOrder(w, "shuo", [b.id], "defend");
  for (let i = 0; i < 260 && a.charge?.phase !== "impact"; i++) step(w);
  expect(a.charge?.phase).toBe("impact");
  const ready = a.charge!.readyAt;
  run(ready - w.tick - 1);
  expect(a.orders[0].kind).toBe("attack");
  run(1);
  expect(a.orders[0].runupUntil).toBeGreaterThan(w.tick);
  const snapshot = deserialize(serialize({ ...w, duel: undefined }));
  expect(snapshot.armies[0].orders[0].runupUntil).toBe(a.orders[0].runupUntil);
  for (let i = 0; i < 280 && a.charge?.phase !== "impact"; i++) step(w);
  expect(a.charge?.phase).toBe("impact");
  expect(a.charge!.readyAt).toBeGreaterThan(ready);
});
it("攻击目标消失，搜索到最后位置后结束攻击并休整", () => {
  const { w, a, b, run } = duel();
  w.duel = true;
  issueAttack(w, "sheng", [a.id], b.id);
  b.position.x = 105;
  updateIntelligence(w);
  run(300);
  expect(a.orders).toHaveLength(0);
  expect(a.status).toBe("resting");
  expect(a.autoResting).toBe(true);
});
it("待命会休整，防御时半速恢复，遇敌转为原地还击", () => {
  const { w, a, b, run } = duel();
  w.duel = true;
  b.position.x = 100;
  a.stamina = 40;
  run(1);
  expect(a.status).toBe("resting");
  expect(a.stamina).toBeCloseTo(40.035);
  issueOrder(w, "sheng", [a.id], "defend");
  run(1);
  expect(a.stamina).toBeCloseTo(40.0525);
  expect(a.guardResting).toBe(true);
  b.position.x = 42;
  updateIntelligence(w);
  run(1);
  expect(a.guardResting).toBe(false);
  expect(a.combat?.targetArmyId).toBe(b.id);
});
