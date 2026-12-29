import { expect, it } from "vitest";
import {
  beginBattle,
  checkTheater,
  createRealm,
  finishCampaignBattle,
} from "../src/kingdoms/realm";
import {
  enlist,
  householdQuota,
  reserve,
  headcount,
} from "../src/kingdoms/register";
import {
  arrangeFormations,
  formationCount,
  refreshMuster,
} from "../src/systems/formations";
import { applyArmySetup } from "../src/systems/setup";
import {
  configureOpening,
  raiseArmy,
  recruitCost,
} from "../src/systems/economy";
import { createTraining } from "../src/systems/training";
import { finishBattle } from "../src/systems/campaign";
import { createWorld, strength, veterans } from "../src/core/world";
import { serialize, deserialize } from "../src/persistence/save";
import { serializeCareer, deserializeCareer } from "../src/career/persistence";
import { startPath, prepare } from "../src/career/origins";
import { getLife, marriageCandidates } from "../src/career/life";
import { street, takeDay } from "../src/career/streets";
import { canDeployMarch } from "../src/history/cartography";
import { prepareMarch } from "../src/history/campaign";
import { Duel, viewFor } from "../src/online/duel";
import { courtAccess } from "../src/career/ui/PersonalScroll";
import { POSITIONS } from "../src/career/catalog";
import type { World } from "../src/core/types";
const totals = (w: World) =>
  ["sheng", "shuo"].map((f) =>
    w.armies
      .filter((a) => a.factionId === f)
      .reduce(([n, v], a) => [n + strength(a), v + veterans(a)], [0, 0]),
  );
const start = (path: "civil" | "martial") =>
  startPath(
    {
      name: "梁安",
      gender: "male",
      background: "scholar",
      focus: "administration",
      home: 10,
    },
    path,
  );
function defense() {
  const r = createRealm("shu");
  enlist(r, "汉中", 40);
  r.threat = { from: "长安", to: "汉中" };
  return beginBattle(r, "长安", "汉中", true);
}

