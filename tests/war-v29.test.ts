import { it, expect } from "vitest";
import { createTraining } from "../src/systems/training";
import { issueSiteAttack } from "../src/core/commands";
import { step } from "../src/core/engine";
import { strength } from "../src/core/world";
import { updateControl } from "../src/systems/campaign";
import { updateIntelligence, observe } from "../src/systems/intelligence";
import { resolveCombat } from "../src/systems/combat";
import {
  dispatchConvoy,
  raiseArmy,
  routePreview,
  headquarters,
} from "../src/systems/economy";
import { siteState, HQ_HP, PASS_HP } from "../src/systems/structures";
import { serialize, deserialize } from "../src/persistence/save";
function siege() {
  const w = createTraining("linchuan", "annihilate", 128, "easy");
  w.map.cells.fill("plain");
  w.phase = "battle";
  const [a, b, c] = [w.armies[0], w.armies[6], w.armies[7]];
  w.armies = [a, b];
  const city = headquarters(w, "shuo")!,
    west = headquarters(w, "sheng")!;
  const gate = w.map.facilities.find((f) => f.id === "pass")!;
  const e = w.economy!;
  a.position = { ...city.position, x: city.position.x - 2.1 };
  b.position = { ...city.position };
  updateIntelligence(w);
  return { a, b, c, w, city, west, gate, e };
}
it("锁定城池的弓弩手优先射守军，忽略更近的城外部队", () => {
  const { a, b, c, w, city, e } = siege();
  for (const cohort of a.cohorts) cohort.troopType = "archers";
  a.position.x = city.position.x - 4.5;
  c.position = { ...a.position, y: a.position.y + 2.2 };
  w.armies.push(c);
  updateIntelligence(w);
  expect(issueSiteAttack(w, "sheng", [a.id], city.id).ok).toBe(true);
  resolveCombat(w);
  updateControl(w);
  expect(a.combat?.targetArmyId).toBe(b.id);
  expect(e.bases.shuo.hp).toBe(HQ_HP);
});
it("只剩一名溃兵仍须先清除，歼灭同一步不伤城", () => {
  const { w, b, a, c, city, e } = siege();
  c.position = { x: 50, y: 20 };
  w.armies.push(c);
  b.cohorts = b.cohorts.slice(0, 1);
  b.cohorts[0].count = 1;
  b.status = "routed";
  b.food = 0;
  b.lossCarry = 0.9999;
  expect(issueSiteAttack(w, "sheng", [a.id], city.id).ok).toBe(true);
  step(w);
  expect(strength(b)).toBe(0);
  expect(e.bases.shuo.hp).toBe(HQ_HP);
  step(w);
  expect(e.bases.shuo.hp).toBeLessThan(HQ_HP);
});
it.each(["west", "city", "pass"] as const)(
  "守军阻止自动破防和零耐久抢占 %s",
  (id) => {
    const { w, a, b, gate } = siege();
    gate.owner = "sheng";
    const f = w.map.facilities.find((f) => f.id === id)!;
    const [guard, assault] = f.owner === "sheng" ? [a, b] : [b, a];
    guard.position = { ...f.position, x: f.position.x + 2.8 };
    assault.position = { ...f.position };
    const state = siteState(w, f);
    state.hp = 2;
    updateControl(w);
    expect(state.hp).toBe(2);
    state.hp = 0;
    updateControl(w);
    expect(f.owner).toBe(guard.factionId);
    guard.position.x += 5;
    updateControl(w);
    expect(f.owner).toBe(assault.factionId);
  },
);
it("先到关格即获满耐久，经过外围不会破防，第二方必须先清守军", () => {
  const { a, b, gate, w } = siege();
  expect(gate.owner).toBeNull();
  a.position = { ...gate.position, x: gate.position.x - 2.5 };
  expect(issueSiteAttack(w, "sheng", [a.id], gate.id).ok).toBe(true);
  for (let i = 0; i < 30; i++) updateControl(w);
  expect(gate.owner).toBeNull();
  expect(siteState(w, gate).hp).toBe(PASS_HP);
  b.position = { ...gate.position };
  b.marchUntil = 100;
  updateControl(w);
  updateControl(w);
  expect(gate.owner).toBe("shuo");
  expect(siteState(w, gate).hp).toBe(PASS_HP);
});
it("攻下的敌城即使近在咫尺也不能发粮或募兵，失去原营即断粮", () => {
  const { a, b, w, e, city, west } = siege();
  b.position.x -= 18;
  a.position = { ...city.position };
  e.bases.shuo.hp = 1;
  updateControl(w);
  expect(city.owner).toBe("sheng");
  expect(city.food).toBe(0);
  expect(raiseArmy(w, "sheng", "archers", 100, city.id).ok).toBe(false);
  a.food = 1;
  expect(routePreview(w, "sheng", a.id)[0]).toEqual(west.position);
  expect(dispatchConvoy(w, "sheng", a.id).ok).toBe(true);
  expect(e.convoys[0].position).toEqual(west.position);
  b.position = { ...west.position };
  e.bases.sheng.hp = 1;
  updateControl(w);
  expect(west.owner).toBe("shuo");
  expect(routePreview(w, "sheng", a.id)).toEqual([]);
  expect(routePreview(w, "shuo", b.id)).toEqual([]);
  expect(e.convoys).toHaveLength(1);
});
it("国号、军号与新招番号进入观察和存档，非法名拒绝读入", () => {
  const { w } = siege();
  const identity = { sheng: "大唐", shuo: "西凉", command: "天策军" };
  w.identity = identity;
  expect(raiseArmy(w, "sheng", "archers", 300).ok).toBe(true);
  const loaded = deserialize(serialize(w));
  expect(observe(loaded, "sheng").identity).toEqual(identity);
  expect(loaded.armies.at(-1)?.name).toMatch(/^唐·弓弩兵/);
  w.identity.sheng = " ";
  expect(() => deserialize(serialize(w))).toThrow();
});
