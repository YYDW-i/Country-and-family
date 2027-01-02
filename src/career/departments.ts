import {
  debit,
  fundOffice,
  allDistricts,
  officeFunds,
  getMandate,
  officeHall,
  seatName,
  fullOfficeName,
  districts,
  levelOfOffice,
} from "./mandate";
import { followPatron, isCourtAppointee } from "./parties";
import { z } from "zod";
import type { CareerState, CareerPerson, CountyIndicators } from "./types";
import { fiscalStatement } from "./finance";
import { checkDuty, inSession } from "./workday";
import { raiseCorps } from "./roster";
import { commanderBusy } from "./campaign";
import { localGuests } from "./streets";
import { officeJobs, allowedJobs, staffLimit, jobBonus } from "./officePosts";
import {
  allocate,
  artisanLimit,
  buildingNames,
  buildingEffect,
  builtLevel,
  construction,
  districtSchema,
  developmentCap,
  industries,
  labels,
  allocated,
  payroll,
  plans,
  progressWorks,
  type Building,
  type District,
  type Industry,
  validateDistrict,
} from "./publicWorks";
export { buildingNames, allowedJobs, staffLimit };
export const civilLevel = levelOfOffice;

export const bureauSchema = z.strictObject({
  recommendations: z
    .strictObject({
      month: z.int().positive(),
      ids: z.array(z.string().min(1).max(80)).min(1).max(5),
    })
    .optional(),
  audience: z
    .strictObject({
      month: z.int().positive(),
      ids: z.array(z.string().max(256)).max(4),
    })
    .optional(),
  districts: z.record(z.string().max(20), districtSchema),
  staff: z
    .array(
      z.strictObject({ id: z.string(), job: z.string(), martial: z.boolean() }),
    )
    .max(160),
  appointed: z.record(z.string().min(1).max(80), z.int().positive()).optional(),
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
export function districtOf(
  s: CareerState,
  id: string = s.expansion!.government.activeCountyId,
): District {
  return (
    bureau(s).districts[id] ?? {
      farm: 40,
      market: 30,
      mine: 20,
      crafts: 0,
      works: [],
    }
  );
}
function ensureDistrict(
  s: CareerState,
  id: string = s.expansion!.government.activeCountyId,
  data = s.county,
) {
  const g = s.expansion!.government,
    b = (g.bureau ??= bureau(s));
  const d = (b.districts[id] ??= districtOf(s, id));
  d.population ??= 12000 + 80 * data.livelihood + 30 * d.farm + 20 * d.market;
  d.school ??= data.education;
  return d;
}
export function validateBureau(s: CareerState) {
  const b = bureau(s);
  const known = new Set(allDistricts(s).map((r) => r.id));
  for (const [id, d] of Object.entries(b.districts)) {
    if (!known.has(id)) throw Error("县册不在舆图");
    validateDistrict(d);
  }
  const list = b.recommendations;
  if (
    list &&
    (list.month > s.month ||
      new Set(list.ids).size !== list.ids.length ||
      list.ids.some((id) => !s.people.some((p) => p.id === id)))
  )
    throw Error("举荐名册错误");
  const active = b.staff.map((r) => r.job).filter(Boolean);
  if (
    new Set(active).size !== active.length ||
    Object.entries(b.appointed ?? {}).some(
      ([id, since]) =>
        since > s.month || !b.staff.some((r) => r.id === id && r.job),
    )
  ) {
    throw Error("属员岗位或任职年资错误");
  }
}
export function reconcileStaff(s: CareerState) {
  const b = s.expansion?.government?.bureau;
  if (!b?.staff.length) return;
  const posts = officeJobs(s);
  for (const r of b.staff) {
    if (!r.job) continue;
    const post = posts.find((j) => j.name === r.job);
    if (post) r.martial = post.military;
    else {
      r.job = "";
      delete b.appointed?.[r.id];
    }
  }
}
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
export function boostFrom(s: CareerState, job: string) {
  return officeJobs(s)
    .filter((j) => j.name === job || (job === "监军" && j.bonus === "training"))
    .reduce((n, j) => n + jobBonus(s, j), 0);
}
export function adjustPopulation(s: CareerState, change: number) {
  const rows = districts(s).map((r) => ensureDistrict(s, r.id, r.data));
  const population = rows.reduce((n, d) => n + d.population!, 0);
  if (
    !Number.isSafeInteger(change) ||
    population + change < 0 ||
    population + change > 100000000 * rows.length
  )
    throw Error("在籍人口不足或变动人数无效");
  let remaining = change,
    weight = change < 0 ? population : rows.length * 100000000 - population;
  for (const d of rows) {
    if (!remaining) break;
    const cap = change < 0 ? d.population! : 100000000 - d.population!;
    const n = Math.round(remaining * (cap / weight));
    d.population! += n;
    remaining -= n;
    weight -= cap;
  }
}
export function artisanWages(s: CareerState) {
  return s.expansion?.government?.bureau
    ? districts(s).reduce((n, r) => n + payroll(districtOf(s, r.id)), 0)
    : 0;
}
export function economy(s: CareerState) {
  return fiscalStatement(s);
}
function addDevelopment(
  s: CareerState,
  d: District,
  key: Industry,
  amount: number,
  data = s.county,
) {
  const old = d[key] ?? data.education;
  const gain = Math.min(developmentCap - old, amount);
  d[key] = old + gain;
  if (key === "school") {
    const change = Math.floor((old + gain) / 10) - Math.floor(old / 10);
    data.education = Math.min(100, data.education + change);
  }
  return gain;
}
function addIndicator(
  c: CountyIndicators,
  key: keyof CountyIndicators,
  amount: number,
) {
  c[key] = Math.min(100, c[key] + amount);
}
export function applyStaff(s: CareerState) {
  const g = s.expansion!.government;
  const b = bureau(s),
    f = fiscalStatement(s),
    wages = f.wages,
    complete: string[] = [];
  for (const row of f.rows) {
    const d = ensureDistrict(s, row.id, row.data),
      growth = row.growth;
    d.population = row.population + row.populationGain;
    const fractions = (d.fractions ??= {});
    for (const key of industries) {
      const n = (fractions[key] ?? 0) + growth[key];
      fractions[key] = n % 10;
      addDevelopment(s, d, key, Math.floor(n / 10), row.data);
    }
    row.data.livelihood = Math.max(
      0,
      Math.min(100, row.data.livelihood + builtLevel(d, "义仓") + f.tax.mood),
    );
    complete.push(...progressWorks(d, row.data).map((x) => row.name + x));
    if (row.id.startsWith("district-"))
      (g.mandate ??= getMandate(s)).districts[row.id] = row.data;
  }
  if (b.staff.some((r) => !!r.job)) {
    const territory = districts(s);
    for (const job of officeJobs(s)) {
      const value = jobBonus(s, job);
      if (!value) continue;
      const key = job.bonus;
      if (key === "food") s.expansion!.military.stores.food += value * 10;
      else if (key !== "income" && key !== "training" && key !== "school") {
        const county =
          job.district && territory.find((r) => r.id === job.district);
        if (county) {
          addIndicator(county.data, key, value);
          if (county.id.startsWith("district-"))
            (g.mandate ??= getMandate(s)).districts[county.id] = county.data;
        } else addIndicator(s.county, key, value);
      }
    }
  }

  if (wages || complete.length)
    s.history.push({
      id: "artisan-" + s.month,
      month: s.month,
      kind: "month",
      text:
        seatName(s) +
        "库支工钱 " +
        wages +
        " 两" +
        (complete.length
          ? "，" + complete.join("、") + "竣工，匠人已回坊"
          : "") +
        "。",
    });
  b.ledger = [];
}
export const orders = {
  汇报政绩: [0, 0],
  请拨赈银: [0, 2],
  请调官吏: [10, 1],
  请调武官: [10, 0],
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
  农具坊: [60, 4],
  商埠: [60, 4],
  冶炼坊: [60, 4],
  书院: [60, 4],
  义仓: [60, 4],
  民居: [60, 4],
  征兵: [60, 0],
  裁军: [0, 0],
  组建军团: [100, 0],
} as const;
export type Order = keyof typeof orders;
export type Directive =
  | { kind: Order; army?: string; count?: number; candidateId?: string }
  | { kind: "查阅荐册" }
  | { kind: "停工"; building: Building }
  | { kind: "任命" | "免职" | "清退"; id: string; post?: string };
export function departmentSpent(s: CareerState) {
  return bureau(s)
    .ledger.filter(
      (r) =>
        r.month === s.month &&
        r.office ===
          (s.player.positionId ?? s.expansion?.military.office?.id) &&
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
    (g.affairs?.month === s.month ? g.affairs.paid : 0) +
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
  const slots = artisanLimit - districtOf(s).crafts;
  return Math.min(
    slots,
    Math.floor((officeBudget(s).available * 2) / orders.招募工匠[0]),
  );
}
const monthly: Order[] = [
  "汇报政绩",
  "请拨赈银",
  "请调官吏",
  "请调武官",
  "垦荒",
  "开市",
  "采矿",
  "兴学教化",
  "刊印农书",
  "乡饮敬老",
  "招募工匠",
  "裁减工匠",
  "裁军",
];
export function doneThisMonth(s: CareerState, kind: Order) {
  return (
    monthly.includes(kind) &&
    bureau(s).ledger.some(
      (r) =>
        r.month === s.month &&
        (r.action === kind ||
          (["请调官吏", "请调武官"].includes(kind) &&
            ["请调官吏", "请调武官"].includes(r.action))),
    )
  );
}
export function eligibleRecruit(s: CareerState, p: CareerPerson) {
  const l = s.expansion!.life;
  return (
    p.availableMonth <= s.month &&
    (!p.historical || l.activeHistoricalIds.includes(p.id)) &&
    p.age >= 18 &&
    !l.family.some((r) => r.adultPersonId === p.id) &&
    !l.hires.some((h) => h.personId === p.id) &&
    !bureau(s).staff.some((r) => r.id === p.id) &&
    !isCourtAppointee(s, p.id)
  );
}
export function recommendations(s: CareerState): CareerPerson[] {
  const saved = bureau(s).recommendations;
  if (saved?.month === s.month)
    return saved.ids.map((id) => s.people.find((p) => p.id === id)!);

  // 荐册只用开局种子和月份，读档、重开窗口和办理其他事务都不推进抽选。
  let seed = Math.imul(s.seed, 0x85ebca6b) ^ Math.imul(s.month, 0x9e3779b1);
  function draw(n: number) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor((n * seed) / 4294967296);
  }
  const pool = s.people.filter((p) => eligibleRecruit(s, p));
  const ordinary = pool.filter((p) => !p.historical);
  const historical = pool.filter((p) => p.historical);
  const count = Math.min(5, pool.length);
  const notable = historical.length && draw(4) === 0 ? draw(count) : -1;
  return Array.from({ length: count }, (_, index) => {
    const group =
      !ordinary.length || (index === notable && historical.length)
        ? historical
        : ordinary;
    return group.splice(draw(group.length), 1)[0];
  });
}
function register(s: CareerState, p: CareerPerson) {
  const g = s.expansion!.government,
    b = (g.bureau ??= bureau(s));
  if (b.staff.length >= staffLimit(s))
    throw Error("名册已满，须先调离候调属员");
  if (!eligibleRecruit(s, p)) throw Error("家眷、在册属员或幕僚不可重复招募");
  p.met = true;
  p.location =
    g.officeLocationId === "capital"
      ? "京城"
      : g.officeLocationId === "frontier"
        ? "边镇"
        : g.counties[g.officeLocationId].name;
  // 旧卷的 martial 字段仅记录实职类别，候调不分文武。
  b.staff.push({ id: p.id, job: "", martial: false });
  followPatron(s, p.id);
}
export function recruitGuest(state: CareerState, id: string): CareerState {
  const s = structuredClone(state);
  if (
    !s.expansion ||
    s.prologue ||
    s.expansion.life.ending ||
    s.expansion.military.pending ||
    s.voyage?.to
  )
    throw Error("此时不能招募属员");
  if (!officeJobs(s).length) throw Error("须有属员任免权");
  const p = s.people.find((x) => x.id === id);
  if (!p || !localGuests(s).some((x) => x.id === id))
    throw Error("只能延请本月在此相遇的路人");
  register(s, p);
  s.history.push({
    kind: "interaction",
    id: "guest-" + s.history.length,
    month: s.month,
    text: "延请" + p.name + "到" + officeHall(s) + "，列入候调册。",
  });
  return s;
}
export function issueDirective(state: CareerState, a: Directive) {
  checkDuty(state);
  if (!inSession(state)) throw Error("请先升堂");
  const s = structuredClone(state),
    { government: g, military: m } = s.expansion!;
  const b = (g.bureau ??= bureau(s));
  const level = civilLevel(s);
  if (a.kind === "查阅荐册") {
    if (level < orders.请调官吏[1] && !m.office) throw Error("须有属员任免权");
    if (doneThisMonth(s, "请调官吏")) throw Error("本月已经举荐");
    if (b.staff.length >= staffLimit(s))
      throw Error("名册已满，须先调离候调属员");
    if (b.recommendations?.month === s.month) return state;
    const ids = recommendations(s).map((p) => p.id);
    if (!ids.length) throw Error("暂无合适人选");
    b.recommendations = { month: s.month, ids };
    return s;
  }
  const d = ensureDistrict(s);
  reconcileStaff(s);
  const log = (text: string) =>
    s.history.push({
      id: "bureau-" + s.history.length,
      month: s.month,
      kind: "task",
      text,
    });
  if (a.kind === "停工") {
    log(allocate(d, a.building, 0) + "。");
    return s;
  }
  if ("id" in a) {
    const entry = b.staff.find((r) => r.id === a.id);
    const npc = s.people.find((p) => p.id === a.id);
    if (!entry || !npc) throw Error("人选不在册");
    if (commanderBusy(s, a.id)) throw Error("主将正在出征，无法调动");
    if (a.kind === "任命") {
      const post = officeJobs(s).find((j) => j.name === a.post);
      if (!post) throw Error("岗位与任书或品级不符");
      if (entry.job) throw Error("请从候调册选人上任");
      const former = b.staff.find((r) => r.job === post.name);
      if (former) {
        if (commanderBusy(s, former.id)) throw Error("现任正在出征，无法调动");
        former.job = "";
        delete b.appointed?.[former.id];
      }
      entry.job = post.name;
      entry.martial = post.military;
      (b.appointed ??= {})[a.id] = s.month;
      followPatron(s, a.id);
      const gain =
        jobBonus(s, post) *
        (post.bonus === "food" ? 10 : post.bonus === "school" ? 0.1 : 1);
      log(
        "任命" +
          npc.name +
          "为" +
          entry.job +
          "，" +
          post.effect +
          " +" +
          Number(gain.toFixed(1)) +
          (former ? "，前任转入候调册" : "") +
          "。",
      );
    } else if (a.kind === "免职") {
      if (!entry.job) throw Error("此人已在候调册");
      entry.job = "";
      delete b.appointed?.[a.id];
      log(npc.name + "免职候调。");
    } else if (a.kind === "清退") {
      if (entry.job) throw Error("请先将现任调换至候调册");
      b.staff = b.staff.filter((r) => r !== entry);
      delete b.appointed?.[a.id];
      log(npc.name + "调离本署，离任归乡。");
    } else throw Error("无此人事安排");
    return s;
  }
  const kind = a.kind;
  const military = ["征兵", "裁军", "组建军团", "请调武官"].includes(kind);
  if (military && (kind === "请调武官" ? !m.office : !command(s)))
    throw Error("须有相应军职授权");
  if (
    !military &&
    level < orders[kind][1] &&
    !(kind === "请调官吏" && m.office)
  )
    throw Error("品级不足，须上呈主管办理。");
  const account = g.officeLocationId === "capital" ? "national" : "county";
  const num = a.count ?? 2;
  if (!Number.isSafeInteger(num) || num < 1 || num > artisanLimit)
    throw Error("工匠人数须在一至十二之间");
  const building = buildingNames.find((name) => name === kind);
  const cost =
    kind === "招募工匠"
      ? craftsCost(num)
      : building
        ? construction(d, building, num).cost
        : orders[kind][0];
  const office = s.player.positionId ?? m.office!.id;
  if (doneThisMonth(s, kind)) throw Error("本月已经办理此项");
  if (cost) {
    const { available } = officeBudget(s);
    if (cost > available) throw Error("可用钱粮不足");
  }
  let result = "",
    grant = 0;
  debit(s, cost);
  const add = (k: keyof typeof s.county, n: number) =>
    (s.county[k] = Math.min(100, s.county[k] + n));
  switch (kind) {
    case "汇报政绩":
      s.player.trust = Math.min(100, s.player.trust + 1);
      result = "上级已收阅" + fullOfficeName(s) + "的册报，信任 +1";
      break;
    case "请拨赈银":
      if (s.player.trust < 10) throw Error("须有十点上级信任方可请拨。");
      if (account === "national") throw Error("京官由本署直接签批。");
      grant = Math.min(120, 40 + Math.floor(s.player.trust / 2));
      if (s.treasury.national < grant) throw Error("国库余额不足");
      s.treasury.national -= grant;
      fundOffice(s, grant);
      s.player.trust = Math.max(0, s.player.trust - 10);
      result = "上级实拨" + seatName(s) + "库 " + grant + " 两，信任 −10";
      break;
    case "请调官吏":
    case "请调武官": {
      const list = recommendations(s);
      // 旧版直接签批的命令沿用荐册首位。新版必须在本月荐册内点选。
      const p =
        a.candidateId === undefined && b.recommendations?.month !== s.month
          ? list[0]
          : list.find((x) => x.id === a.candidateId);
      if (!p) throw Error("请从本月举荐名册中选择一人");
      register(s, p);
      result = (p.historical ? "名臣来投 · " : "到任候调 · ") + p.name;
      break;
    }
    case "乡饮敬老":
      add("livelihood", 3);
      add("education", 1);
      result = "设席敬老，民生 +3，教育 +1";
      break;
    case "刊印农书":
      addDevelopment(s, d, "farm", 3);
      add("education", 2);
      result = "农书分送各乡，农业升至 " + d.farm + "，教育 +2";
      break;
    case "兴学教化":
    case "垦荒":
    case "开市":
    case "采矿": {
      const k = (
        {
          兴学教化: "school",
          垦荒: "farm",
          开市: "market",
          采矿: "mine",
        } as const
      )[kind];
      const gain = districts(s).reduce((n, r) => {
        const value = addDevelopment(
          s,
          ensureDistrict(s, r.id, r.data),
          k,
          2,
          r.data,
        );
        if (r.id.startsWith("district-"))
          (g.mandate ??= getMandate(s)).districts[r.id] = r.data;
        return n + value;
      }, 0);
      if (!gain) throw Error("此项已经兴盛");
      result = labels[k] + " +" + gain + "，辖区合计 " + fiscalStatement(s)[k];
      break;
    }
    case "招募工匠":
      if (d.crafts + num > artisanLimit) throw Error("工坊已满");
      d.crafts += num;
      result = num + " 名匠人入坊";
      break;
    case "裁减工匠":
      if (d.crafts - allocated(d) < num)
        throw Error("空闲工匠不足，请先调减人手或停工");
      d.crafts -= num;
      result = num + " 名工匠还乡";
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
    default:
      result = allocate(d, kind, num);
  }
  if (building && !cost) {
    log(result + "。");
    return s;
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
