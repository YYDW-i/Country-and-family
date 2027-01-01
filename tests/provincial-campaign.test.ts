import { expect, it } from "vitest";
import {
  createFullCareer,
  advanceFullMonth,
  finishDay,
} from "../src/career/fullCareer";
import { onGovernmentAppointment } from "../src/career/government";
import { economy } from "../src/career/departments";
import { POSITIONS } from "../src/career/catalog";
import { districts, officeFunds } from "../src/career/mandate";
import { serializeCareer, deserializeCareer } from "../src/career/persistence";
import { endDuty, startDuty } from "../src/career/workday";
import type { CareerState } from "../src/career/types";
import {
  issueCampaign,
  commanderBusy,
  triggerCampaign,
  provincialArmy,
  settleCampaign,
  campaignReports,
  spyQuote,
} from "../src/career/campaign";
import {
  startCareerBattle,
  settleCareerBattle,
  checkpointCareerBattle,
  stepCareerBattle,
  withdrawFromField,
  releaseCommand,
  issueCareerBattleOrder,
} from "../src/career/military";
import { dispatchConvoy, raiseArmy, buildFort } from "../src/systems/economy";

const saved = (s: CareerState) => deserializeCareer(serializeCareer(s));
function governor(level = 13) {
  const s = createFullCareer({
    name: "宋云",
    gender: "male",
    background: "soldier",
    focus: "leadership",
    seed: 127,
  });
  s.player.positionId = POSITIONS[level].id;
  s.player.rankId = POSITIONS[level].rankId;
  const n = startDuty(onGovernmentAppointment(s));
  const g = n.expansion!.government;
  g.bureau!.staff = n.people
    .slice(0, 3)
    .map((p) => ({ id: p.id, job: "", martial: true }));
  g.counties[g.activeCountyId].treasury = n.treasury.county = 5000;
  return n;
}
const recruit = (s: CareerState, count = 700) =>
  issueCampaign(s, { kind: "征召士兵", count });
const raise = (s: CareerState, province?: string) =>
  issueCampaign(s, {
    kind: "组建军团",
    commander: s.people[0].id,
    name: "神策军",
    province,
    divisions: [
      { name: "前锋", count: 400, troopType: "heavyCavalry" },
      { name: "左翼", count: 300, troopType: "archers" },
    ],
  });
