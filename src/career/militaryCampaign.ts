import { z } from "zod";
import type { CareerState } from "./types";
import type { BattleRequest, BattleResult, FieldPlan } from "./militaryTypes";
import { allDistricts, districts, getMandate, levelOfOffice } from "./mandate";
import { makeRoster } from "./roster";
import units from "../../data/units.json";

export const troopKinds = [
  "lightInfantry",
  "heavyInfantry",
  "spearmen",
  "archers",
  "lightCavalry",
  "heavyCavalry",
] as const;
export const intelligenceActions = [
  "收集情报",
  "内部收买",
  "破坏设施",
] as const;
export type IntelAction = (typeof intelligenceActions)[number];
const label = z.string().trim().min(1).max(10);
const key = z.string().min(1).max(64);
const month = z.int().positive();
const soldiers = z.strictObject({
  troopType: z.enum(troopKinds),
  count: z.int().min(1).max(100000),
});
const division = soldiers.extend({
  id: key,
  name: label,
  experience: z.number().min(0).max(100),
});
const force = z.strictObject({
  id: key,
  name: label,
  commander: key,
  station: key,
  move: key.nullable(),
  attack: key.nullable(),
  divisions: z.array(division).min(1).max(8),
});
const hostile = z.strictObject({
  id: key,
  county: key,
  kind: z.enum(["山匪", "叛军"]),
  tier: z.int().min(1).max(5).optional(),
  troops: z.array(soldiers).min(1).max(2),
  known: z.boolean(),
});
const campaignSchema = z.strictObject({
  reserve: z.int().nonnegative(),
  next: z.int().positive(),
  settled: z.int().nonnegative(),
  recruited: z.int().nonnegative(),
  dismissed: z.int().nonnegative(),
  groups: z.array(force).max(12),
  enemies: z.array(hostile).max(120),
  scouts: z
    .array(
      z.strictObject({
        enemy: key,
        action: z.enum(intelligenceActions),
        chance: z.int().min(1).max(99),
        target: key,
        author: key,
      }),
    )
    .max(360),
  reports: z
    .array(
      z.strictObject({
        month,
        title: key,
        author: key,
        body: z.string().min(1).max(500),
      }),
    )
    .max(480),
});
export type ProvincialArmy = z.infer<typeof campaignSchema>;
export type CampaignGroup = z.infer<typeof force>;
export type CampaignEnemy = z.infer<typeof hostile>;
export type Regiment = z.infer<typeof soldiers> & { name: string };
export type Region = ReturnType<typeof districts>[number];
export const canCampaign = (s: CareerState) =>
  [13, 15, 17].includes(levelOfOffice(s));
export const commandSeat = (s: CareerState, province?: string) => {
  const rows = districts(s).filter((r) => !province || r.province === province);
  return (
    rows.find((r) => r.id === s.expansion!.government.activeCountyId) ?? rows[0]
  );
};
export function headCount(rows: { count: number }[]) {
  return rows.reduce((n, r) => n + r.count, 0);
}
export function troopList(rows: z.infer<typeof soldiers>[]) {
  return rows
    .map((r) => units[r.troopType].name + " " + r.count + " 人")
    .join("、");
}
export function validateCampaign(s: CareerState) {
  const c = s.expansion!.military.campaign;
  if (c === undefined) return;
  campaignSchema.parse(c);
  const unique = (xs: string[]) => new Set(xs).size === xs.length;
  const staff = s.expansion!.government.bureau?.staff ?? [];
  // An out-of-scope garrison can be inherited after an appointment change.
  // Resolve its county against the national register until the next handover.
  const valid = new Map(allDistricts(s).map((d) => [d.id, d.province]));
  if (
    [c.recruited, c.dismissed, c.settled].some((m) => m > s.month) ||
    c.reports.some((r) => r.month > s.month + 1) ||
    !unique(c.groups.map((a) => a.commander)) ||
    !unique(c.groups.map((a) => a.name)) ||
    !unique(c.groups.flatMap((a) => [a.id, ...a.divisions.map((d) => d.id)])) ||
    !unique(c.enemies.map((e) => e.id)) ||
    !unique(c.enemies.map((e) => e.county)) ||
    !unique(c.scouts.map((q) => q.enemy + "/" + q.action)) ||
    !unique(c.groups.flatMap((a) => (a.attack ? [a.attack] : []))) ||
    c.enemies.some((e) => !valid.has(e.county)) ||
    c.groups.some(
      (a) =>
        !staff.some((p) => p.id === a.commander && !p.job) ||
        !valid.has(a.station) ||
        (a.move &&
          (valid.get(a.move) !== valid.get(a.station) ||
            a.move === a.station)) ||
        !unique(a.divisions.map((d) => d.name)) ||
        (a.attack &&
          (a.move ||
            !c.enemies.some(
              (e) => e.id === a.attack && e.county === a.station,
            ))),
    )
  )
    throw Error("军务卷宗无效：省军编制、驻地、主帅或军令有误");
}
export function news(
  s: CareerState,
  title: string,
  author: string,
  body: string,
  at = s.month,
) {
  s.expansion!.military.campaign!.reports.push({
    month: at,
    title,
    author,
    body,
  });
  s.history.push({
    id: "front-" + s.history.length,
    month: s.month,
    kind: "task",
    text: title + " · " + body,
  });
}
export function adjustDistrict(
  s: CareerState,
  r: Region,
  security: number,
  livelihood: number,
) {
  const g = s.expansion!.government;
  r.data.security = Math.max(0, Math.min(100, r.data.security + security));
  r.data.livelihood = Math.max(
    0,
    Math.min(100, r.data.livelihood + livelihood),
  );
  if (r.id === g.activeCountyId) {
    s.county = { ...r.data };
    g.counties[g.activeCountyId].indicators = { ...r.data };
  } else if (r.id in g.counties) {
    g.counties[r.id as keyof typeof g.counties].indicators = { ...r.data };
  } else (g.mandate ??= getMandate(s)).districts[r.id] = { ...r.data };
}

