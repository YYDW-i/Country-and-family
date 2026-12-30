import { debit, officeFunds, getMandate } from "./mandate";
import { followPatron } from "./parties";
import { z } from "zod";
import { POSITIONS } from "./catalog";
import type { CareerState, Ability } from "./types";
import { checkDuty, inSession } from "./workday";
import { raiseCorps } from "./roster";

const index = z.int().min(0).max(100);
const district = z.strictObject({
  farm: index,
  market: index,
  mine: index,
  crafts: z.int().min(0).max(12),
  works: z.array(z.enum(["水渠", "商栈", "矿场"])).max(3),
});
export const bureauSchema = z.strictObject({
  audience: z
    .strictObject({
      month: z.int().positive(),
      ids: z.array(z.string().max(256)).max(2),
    })
    .optional(),
  districts: z.partialRecord(
    z.enum(["linchuan", "linjiang", "yongan"]),
    district,
  ),
  staff: z
    .array(
      z.strictObject({ id: z.string(), job: z.string(), martial: z.boolean() }),
    )
    .max(12),
  ledger: z
    .array(
      z.strictObject({
        month: z.int().positive(),
        office: z.string(),
        action: z.string(),
        cost: z.int().min(0).max(100000000),
        grant: z.int().min(0).max(200),
        account: z.enum(["county", "military", "national"]),
      }),
    )
    .max(100),
});
export type Bureau = z.infer<typeof bureauSchema>;
export function bureau(s: CareerState): Bureau {
  return (
    s.expansion?.government?.bureau ?? { districts: {}, staff: [], ledger: [] }
  );
}
export function districtOf(s: CareerState): z.infer<typeof district> {
  return (
    bureau(s).districts[s.expansion!.government.activeCountyId] ?? {
      farm: 40,
      market: 30,
      mine: 20,
      crafts: 0,
      works: [],
    }
  );
}
export const civilLevel = (s: CareerState) =>
  POSITIONS.findIndex((p) => p.id === s.player.positionId);
export function officeHost(s: CareerState) {
  const level = civilLevel(s);
  if (level === 5) return "县丞";
  if (level === 4) return "主簿";
  if (level < 4) return "典史";
  if (level === 9 || level === 11) return "通判";
  if (level === 13 || level === 15) return "参议";
  return level >= 12 ? "主事" : "录事";
}
export const command = (s: CareerState) =>
  s.expansion?.military.office?.role === "command";
export const jobs: {
  name: string;
  level: number;
  ability: Ability;
  effect: string;
  military?: boolean;
}[] = [
  { name: "书吏", level: 1, ability: "administration", effect: "月税额" },
  { name: "巡检", level: 3, ability: "insight", effect: "每月治安" },
  { name: "教谕", level: 4, ability: "learning", effect: "每月教育" },
  { name: "县丞", level: 5, ability: "social", effect: "每月民生" },
  { name: "通判", level: 9, ability: "administration", effect: "月税额" },
  { name: "参议", level: 12, ability: "insight", effect: "每月河工" },
  {
    name: "监军",
    level: 2,
    ability: "leadership",
    effect: "每次训练熟练度",
    military: true,
  },
  {
    name: "粮官",
    level: 4,
    ability: "administration",
    effect: "每月军粮",
    military: true,
  },
];
export function allowedJobs(s: CareerState, martial: boolean) {
  const level = martial
    ? (s.expansion?.military.office?.level ?? -1)
    : civilLevel(s);
  return jobs.filter((j) => !!j.military === martial && j.level <= level);
}
export function boostFrom(s: CareerState, job: string) {
  const entry = bureau(s).staff.find((a) => a.job === job);
  if (!entry) return 0;
  const def = allowedJobs(s, entry.martial).find((x) => x.name === job);
  const p = s.people.find((x) => x.id === entry.id);
  return def && p ? Math.floor(p.abilities[def.ability] / 20) : 0;
}
export function economy(s: CareerState) {
  const d = districtOf(s);
  const population =
    12000 + 80 * s.county.livelihood + 30 * d.farm + 20 * d.market;
  const income =
    120 +
    (d.farm - 40) +
    (d.market - 30) +
    (d.mine - 20) +
    boostFrom(s, "书吏") +
    boostFrom(s, "通判") +
    d.works.length * 8;
  return { population, income };
}
export function applyStaff(s: CareerState) {
  const c = s.county;
  for (const [key, job] of [
    ["security", "巡检"],
    ["education", "教谕"],
    ["livelihood", "县丞"],
    ["waterworks", "参议"],
  ] as const)
    c[key] = Math.min(100, c[key] + boostFrom(s, job));
  if (s.expansion?.military?.stores)
    s.expansion.military.stores.food += boostFrom(s, "粮官") * 10;
  const b = s.expansion!.government.bureau;
  if (b) b.ledger = [];
}
export const buildingNames = ["水渠", "商栈", "矿场"] as const;
export const orders = {
  汇报政绩: [0, 0],
  请拨赈银: [0, 2],
  请调官吏: [10, 1],
  请调武官: [10, 0],
  拨款赈灾: [30, 4],
  垦荒: [25, 4],
  开市: [25, 4],
  采矿: [25, 4],
  兴学教化: [20, 5],
  乡饮敬老: [12, 3],
  刊印农书: [20, 4],
  招募工匠: [15, 2],
  裁减工匠: [0, 2],
  水渠: [60, 4],
  商栈: [60, 4],
  矿场: [60, 4],
  征兵: [60, 0],
  裁军: [0, 0],
  组建军团: [100, 0],
} as const;
export type Order = keyof typeof orders;
export type Directive =
  | { kind: Order; army?: string; count?: number }
  | { kind: "任命" | "免职" | "清退"; id: string; post?: string };
