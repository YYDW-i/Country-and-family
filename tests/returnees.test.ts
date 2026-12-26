import { expect, it } from "vitest";
import { step } from "../src/core/engine";
import { createWorld, strength } from "../src/core/world";
import { checkOutcome } from "../src/systems/campaign";
import { inflictLosses, resolveCombat } from "../src/systems/combat";
import { placeSite, template } from "../src/systems/customMaps";
import { updateRally } from "../src/systems/rally";
import {
  createTraining,
  inheritTrainingOpening,
} from "../src/systems/training";
import {
  buildFort,
  configureOpening,
  dispatchConvoy,
  headquarters,
  maxRecruitCount,
  raiseArmy,
  recruit,
  recruitCost,
  regroup,
  reorganize,
  returneeCount,
  updateEconomy,
} from "../src/systems/economy";
import { deserialize, serialize } from "../src/persistence/save";
import { fundsDraft, readFunds, readRations } from "../src/ui/TrainingFunds";
import { Duel, viewFor } from "../src/online/duel";

function drill() {
  const w = createTraining("linchuan", "annihilate", 128);
  const funds = fundsDraft(w);
  funds.sheng.income = "20";
  funds.shuo.income = "0";
  funds.recruitment = "routed";
  configureOpening(
    w,
    readFunds(funds)!,
    readRations(funds)!,
    funds.recruitment,
  );
  w.map.cells.fill("plain");
  w.phase = "battle";
  return w;
}

it("收入与开局军费分别保存，重选地图、部署存读与结算均保留我方20敌方0", () => {
  const previous = drill();
  previous.economy!.accounts.sheng = { money: 7, income: 60 };
  const next = createTraining("dongan", "capture");
  inheritTrainingOpening(previous, next);
  expect(fundsDraft(next).sheng).toEqual({ money: "1000", income: "20" });
  expect(fundsDraft(next).recruitment).toBe("routed");
  next.phase = "deployment";
  const loaded = deserialize(serialize(next));
  loaded.phase = "battle";
  for (let i = 0; i < 60; i++) step(loaded);
  expect(loaded.economy!.accounts.sheng).toEqual({ money: 1020, income: 20 });
  expect(loaded.economy!.accounts.shuo).toEqual({ money: 1000, income: 0 });
  expect(loaded.training!.opening!.sheng.money).toBe(1000);
});

it("旧档没有开局副本时，重选地图仍沿用自定收入", () => {
  const previous = drill();
  delete previous.training!.opening;
  const next = createTraining("cangling", "defend");
  inheritTrainingOpening(deserialize(serialize(previous)), next);
  expect(next.economy!.accounts.sheng.income).toBe(20);
  expect(next.economy!.accounts.shuo.income).toBe(0);
});

it.each(["morale", "organization"] as const)(
  "%s 崩溃按实际战斗幸存者的一半向下取整，原部队离场且不再被友军集结",
  (attribute) => {
    const w = drill(),
      a = w.armies[0],
      enemy = w.armies[6];
    inflictLosses(a, 113);
    a[attribute] = 1;
    w.armies[1].position = { x: a.position.x - 4, y: a.position.y };
    enemy.position = { x: a.position.x + 2.1, y: a.position.y };
    a.lossCarry = 0.99;
    resolveCombat(w);
    const survivors = strength(a);
    expect(survivors).toBeLessThan(4087);
    updateRally(w);
    expect(strength(a)).toBe(0);
    expect(returneeCount(a)).toBe(Math.floor(survivors / 2));
    updateRally(w);
    const n = deserialize(serialize(w));
    updateRally(n);
    expect(returneeCount(n.armies[0])).toBe(Math.floor(survivors / 2));
    expect(strength(n.armies[0])).toBe(0);
  },
);

it("阵亡、断粮、单纯兵力过低及大营失守后的离散均无归营兵", () => {
  const w = drill();
  const [dead, hungry, depleted, abandoned] = w.armies;
  inflictLosses(dead, strength(dead));
  hungry.status = depleted.status = "routed";
  hungry.food = hungry.organization = 0;
  inflictLosses(depleted, strength(depleted) - 10);
  updateRally(w);
  expect(strength(hungry)).toBeGreaterThan(0);
  expect(strength(depleted)).toBe(10);
  headquarters(w, "sheng")!.owner = "shuo";
  abandoned.status = "routed";
  abandoned.morale = 0;
  updateRally(w);
  expect(strength(abandoned)).toBe(0);
  expect(w.armies.every((a) => returneeCount(a) === 0)).toBe(true);
});

