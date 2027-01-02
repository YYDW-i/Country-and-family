import { officeFunds } from "../src/career/mandate";
import { describe, expect, it } from "vitest";
import { createFullCareer } from "../src/career/fullCareer";
import { hirePerson, assignDuty } from "../src/career/life";
import type { Duty } from "../src/career/lifeTypes";
import {
  applyMilitaryOffice,
  getMilitary,
  trainMilitaryArmy,
  recoverMilitaryArmy,
  procureMilitaryFood,
  beginCareerBattle,
  startCareerBattle,
  issueCareerBattleOrder,
  stepCareerBattle,
  settleCareerBattle,
} from "../src/career/military";

function hired(personId: string, duty: Duty | null) {
  let s = createFullCareer({
    name: "尉迟守",
    gender: "female",
    background: "soldier",
    focus: "leadership",
    seed: 21,
  });
  s.player.rankId = "rank-2";
  s.player.positionId = "warehouse-assistant";
  s.player.tenure = 6;
  s.player.abilities.leadership = 70;
  s.player.trust = 75;
  s.player.completedTasks = 10;
  s = applyMilitaryOffice(s, "command");
  const p = s.people.find((p) => p.id === personId)!;
  p.positionId = null;
  p.availableMonth = s.month;
  p.met = true;
  p.location = "临川县";
  p.trust = 85;
  p.affection = 80;
  s.treasury.household = 500;
  s.treasury.county = 1000;
  s = hirePerson(s, personId, "general", 12);
  s = assignDuty(s, personId, duty);
  s.ap = 3;
  return s;
}
describe("名将只在合法实际军务职责下生效", () => {
  it("范仲淹战备考绩仅在边镇合法职责下提高真实胜利评定", () => {
    let s = hired("fan-zhongyan", "readiness");
    s.expansion!.government.locationId = "frontier";
    s = beginCareerBattle(s);
    const p = getMilitary(s).pending!;
    s = issueCareerBattleOrder(
      startCareerBattle(s),
      [p.request.armyIds[0]],
      "defend",
    );
    s = stepCareerBattle(s, p.request.maxTicks);
    const local = structuredClone(s);
    local.expansion!.government.locationId = "linchuan";
    const base = getMilitary(settleCareerBattle(local, p.request.id))
      .reports[0];
    const frontier = getMilitary(settleCareerBattle(s, p.request.id))
      .reports[0];
    expect(frontier.won).toBe(true);
    expect(frontier.militaryMerit - base.militaryMerit).toBe(
      Math.round(base.militaryMerit * 0.05),
    );
    expect(frontier.meritFacts.join(" ")).toContain("边镇考绩");
  });
  it("戚继光新兵训练、霍去病骑兵训练有范围，不凭相识或过期聘任免费生效", () => {
    const s = hired("qi-jiguang", "training"),
      id = getMilitary(s).armies[0].id;
    const active = trainMilitaryArmy(s, id);
    expect(getMilitary(active).armies[0].cohorts[0].training).toBeCloseTo(49.6);
    const noDuty = assignDuty(s, "qi-jiguang", null);
    expect(
      getMilitary(trainMilitaryArmy(noDuty, id)).armies[0].cohorts[0].training,
    ).toBe(49);
    const expired = structuredClone(s);
    expired.expansion!.life.hires[0].until = expired.month;
    expect(
      getMilitary(trainMilitaryArmy(expired, id)).armies[0].cohorts[0].training,
    ).toBe(49);
    const cavalry = hired("huo-qubing", "cavalry");
    getMilitary(cavalry).armies[0].cohorts[0].troopType = "lightCavalry";
    expect(
      getMilitary(trainMilitaryArmy(cavalry, id)).armies[0].cohorts[0].training,
    ).toBeCloseTo(49.4);
    const infantry = hired("huo-qubing", "cavalry");
    expect(
      getMilitary(trainMilitaryArmy(infantry, id)).armies[0].cohorts[0]
        .training,
    ).toBe(49);
    expect(active.ap).toBe(s.ap - 1);
    expect(officeFunds(active)).toBeLessThan(officeFunds(s));
  });
  it("萧何军需效率、李靖整备折减降低实际成本，库存和AP仍守恒", () => {
    const s = hired("xiao-he", "supply"),
      n = procureMilitaryFood(s, 1000);
    expect(officeFunds(n)).toBe(officeFunds(s) - 182);
    expect(getMilitary(n).stores.food).toBe(getMilitary(s).stores.food + 1000);
    expect(n.ap).toBe(s.ap - 1);
    const li = hired("li-jing", "readiness"),
      trained = trainMilitaryArmy(li, getMilitary(li).armies[0].id);
    expect(officeFunds(trained)).toBe(officeFunds(li) - 28);
  });
  it("韩信按军团ID一次提高初始组织，重复出征不会反复领取", () => {
    let s = hired("han-xin", "command");
    const id = getMilitary(s).armies[0].id;
    s = beginCareerBattle(s);
    const p = getMilitary(s).pending!;
    expect(p.world.armies[0].organization).toBe(97);
    s = issueCareerBattleOrder(startCareerBattle(s), [id], "defend");
    s = stepCareerBattle(s, p.request.maxTicks);
    s = settleCareerBattle(s, p.request.id);
    const organization = getMilitary(s).armies[0].organization;
    s.month++;
    s.ap = 3;
    s = beginCareerBattle(s);
    expect(getMilitary(s).pending!.world.armies[0].organization).toBe(
      organization,
    );
    expect(
      getMilitary(s).monthlyActions.filter(
        (x) => x === `organization-${id}-han-xin`,
      ),
    ).toHaveLength(1);
  });
  it("卫青与诸葛亮军务整备作用于战前组织，岳飞/郭子仪恢复须付费且不恢复阵亡者", () => {
    for (const person of ["wei-qing", "zhuge-liang"]) {
      const s = hired(person, "readiness");
      expect(
        getMilitary(beginCareerBattle(s)).pending!.world.armies[0].organization,
      ).toBeCloseTo(99.36);
    }
    const yue = hired("yue-fei", "recovery"),
      a = getMilitary(yue).armies[0];
    a.organization = 40;
    a.morale = 40;
    a.cohorts[0].count = 400;
    const next = recoverMilitaryArmy(yue, a.id);
    expect(getMilitary(next).armies[0].organization).toBeCloseTo(56.5);
    expect(getMilitary(next).armies[0].cohorts).toEqual(a.cohorts);
    expect(next.ap).toBe(yue.ap - 1);
    expect(officeFunds(next)).toBeLessThan(officeFunds(yue));
    expect(recoverMilitaryArmy(next, a.id)).toBe(next);
    const guo = hired("guo-ziyi", "morale");
    getMilitary(guo).armies[0].morale = 40;
    expect(
      getMilitary(recoverMilitaryArmy(guo, a.id)).armies[0].morale,
    ).toBeCloseTo(53.2);
  });
});