it.each(["linchuan", "dongan", "cangling"])(
  "开战前拆合、存读、联机对等编组，%s",
  (scenario) => {
    const w = createTraining(scenario, "capture", 128);
    const original = totals(w);
    for (const n of [1, 3, 24, 1, 24, 8, 5]) {
      for (const side of ["sheng", "shuo"] as const) {
        arrangeFormations(w, side, n);
        expect(formationCount(w, side)).toBe(n);
      }
      expect(totals(w)).toEqual(original);
      refreshMuster(w);
      expect(totals(deserialize(serialize(w)))).toEqual(original);
    }
    const duel = new Duel(w);
    for (const side of ["sheng", "shuo"] as const)
      expect(viewFor(duel.world, side).armies).toHaveLength(5);
    expect(() => arrangeFormations(w, "sheng", 3)).toThrow();
  },
);
it("长征整编保留兵源和集结区，失败时不影响已有部署", () => {
  const w = createWorld("lm-ruijin");
  prepareMarch(w, 30);
  const sources = (w: World) =>
    Object.fromEntries(
      [...new Set(w.armies.flatMap((a) => a.cohorts.map((c) => c.origin)))].map(
        (o) => [
          String(o),
          w.armies
            .flatMap((a) => a.cohorts)
            .filter((c) => c.origin === o)
            .reduce((n, c) => n + c.count, 0),
        ],
      ),
    );
  const before = sources(w);
  const parent = w.armies.find((a) => a.factionId === "sheng")!;
  parent.formationStrength = strength(parent) + 1245;
  const paper = () =>
    w.armies
      .filter((a) => a.factionId === "sheng")
      .reduce((x, a) => x + (a.formationStrength ?? a.initialStrength), 0);
  const nominal = paper();
  for (const n of [4, 10]) {
    arrangeFormations(w, "sheng", n);
    expect(sources(w)).toEqual(before);
    expect(paper()).toBe(nominal);
    expect(
      w.armies
        .filter((a) => a.factionId === "sheng")
        .every((a) => canDeployMarch(w.map, a, a.position)),
    ).toBe(true);
    expect(formationCount(deserialize(serialize(w)))).toBe(n);
  }
  const saved = serialize(w);
  expect(() => arrangeFormations(w, "sheng", 0)).toThrow();
  expect(serialize(w)).toBe(saved);
});
it("三国禁止篡改敌军兵力、预算和粮制，整编不动敌方守关军团", () => {
  const w = beginBattle(createRealm("shu"), "汉中", "长安"),
    e = w.economy!;
  const foes = () => w.armies.filter((a) => a.factionId === "shuo");
  const before = structuredClone(foes());
  expect(() => arrangeFormations(w, "shuo", 1)).toThrow();
  expect(
    applyArmySetup(w, [
      {
        armyId: before[0].id,
        count: 1,
        training: 1,
        veteranPercent: 0,
        troopType: "archers",
      },
    ]).ok,
  ).toBe(false);
  expect(() =>
    configureOpening(
      w,
      { ...e.accounts, shuo: { money: 0, income: 0 } },
      e.rations,
      "standard",
    ),
  ).toThrow();
  expect(() =>
    configureOpening(
      w,
      e.accounts,
      { ...e.rations, price: e.rations.price + 1 },
      "standard",
    ),
  ).toThrow();
  arrangeFormations(w, "sheng", 9);
  expect(foes()).toEqual(before);
  expect(formationCount(deserialize(serialize(w)))).toBe(9);
});
it("守方从已扣季征额的民口征募，钱粮不足不扣人，战损分开结算", () => {
  const w = defense(),
    t = w.theater!,
    r = t.realm;
  const town = r.rolls.towns[t.to],
    before = structuredClone(town);
  const quota = householdQuota(r, t.to);
  expect(quota).toBeGreaterThan(300);
  w.phase = "battle";
  const e = w.economy!.accounts.sheng,
    cash = e.money;
  expect(reserve(w, "sheng")).toBe(quota);
  expect(raiseArmy(w, "sheng", "archers", quota + 1).ok).toBe(false);
  e.money = 0;
  expect(raiseArmy(w, "sheng", "archers", 300).ok).toBe(false);
  expect(reserve(w, "sheng")).toBe(quota);
  e.money = cash;
  const result = raiseArmy(w, "sheng", "archers", 300);
  expect(result.ok).toBe(true);
  expect(e.money).toBe(cash - recruitCost(300));
  expect(reserve(w, "sheng")).toBe(quota - 300);
  const soldiers = w.armies.find((a) => a.id === result.id)!;
  expect(veterans(soldiers)).toBe(0);
  expect(soldiers.cohorts[0]).toMatchObject({
    count: 300,
    training: 30,
    experience: 0,
    cityLevy: true,
  });
  soldiers.cohorts[0].count -= 42;
  const restored = deserialize(serialize(w));
  expect(reserve(restored, "sheng")).toBe(quota - 300);
  finishBattle(restored, "sheng", "守住汉中");
  const after = finishCampaignBattle(restored).rolls.towns[t.to];
  expect(after.people).toBe(before.people - 300);
  expect(after.drafted).toBe(before.drafted + 300);
  expect(after.guard.slice(1)).toEqual(before.guard.slice(1));
  expect(headcount(after.guard)).toBe(headcount(before.guard) + 258);
  expect(town).toEqual(before);
  t.levied = 100;
  expect(() => checkTheater(w)).toThrow();
});
it("仅收拢模式与进攻方没有守城征民权限", () => {
  const w = defense();
  w.phase = "battle";
  w.economy!.recruitment = "routed";
  expect(raiseArmy(w, "sheng", "archers", 100).ok).toBe(false);
  expect(w.theater!.levied).toBeUndefined();
  const a = beginBattle(createRealm("shu"), "汉中", "长安");
  a.phase = "battle";
  expect(raiseArmy(a, "sheng", "archers", 100).ok).toBe(true);
  expect(a.theater!.levied).toBeUndefined();
});
it.each(["martial", "civil"] as const)(
  "在城里按时段行动，亲情、相遇和钱财跨卷宗保留 · %s",
  (path) => {
    const s = start(path),
      initial = street(s);
    const m = takeDay(
      takeDay(takeDay(s, { kind: "visit", id: "father" }), { kind: "work" }),
      { kind: "tale", choice: 1 },
    );
    expect(() => takeDay(m, { kind: "tale", choice: 0 })).toThrow();
    expect(s.history).toHaveLength(0);
    const a = deserializeCareer(
      serializeCareer(
        takeDay(m, { kind: "encounter", id: "person-6", choice: 0 }),
      ),
    );
    expect(getLife(a).family[0].affection).toBe(75);
    expect(a.treasury.household).toBe(s.treasury.household + 9);
    expect(street(a).day).toBe(initial.day + (path === "civil" ? 30 : 4));
    expect(a.voyage?.elapsed).toBe(1);
    expect(a.ap).toBe(s.ap);
    expect(marriageCandidates(a).map((v) => v.id)).toEqual(["person-6"]);
    expect(() => takeDay(a, { kind: "marry", id: "person-0" })).toThrow();
    expect(a.player.positionId).toBeNull();
    expect(a.tasks).toHaveLength(0);
  },
);
it("考月可以外出，封场和阵中不能出门做日常，朝廷局势按实职开放", () => {
  const s = start("civil");
  if (s.prologue?.path !== "civil") throw Error();
  s.prologue.calendar.day = 30;
  s.voyage!.elapsed = 1;
  expect(takeDay(s, { kind: "work" }).ap).toBe(3);
  s.prologue.marks = [90, 90, 90, 90, 90];
  expect(() => takeDay(s, { kind: "work" })).toThrow();
  const b = prepare(prepare(start("martial"), "choice", 0), "start");
  expect(() => takeDay(b, { kind: "work" })).toThrow();
  delete s.prologue;
  s.player.rankId = "rank-17";
  s.player.positionId = POSITIONS[12].id;
  expect(courtAccess(s)).toBe(false);
  s.player.positionId = POSITIONS[13].id;
  expect(courtAccess(s)).toBe(true);
});