export function departmentSpent(s: CareerState) {
  return bureau(s)
    .ledger.filter(
      (r) =>
        r.month === s.month &&
        r.office === s.player.positionId &&
        r.account !== "military",
    )
    .reduce((sum, r) => sum + r.cost, 0);
}
export function craftsCost(count: number) {
  return Math.ceil((count * orders.招募工匠[0]) / 2);
}
export function officeBudget(s: CareerState) {
  const { government: g, life: l } = s.expansion!,
    office = s.player.positionId;
  const budget =
    s.budget.relief + s.budget.works + s.budget.security + s.budget.school;
  const posted =
    departmentSpent(s) +
    getMandate(s)
      .receipts.filter((r) => r.month === s.month)
      .reduce((n, r) => n + r.amount, 0) +
    g.records
      .filter((r) => r.month === s.month && r.officeId === office)
      .reduce((n, r) => n + r.cost, 0) +
    l.publicLedger
      .filter((r) => r.month === s.month && r.officeId === office)
      .reduce((n, r) => n + r.amount, 0);
  const funds = officeFunds(s) - budget;
  return {
    posted,
    budget,
    available: Math.max(0, funds),
  };
}
export function maxCrafts(s: CareerState) {
  const slots = 12 - districtOf(s).crafts;
  return Math.min(
    slots,
    Math.floor((officeBudget(s).available * 2) / orders.招募工匠[0]),
  );
}
export function issueDirective(state: CareerState, a: Directive) {
  checkDuty(state);
  if (!inSession(state)) throw Error("请先升堂");
  const s = structuredClone(state),
    { government: g, military: m, life: l } = s.expansion!;
  const b = (g.bureau ??= bureau(s)),
    d = (b.districts[g.activeCountyId] ??= districtOf(s));
  const level = civilLevel(s);
  const log = (text: string) =>
    s.history.push({
      id: "bureau-" + s.history.length,
      month: s.month,
      kind: "task",
      text,
    });
  if ("id" in a) {
    const kind = a.kind;
    const entry = b.staff.find((r) => r.id === a.id);
    const npc = s.people.find((p) => p.id === a.id);
    if (!entry || !npc) throw Error("人选不在册");
    if ((entry.martial && !m.office) || (!entry.martial && level < 1))
      throw Error("超出当前任书权限");
    if (kind === "任命") {
      const post = allowedJobs(s, entry.martial).find((j) => j.name === a.post);
      if (!post || b.staff.some((r) => r.job === a.post))
        throw Error("岗位已有专人或品级不足");
      entry.job = post.name;
      followPatron(s, a.id);
      log(
        "任命" +
          npc.name +
          "为" +
          entry.job +
          "，" +
          post.effect +
          " +" +
          boostFrom(s, entry.job) +
          (entry.job === "粮官" ? "0" : ""),
      );
    } else if (kind === "免职") {
      entry.job = "";
      log(npc.name + "免职候调。");
    } else {
      b.staff = b.staff.filter((r) => r !== entry);
      log(npc.name + "交还印信，离署归乡。");
    }
    return s;
  }
  const kind = a.kind;
  const military = ["征兵", "裁军", "组建军团", "请调武官"].includes(kind);
  if (military && (kind === "请调武官" ? !m.office : !command(s)))
    throw Error("须有相应军职授权");
  if (!military && level < orders[kind][1])
    throw Error("品级不足，须上呈主管办理。");
  const account = military
    ? "military"
    : g.officeLocationId === "capital"
      ? "national"
      : "county";
  const num = a.count ?? 2;
  if (!Number.isSafeInteger(num) || num < 1 || num > 12)
    throw Error("工匠人数须在一至十二之间");
  const cost = kind === "招募工匠" ? craftsCost(num) : orders[kind][0],
    office = military ? m.office!.id : s.player.positionId!;
  if (!cost && b.ledger.some((r) => r.month === s.month && r.action === kind))
    throw Error("本月已经办理此项");
  if (military) {
    if (cost > s.treasury.military) throw Error("军费不足");
  } else if (cost) {
    const { available } = officeBudget(s);
    if (cost > available) throw Error("可用钱粮不足");
  }
  let result = "",
    grant = 0;
  if (military) s.treasury.military -= cost;
  else debit(s, cost);
  const add = (k: keyof typeof s.county, n: number) =>
    (s.county[k] = Math.min(100, s.county[k] + n));
  switch (kind) {
    case "汇报政绩":
      s.player.trust = Math.min(100, s.player.trust + 1);
      result = "上级已收阅本地册报，信任 +1";
      break;
    case "请拨赈银":
      if (account === "national") throw Error("京官由本署直接签批。");
      grant = Math.min(120, 40 + Math.floor(s.player.trust / 2));
      if (s.treasury.national < grant) throw Error("国库余额不足");
      s.treasury.national -= grant;
      s.treasury.county += grant;
      result = "上级实拨地方库 " + grant + " 两";
      break;
    case "请调官吏":
    case "请调武官": {
      if (b.staff.length >= 12) throw Error("名册已满，须先清退");
      const pool = s.people.filter(
        (p) =>
          p.availableMonth <= s.month &&
          p.age >= 18 &&
          !l.family.some((r) => r.adultPersonId === p.id) &&
          !l.hires.some((h) => h.personId === p.id) &&
          !b.staff.some((r) => r.id === p.id),
      );
      s.rng = (Math.imul(s.rng, 1664525) + 1013904223) >>> 0;
      const historic = s.rng % 4 === 0;
      const preferred = pool.filter((x) => x.historical === historic);
      const list = preferred.length ? preferred : pool;
      if (!list.length) throw Error("暂无合适人选");
      const p = list[(s.rng >>> 4) % list.length];
      p.met = true;
      p.location =
        g.locationId === "capital"
          ? "京城"
          : g.locationId === "frontier"
            ? "边镇"
            : g.counties[g.locationId].name;
      b.staff.push({ id: p.id, job: "", martial: military });
      followPatron(s, p.id);
      result = (p.historical ? "名臣来投 · " : "到任候调 · ") + p.name;
      break;
    }
    case "拨款赈灾":
      add("livelihood", 6);
      result = "开仓给粥，民生 +6";
      break;
    case "乡饮敬老":
      add("livelihood", 3);
      add("education", 1);
      result = "设席敬老，民生 +3，教育 +1";
      break;
    case "刊印农书":
      d.farm = Math.min(100, d.farm + 3);
      add("education", 2);
      result = "农书分送各乡，农业升至 " + d.farm + "，教育 +2";
      break;
    case "兴学教化":
      add("education", 6);
      result = "延请塾师，教育 +6";
      break;
    case "垦荒":
    case "开市":
    case "采矿": {
      const k = kind === "垦荒" ? "farm" : kind === "开市" ? "market" : "mine";
      if (d[k] >= 100) throw Error("此业已经兴盛");
      d[k] = Math.min(100, d[k] + 5);
      result = "产业升至 " + d[k] + "，月收随之增加";
      break;
    }
    case "招募工匠":
      if (d.crafts + num > 12) throw Error("工坊已满");
      d.crafts += num;
      result = num + " 名匠人入坊";
      break;
    case "裁减工匠":
      if (d.crafts < num) throw Error("在籍工匠不足");
      d.crafts -= num;
      result = num + " 名工匠还乡";
      break;
    case "水渠":
    case "商栈":
    case "矿场":
      if (d.works.includes(kind) || d.crafts < 2)
        throw Error("工程已成或不足两名工匠");
      d.works.push(kind);
      if (kind === "水渠") add("waterworks", 10);
      else add(kind === "商栈" ? "livelihood" : "security", 5);
      result = "竣工，自本月起月收 +8 两";
      break;
    case "征兵":
      if (m.stores.recruits > 250) throw Error("后备营空位不足五十");
      m.stores.recruits += 50;
      result = "新募五十人入后备营";
      break;
    case "裁军":
      if (m.stores.recruits < 50) throw Error("后备兵不足五十");
      m.stores.recruits -= 50;
      add("livelihood", 1);
      result = "后备五十人解甲归田，民生 +1";
      break;
    case "组建军团":
      result = raiseCorps(m, s.seed, s.month, a.army);
      break;
  }
  if (g.mandate)
    g.mandate.trained = Math.min(g.mandate.trained, m.stores.recruits);
  const row = b.ledger.find(
    (x) =>
      x.month === s.month &&
      x.office === office &&
      x.action === kind &&
      x.account === account,
  );
  if (row) {
    row.cost += cost;
    row.grant += grant;
  } else
    b.ledger.push({
      month: s.month,
      office,
      action: kind,
      cost,
      grant,
      account,
    });
  g.counties[g.activeCountyId].treasury = s.treasury.county;
  g.counties[g.activeCountyId].indicators = { ...s.county };
  log(kind + " · " + result + (cost ? "，支出 " + cost + " 两" : "") + "。");
  return s;
}