function depart(s: CareerState) {
  const c = provincialArmy(s);
  return issueCampaign(s, {
    kind: "行动",
    group: c.groups[0].id,
    to: c.enemies[0].county,
  });
}
function inPosition() {
  const s = saved(depart(raise(recruit(governor()))));
  return startDuty(saved(advanceFullMonth(endDuty(s), s.month)));
}
function attack(s: CareerState) {
  const c = provincialArmy(s);
  return issueCampaign(s, {
    kind: "进攻",
    group: c.groups[0].id,
    enemy: c.enemies[0].id,
  });
}
function evening(s: CareerState) {
  const end = endDuty(s);
  end.ap = 0;
  return triggerCampaign(end);
}
it("征召与解甲分别每月一次，兵民互转，改名和回城还将", () => {
  const initial = governor();
  expect(initial.expansion!.military.campaign).toBeUndefined();
  const s = saved(recruit(initial, 750));
  expect(economy(s).population).toBe(economy(initial).population - 750);
  expect(officeFunds(s)).toBe(officeFunds(initial) - 150);
  expect(() => recruit(s)).toThrow(/本月/);
  const d = saved(issueCampaign(s, { kind: "解甲归田", count: 50 }));
  expect(economy(d).population).toBe(economy(s).population + 50);
  expect(() => issueCampaign(d, { kind: "解甲归田", count: 50 })).toThrow(
    /本月/,
  );
  let a = saved(raise(d));
  const group = provincialArmy(a).groups[0].id;
  expect(commanderBusy(a, a.people[0].id)).toBe(true);
  expect(() => raise(a)).toThrow(/候调/);
  expect(() => attack(a)).toThrow(/移师/);
  a = saved(issueCampaign(a, { kind: "更名", group, name: "镇北军" }));
  expect(provincialArmy(a).groups[0].name).toBe("镇北军");
  a = saved(issueCampaign(a, { kind: "回城", group }));
  expect(commanderBusy(a, a.people[0].id)).toBe(false);
  expect(provincialArmy(a).reserve).toBe(700);
  a.player.rankId = "rank-16";
  expect(saved(releaseCommand(a)).player.rankId).toBe("rank-16");
});
it("总督可选两省，行军限本省，伪造跨省命令不可保存", () => {
  let a = recruit(governor(15));
  const rows = districts(a);
  expect(rows).toHaveLength(8);
  a = saved(raise(a, "福建"));
  const group = provincialArmy(a).groups[0];
  expect(rows.find((r) => r.id === group.station)?.province).toBe("福建");
  const to = rows.find((r) => r.province === "江西")!.id;
  expect(() => issueCampaign(a, { kind: "行动", group: group.id, to })).toThrow(
    /同省/,
  );
  group.move = to;
  expect(() => saved(a)).toThrow();
});
it("侦察付银保存，兵部主官提高几率，结果仅在次月出现", () => {
  let s = governor();
  const basic = spyQuote(s, "收集情报");
  s.expansion!.government.bureau!.staff[1].job = "兵房主事";
  s.people[1].abilities.leadership = 90;
  expect(spyQuote(s, "收集情报").chance).toBeGreaterThan(basic.chance);
  const enemy = provincialArmy(s).enemies[0].id,
    before = officeFunds(s);
  for (const action of ["收集情报", "内部收买", "破坏设施"] as const) {
    s = issueCampaign(s, { kind: "侦察前线", enemy, action });
  }
  expect(officeFunds(s)).toBe(before - 170);
  expect(campaignReports(saved(s))).toEqual([]);
  s = saved(advanceFullMonth(endDuty(s), s.month));
  const reports = campaignReports(startDuty(s));
  expect(reports.map((r) => r.title)).toEqual(
    expect.arrayContaining([
      expect.stringContaining("收集情报"),
      expect.stringContaining("内部收买"),
      expect.stringContaining("破坏设施"),
    ]),
  );
  settleCampaign(s);
  expect(campaignReports(s)).toEqual(reports);
});
it("月末锁敌、实兵战场、保存与撤退，敌壮大且本月不能重复开战", () => {
  const a = attack(inPosition());
  expect(triggerCampaign(a)).toBe(a);
  const s = saved(evening(a));
  const p = s.expansion!.military.pending!;
  const c = provincialArmy(s),
    e = c.enemies[0];
  expect(p.request.initialArmies.map((a) => a.initialStrength)).toEqual([
    400, 300,
  ]);
  expect(
    p.world.armies
      .filter((a) => a.factionId === "shuo")
      .map((a) => a.initialStrength),
  ).toEqual(e.troops.map((t) => t.count));
  const live = saved(
    checkpointCareerBattle(stepCareerBattle(startCareerBattle(s), 3)),
  );
  const w = live.expansion!.military.pending!.world;
  expect(dispatchConvoy(w, "sheng", w.armies[0].id).ok).toBe(false);
  expect(raiseArmy(w, "sheng", "archers", 10).ok).toBe(false);
  expect(buildFort(w, "sheng", { x: 1, y: 1 }).ok).toBe(false);
  const end = saved(withdrawFromField(live));
  expect(end.player.trust).toBeLessThan(s.player.trust);
  expect(provincialArmy(end).enemies[0].troops[0].count).toBeGreaterThan(
    e.troops[0].count,
  );
  expect(triggerCampaign(end)).toBe(end);
  expect(finishDay(end).month).toBe(s.month + 1);
  expect(settleCareerBattle(end, p.request.id)).toBe(end);
  p.world.economy!.accounts.sheng.money++;
  expect(() => saved(s)).toThrow();
});
it("民心低落会失城，真实演算获胜收复县城、军功突破一百、账目守恒", () => {
  const base = governor();
  const a = depart(raise(recruit(base)));
  const site = provincialArmy(a).enemies[0].county;
  const row = districts(a).find((r) => r.id === site)!;
  row.data.livelihood = 5;
  if (site.startsWith("district-"))
    a.expansion!.government.mandate!.districts[site] = row.data;
  const next = startDuty(advanceFullMonth(endDuty(a), a.month));
  const c = provincialArmy(next);
  const target = c.enemies.find((e) => e.county === site)!;
  expect(target.kind).toBe("叛军");
  target.troops = [{ troopType: "lightInfantry", count: 10 }];
  next.player.militaryMerit = 100;
  const order = issueCampaign(next, {
    kind: "进攻",
    group: c.groups[0].id,
    enemy: target.id,
  });
  let live = startCareerBattle(saved(evening(order)));
  const p = live.expansion!.military.pending!;
  live = issueCareerBattleOrder(
    live,
    p.request.armyIds,
    "attack",
    p.world.armies.at(-1)!.position,
  );
  const ended = saved(
    checkpointCareerBattle(stepCareerBattle(live, p.request.maxTicks)),
  );
  expect(ended.expansion!.military.pending!.world.result?.winner).toBe("sheng");
  const result = saved(settleCareerBattle(ended, p.request.id));
  expect(result.player.militaryMerit).toBeGreaterThan(100);
  expect(provincialArmy(result).enemies.some((e) => e.id === target.id)).toBe(
    false,
  );
  expect(
    districts(result).find((r) => r.id === site)!.data.security,
  ).toBeGreaterThan(districts(next).find((r) => r.id === site)!.data.security);
  expect(result.expansion!.military.stores).toEqual(
    next.expansion!.military.stores,
  );
});