export function campaignBattle(
  s: CareerState,
  order: NonNullable<BattleRequest["campaign"]>,
) {
  const c = s.expansion!.military.campaign;
  const group = c?.groups.find((a) => a.id === order.group);
  const enemy = c?.enemies.find((e) => e.id === order.enemy);
  const county = districts(s).find((d) => d.id === group?.station);
  if (
    !canCampaign(s) ||
    s.ap ||
    !group ||
    !enemy ||
    !county ||
    group.move ||
    group.station !== enemy.county ||
    group.attack !== enemy.id
  )
    throw Error("军令与驻地、月份或敌情不符");
  const commander = s.people.find((p) => p.id === group.commander)!;
  const templates = makeRoster(s.seed);
  const troops = group.divisions.map((d, i) => {
    const a = templates[i];
    a.id = d.id;
    a.name = d.name;
    a.initialStrength = a.formationStrength = d.count;
    a.founded = group.name + " · 主将" + commander.name;
    a.organization = 70 + Math.floor(commander.abilities.leadership * 0.3);
    a.cohorts = [
      {
        id: d.id + "-men",
        count: d.count,
        troopType: d.troopType,
        experience: d.experience,
        training: 45 + Math.floor(commander.abilities.leadership / 5),
        equipment: 65,
        engagement: 0,
      },
    ];
    return a;
  });
  const plan: FieldPlan = {
    scenario: enemy.kind === "叛军" ? "linchuan" : "dongan",
    victory: "annihilate",
    size: 128,
    days: 3,
    difficulty: "normal",
  };
  return {
    group,
    enemy,
    county,
    troops,
    commander,
    plan,
    authority: {
      id: "mandate-" + s.player.positionId,
      level: levelOfOffice(s),
      role: "command",
      authorizedArmyIds: troops.map((a) => a.id),
    },
  };
}

export function resolveCampaignBattle(s: CareerState, result: BattleResult) {
  const c = s.expansion!.military.campaign!;
  const { group, enemy, county, commander } = campaignBattle(
    s,
    result.campaign!,
  );
  group.attack = null;
  group.divisions = group.divisions.filter((d) => {
    const record = result.armies.find((a) => a.id === d.id)!;
    d.count = record.survivors;
    d.experience = record.cohorts[0].experience;
    return d.count > 0;
  });
  const loss = result.armies.reduce((n, a) => n + a.losses, 0);
  let text =
    group.name +
    "损失 " +
    loss +
    " 人，余 " +
    headCount(group.divisions) +
    " 人。";
  if (!group.divisions.length) {
    c.groups = c.groups.filter((a) => a !== group);
    text += "全军覆没，主将回署候调。";
  }
  if (result.won) {
    c.enemies = c.enemies.filter((e) => e !== enemy);
    const recovered = enemy.kind === "叛军";
    const popular = recovered ? Math.max(5, 40 - county.data.livelihood) : 3;
    adjustDistrict(s, county, 12, popular);
    text +=
      (recovered ? "县城收复" : "匪患已清") +
      "，治安 +12，民心 +" +
      popular +
      "，军功 +" +
      result.militaryMerit +
      "。";
  } else {
    adjustDistrict(s, county, -8, -5);
    for (const t of enemy.troops)
      t.count = Math.min(100000, Math.ceil(t.count * 1.25));
    text +=
      "信任 −3，治安 −8，民心 −5。敌军扩兵，现有 " +
      headCount(enemy.troops) +
      " 人。";
  }
  news(
    s,
    county.name + (result.won ? "捷报" : "败报"),
    commander.name,
    text,
    s.month + 1,
  );
}
