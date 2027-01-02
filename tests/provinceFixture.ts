import {
  createFullCareer,
  advanceFullMonth,
  finishDay,
} from "../src/career/fullCareer";
import { onGovernmentAppointment } from "../src/career/government";
import { POSITIONS } from "../src/career/catalog";
import { startDuty, endDuty } from "../src/career/workday";
import { issueCampaign, provincialArmy } from "../src/career/campaign";
import {
  checkpointCareerBattle,
  startCareerBattle,
  stepCareerBattle,
  issueCareerBattleOrder,
} from "../src/career/military";
import type { CareerState } from "../src/career/types";
export function office319(level = 13) {
  const s = createFullCareer({
    name: "沈亦舟",
    gender: "male",
    background: "scholar",
    focus: "administration",
    seed: 127,
  });
  s.player.positionId = POSITIONS[level].id;
  s.player.rankId = POSITIONS[level].rankId;
  const n = startDuty(onGovernmentAppointment(s));
  const g = n.expansion!.government;
  g.bureau!.staff = n.people
    .slice(0, 4)
    .map((p) => ({ id: p.id, job: "", martial: false }));
  g.counties[g.activeCountyId].treasury = n.treasury.county = 5000;
  return n;
}
export function addForce(s: CareerState, k = 0, num = 2000) {
  return issueCampaign(s, {
    kind: "组建军团",
    commander: s.people[k].id,
    name: ["振武军", "定远军", "虎威军"][k],
    divisions: [{ name: "前军", troopType: "heavyCavalry", count: num }],
  });
}
export function field319(stage: "orders" | "live" | "report" = "report") {
  const s = addForce(
    issueCampaign(office319(), { kind: "征召士兵", count: 5000 }),
  );
  const a = provincialArmy(s),
    group = a.groups[0].id,
    target = a.enemies[0];
  const m = issueCampaign(s, { kind: "行动", group, to: target.county });
  const at = startDuty(advanceFullMonth(endDuty(m), m.month));
  const e = provincialArmy(at).enemies.find((x) => x.id === target.id)!;
  e.troops = [{ troopType: "lightInfantry", count: 25 }];
  const order = issueCampaign(at, { kind: "进攻", group, enemy: e.id });
  const n = endDuty(order);
  n.ap = 0;
  if (stage === "orders") return n;
  let live = startCareerBattle(finishDay(n));
  const p = live.expansion!.military.pending!;
  live = issueCareerBattleOrder(
    live,
    p.request.armyIds,
    "attack",
    p.world.armies.at(-1)!.position,
  );
  if (stage === "live") return checkpointCareerBattle(live);
  return checkpointCareerBattle(stepCareerBattle(live, p.request.maxTicks));
}
export function double319() {
  const n = field319(),
    c = provincialArmy(n),
    a = c.groups[0],
    other = n.expansion!.government.activeCountyId;
  c.reserve -= 1000;
  c.groups.push({
    ...a,
    id: "province-500",
    commander: n.people[1].id,
    name: "援军",
    station: other,
    attack: "enemy-499",
    divisions: [{ ...a.divisions[0], id: "province-500-0", count: 1000 }],
  });
  c.enemies.push({ ...c.enemies[0], county: other, id: "enemy-499" });
  c.next = 501;
  return n;
}
