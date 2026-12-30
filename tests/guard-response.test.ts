import { expect, it } from "vitest";
import { beginBattle, createRealm } from "../src/kingdoms/realm";
import { createTraining } from "../src/systems/training";
import { issueGarrison, issueOrder } from "../src/core/commands";
import { step } from "../src/core/engine";
import { strength } from "../src/core/world";
import { resolveCombat } from "../src/systems/combat";
import { Duel, viewFor } from "../src/online/duel";
import { serialize, deserialize } from "../src/persistence/save";
import { defenseFormation } from "../src/systems/tactics";
import { siteDefense } from "../src/systems/structures";

function match(mode: "单机" | "联机" | "三国", guard = true) {
  const w =
    mode === "三国"
      ? beginBattle(createRealm("shu"), "汉中", "长安")
      : createTraining("linchuan", "annihilate");
  const gate = w.map.facilities.find((f) => f.type === "pass")!;
  const east = mode === "联机";
  gate.owner = east ? "shuo" : "sheng";
  w.map.cells.fill("plain");
  const d = w.armies.find((x) => x.factionId === gate.owner)!,
    a = w.armies.find((x) => x.factionId !== gate.owner)!;
  w.armies = [d, a];
  w.phase = "battle";
  for (const x of [d, a]) {
    x.orders = [];
    x.status = "idle";
    x.cohorts.forEach(
      (c) => (c.troopType = x === d ? "heavyInfantry" : "archers"),
    );
  }
  d.position = { ...gate.position };
  a.position = { ...gate.position, x: d.position.x + (east ? -24 : 24) };
  if (east) {
    w.phase = "camp";
    const server = new Duel(w);
    server.prepare(1);
    server.pump(60001);
    expect(
      server.submit("shuo", { op: "garrison", ids: [d.id], id: gate.id }).ok,
    ).toBe(true);
  } else if (guard)
    expect(issueGarrison(w, d.factionId, [d.id], gate.id).ok).toBe(true);
  else {
    d.position.x -= 12;
    gate.owner = null;
    expect(issueOrder(w, d.factionId, [d.id], "defend").ok).toBe(true);
  }
  step(w);
  expect(d.orders[0]?.kind).toBe("defend");
  expect(d.combat).toBeUndefined();
  a.position = { ...d.position, x: d.position.x + (east ? -12 : 12) };
  return { w, d, a, gate };
}
it.each(["三国", "单机", "联机"] as const)(
  "%s 关隘内的步兵承受射击时保持两重防御，并在原处还击",
  (mode) => {
    const { w, d, a, gate } = match(mode);
    const before = strength(a);
    for (let n = 0; n < 20; n++) step(w);
    expect(a.combat?.targetArmyId).toBe(d.id);
    expect(a.combat?.defenseMultiplier).toBeGreaterThanOrEqual(1.5 * 1.65);
    expect(strength(a)).toBeLessThan(before);
    expect(d.combat).toMatchObject({ tick: w.tick, targetArmyId: a.id });
    expect(d.position).toEqual(gate.position);
    expect(d.status).toBe("defending");
    expect(d.orders[0]?.garrisonId).toEqual(gate.id);
    if (w.duel)
      expect(viewFor(w, "shuo").armies[0].combat?.outgoing).toBeGreaterThan(0);
    else
      expect(
        deserialize(serialize(w)).armies.find((x) => x.id === d.id)?.orders[0]
          ?.garrisonId,
      ).toBe(gate.id);
  },
);
it("野外防御保持阵形，受击才能超出本兵种射程还击，敌方停手立即停止", () => {
  const { w, d, a } = match("单机", false);
  expect(siteDefense(w, d)).toBe(1);
  expect(defenseFormation(d)).toBe(1.5);
  resolveCombat(w);
  expect(d.combat?.outgoing).toBeGreaterThan(0);
  expect(d.status).toBe("defending");
  const before = strength(a);
  a.marchUntil = w.tick + 10;
  w.tick++;
  resolveCombat(w);
  expect(d.combat?.tick).not.toEqual(w.tick);
  expect(strength(a)).toEqual(before);
});
it("断粮、溃散、普通待命不触发远距还击，近身接敌不重复结算", () => {
  const { w, d, a } = match("单机");
  d.food = 0;
  resolveCombat(w);
  expect(d.combat).toBeUndefined();
  d.food = 1;
  d.status = "routed";
  resolveCombat(w);
  expect(d.combat).toBeUndefined();
  d.orders = [];
  d.status = "idle";
  resolveCombat(w);
  expect(d.combat).toBeUndefined();
  a.position.x = d.position.x + 2;
  issueOrder(w, d.factionId, [d.id], "defend");
  resolveCombat(w);
  expect(a.combat?.incoming).toBeCloseTo(d.combat!.outgoing);
});

it("多支远军同轮射击时只回击最近的实际攻击者，不对未出手的近敌开火", () => {
  const { w, d, a } = match("三国");
  const near = structuredClone(a),
    quiet = structuredClone(a);
  near.id = "archers-near";
  quiet.id = "marching";
  near.position.x = d.position.x + 8;
  quiet.position.x = d.position.x + 5;
  quiet.marchUntil = w.tick + 5;
  w.armies = [near, quiet, d, a];
  resolveCombat(w);
  expect(d.combat?.targetArmyId).toBe(near.id);
  expect(near.combat?.incoming).toBeCloseTo(d.combat!.outgoing);
  expect(a.combat?.incoming).toBe(0);
  expect(quiet.combat).toBeUndefined();
});