it("原兵种、经验和损失基准不变，可分批付五倍费用收拢，不能超支、重复、跨方或在分营招募", () => {
  const w = drill(),
    a = w.armies[0],
    e = w.economy!;
  w.map = template();
  w.map.customName = "分营";
  placeSite(w.map, "campA", { x: 36, y: 32 });
  const hq = headquarters(w, "sheng")!;
  inflictLosses(a, 3999);
  a.status = "routed";
  a.morale = 0;
  updateRally(w);
  expect(returneeCount(a)).toBe(100);
  expect(recruitCost(11, "routed")).toBe(5 * recruitCost(11));
  expect(maxRecruitCount(19, 100, "routed")).toBe(10);
  hq.owner = "shuo";
  expect(regroup(w, "sheng", a.id, 11).ok).toBe(false);
  expect(raiseArmy(w, "sheng", "spearmen", 11, "site-1").ok).toBe(false);
  hq.owner = "sheng";
  e.accounts.sheng.money = 19;
  expect(regroup(w, "sheng", a.id, 11).ok).toBe(false);
  e.accounts.sheng.money = 1000;
  expect(regroup(w, "shuo", a.id, 11).ok).toBe(false);
  for (const n of [0, -1, 0.5, 101, NaN])
    expect(regroup(w, "sheng", a.id, n).ok).toBe(false);
  expect(e.accounts.sheng.money).toBe(1000);
  const initial = a.initialStrength;
  const result = regroup(w, "sheng", a.id, 11);
  expect(result.ok).toBe(true);
  const returned = w.armies.find((b) => b.id === result.id)!;
  expect(strength(returned)).toBe(11);
  expect(returned.cohorts[0].troopType).toBe(a.cohorts[0].troopType);
  expect(returned.cohorts[0].experience).toBe(a.cohorts[0].experience);
  expect(e.accounts.sheng.money).toBe(980);
  expect(returneeCount(a)).toBe(89);
  expect(regroup(w, "sheng", a.id, 89).ok).toBe(true);
  expect(strength(a)).toBe(89);
  expect(a.initialStrength + returned.initialStrength).toBe(initial);
  expect(regroup(w, "sheng", a.id, 1).ok).toBe(false);
  expect(returneeCount(a)).toBe(0);
  expect(deserialize(serialize(w)).armies.map(strength)).toEqual(
    w.armies.map(strength),
  );
});

it("收拢模式只可花钱购粮和收拢，普通招募模式照旧", () => {
  const w = drill();
  const a = w.armies[0];
  a.food = 1;
  expect(buildFort(w, "sheng", a.position).ok).toBe(false);
  expect(reorganize(w, "sheng", a.id).ok).toBe(false);
  expect(raiseArmy(w, "sheng", "spearmen", 1).ok).toBe(false);
  expect(dispatchConvoy(w, "sheng", a.id).ok).toBe(true);
  const march = createWorld("lm-ruijin");
  configureOpening(march, w.economy!.accounts, w.economy!.rations, "routed");
  expect(recruit(march, "sheng", march.armies[0].id, 1).ok).toBe(false);
  const normal = createTraining("linchuan", "annihilate", 128);
  normal.phase = "battle";
  delete normal.economy!.recruitment;
  const ordinary = deserialize(serialize(normal));
  expect(raiseArmy(ordinary, "sheng", "spearmen", 1).ok).toBe(true);
  expect(buildFort(ordinary, "sheng", ordinary.armies[0].position).ok).toBe(
    true,
  );
});

it("最后一军有可付费归队的溃兵时不提前结束，无兵源或军费则正常决胜", () => {
  const w = drill(),
    a = w.armies[0],
    b = w.armies[6];
  w.armies = [a, b];
  a.status = "routed";
  a.organization = 1;
  updateRally(w);
  checkOutcome(w);
  expect(w.result).toBeNull();
  w.economy!.accounts.sheng = { money: 4, income: 0 };
  checkOutcome(w);
  expect(w.result?.winner).toBe("shuo");
});

it("AI 只能收拢自己的溃兵，不会在守营或常规补员时生成新兵", () => {
  const w = drill(),
    a = w.armies[6];
  const money = w.economy!.accounts.shuo.money;
  inflictLosses(a, strength(a) - 201);
  a.organization = 0;
  a.status = "routed";
  updateRally(w);
  headquarters(w, "shuo")!.besieged = true;
  for (w.tick = 60; w.tick <= 960; w.tick += 60) updateEconomy(w);
  expect(w.armies).toHaveLength(12);
  expect(strength(a)).toBe(100);
  expect(w.economy!.accounts.shuo.money).toBe(money - 150);
  expect(w.economy!.forts).toHaveLength(0);
});

it("客方能看到并收拢己方溃兵，敌方兵源不通过联机视图泄漏", () => {
  const w = drill(),
    b = w.armies[6];
  w.phase = "camp";
  const d = new Duel(w);
  d.prepare(1);
  d.pump(60001);
  b.morale = 0;
  b.status = "routed";
  updateRally(w);
  const east = viewFor(w, "shuo");
  expect(east.economy!.recruitment).toBe("routed");
  expect(returneeCount(east.armies[0])).toBe(2100);
  expect(JSON.stringify(viewFor(w, "sheng"))).not.toContain('"returnees"');
  const op = { op: "regroup", id: b.id, count: 10 };
  expect(d.submit("sheng", op).ok).toBe(false);
  expect(d.submit("shuo", op).ok).toBe(true);
  expect(returneeCount(b)).toBe(2090);
  expect(w.economy!.accounts.shuo.money).toBe(985);
});

it("拒读未知模式和伪造归队兵源", () => {
  const w = drill();
  const bad = {
    ...w,
    economy: { ...w.economy!, recruitment: "other" as "routed" },
  };
  expect(() => deserialize(serialize(bad))).toThrow();
  w.armies[0].cohorts[0].returnees = 1;
  expect(() => deserialize(serialize(w))).toThrow();
});
