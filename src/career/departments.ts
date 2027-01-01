import {
  debit,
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
  audience: z
    .strictObject({
      month: z.int().positive(),
      ids: z.array(z.string().max(256)).max(4),
    })
    .optional(),
  districts: z.partialRecord(
    z.enum(["linchuan", "linjiang", "yongan"]),
    districtSchema,
  ),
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
export function districtOf(s: CareerState): District {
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
function ensureDistrict(s: CareerState) {
  const g = s.expansion!.government,
    b = (g.bureau ??= bureau(s));
  const d = (b.districts[g.activeCountyId] ??= districtOf(s));
  d.population ??= startingPopulation(s, d);
  d.school ??= s.county.education;
  return d;
}
export function validateBureau(s: CareerState) {
  const b = bureau(s);
  for (const d of Object.values(b.districts)) validateDistrict(d);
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
    if (
      r.job &&
      !posts.some((j) => j.name === r.job && j.military === r.martial)
    ) {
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
  const entry = bureau(s).staff.find((a) => a.job === job);
  if (!entry && job !== "监军") return 0;
  return allowedJobs(s, entry?.martial ?? true)
    .filter((j) => j.name === job || (job === "监军" && j.bonus === "training"))
    .reduce((n, j) => n + jobBonus(s, j), 0);
}
function startingPopulation(s: CareerState, d: District) {
  return 12000 + 80 * s.county.livelihood + 30 * d.farm + 20 * d.market;
}
export function adjustPopulation(s: CareerState, change: number) {
  const d = ensureDistrict(s);
  const next = d.population! + change;
  if (!Number.isSafeInteger(next) || next < 0 || next > 100000000)
    throw Error("在籍人口不足或变动人数无效");
  d.population = next;
}
export function artisanWages(s: CareerState) {
  if (!s.expansion?.government?.bureau) return 0;
  return payroll(districtOf(s));
}
export function economy(s: CareerState) {
  const d = districtOf(s);
  const population = d.population ?? startingPopulation(s, d);
  const workIncome = d.works.reduce(
    (n, name) => n + buildingEffect(name, builtLevel(d, name)).income,
    0,
  );
  const jobs = bureau(s).staff.length ? officeJobs(s) : [];
  const bonus = (key: "school" | "income") =>
    jobs.filter((j) => j.bonus === key).reduce((n, j) => n + jobBonus(s, j), 0);
  const income = Math.max(
    60,
    120 +
      d.farm +
      d.market +
      d.mine -
      90 +
      Math.trunc((population - 18000) / 400) +
      bonus("income") +
      workIncome,
  );
  const populationGain =
    Math.max(1, Math.floor(population / 1000)) +
    Math.floor((s.county.livelihood + s.county.security + d.farm) / 10) +
    buildingEffect("民居", builtLevel(d, "民居")).gain;
  const growth = { farm: 1, market: 1, mine: 1, school: 1 + bonus("school") };
  for (const name of d.works) {
    const key = plans[name].industry;
    if (key) growth[key] += buildingEffect(name, builtLevel(d, name)).growth;
  }
  return { population, income, workIncome, populationGain, growth };
}
function addDevelopment(
  s: CareerState,
  d: District,
  key: Industry,
  amount: number,
) {
  const old = d[key] ?? s.county.education;
  const gain = Math.min(developmentCap - old, amount);
  d[key] = old + gain;
  if (key === "school") {
    const change = Math.floor((old + gain) / 10) - Math.floor(old / 10);
    s.county.education = Math.min(100, s.county.education + change);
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
  const d = ensureDistrict(s);
  const b = bureau(s);
  const wages = payroll(d);
  // Local wages are already included in previewMonth.countyAfter.
  if (wages && (civilLevel(s) >= 16 || g.officeLocationId === "capital")) {
    (g.mandate ??= getMandate(s)).central -= wages;
  }
  const { populationGain, growth } = economy(s);
  d.population = Math.min(100000000, d.population! + populationGain);
  const fractions = (d.fractions ??= {});
  for (const key of industries) {
    const n = (fractions[key] ?? 0) + growth[key];
    fractions[key] = n % 10;
    addDevelopment(s, d, key, Math.floor(n / 10));
  }
  addIndicator(s.county, "livelihood", builtLevel(d, "义仓"));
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
  const complete = progressWorks(d, s.county);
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
  | { kind: Order; army?: string; count?: number }
  | { kind: "停工"; building: Building }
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
function eligible(s: CareerState, p: CareerPerson) {
  const l = s.expansion!.life;
  return (
    p.availableMonth <= s.month &&
    p.age >= 18 &&
    !l.family.some((r) => r.adultPersonId === p.id) &&
    !l.hires.some((h) => h.personId === p.id) &&
    !bureau(s).staff.some((r) => r.id === p.id) &&
    !isCourtAppointee(s, p.id)
  );
}
function register(s: CareerState, p: CareerPerson, martial: boolean) {
  const g = s.expansion!.government,
    b = (g.bureau ??= bureau(s));
  if (b.staff.length >= staffLimit(s))
    throw Error("名册已满，须先调离候调属员");
  if (!eligible(s, p)) throw Error("家眷、在册属员或幕僚不可重复招募");
  p.met = true;
  p.location =
    g.officeLocationId === "capital"
      ? "京城"
      : g.officeLocationId === "frontier"
        ? "边镇"
        : g.counties[g.officeLocationId].name;
  b.staff.push({ id: p.id, job: "", martial });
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
  const martial = civilLevel(s) < 1;
  if (!allowedJobs(s, martial).length) throw Error("须有属员任免权");
  const p = s.people.find((x) => x.id === id);
  if (!p || !localGuests(s).some((x) => x.id === id))
    throw Error("只能延请本月在此相遇的路人");
  register(s, p, martial);
  s.history.push({
    kind: "interaction",
    id: "guest-" + s.history.length,
    month: s.month,
    text:
      "延请" +
      p.name +
      "到" +
      officeHall(s) +
      "，列入" +
      (martial ? "武官" : "文官") +
      "候调册。",
  });
  return s;
}
export function issueDirective(state: CareerState, a: Directive) {
  checkDuty(state);
  if (!inSession(state)) throw Error("请先升堂");
  const s = structuredClone(state),
    { government: g, military: m } = s.expansion!;
  const b = (g.bureau ??= bureau(s)),
    d = ensureDistrict(s);
  reconcileStaff(s);
  const level = civilLevel(s);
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
      const post = allowedJobs(s, entry.martial).find((j) => j.name === a.post);
      if (!post) throw Error("岗位与任书、文武类别或品级不符");
      if (entry.job) throw Error("请从候调册选人上任");
      const former = b.staff.find((r) => r.job === post.name);
      if (former) {
        if (commanderBusy(s, former.id)) throw Error("现任正在出征，无法调动");
        former.job = "";
        delete b.appointed?.[former.id];
      }
      entry.job = post.name;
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
  if (!military && level < orders[kind][1])
    throw Error("品级不足，须上呈主管办理。");
  const account = military
    ? "military"
    : g.officeLocationId === "capital"
      ? "national"
      : "county";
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
  const office = military ? m.office!.id : s.player.positionId!;
  if (doneThisMonth(s, kind)) throw Error("本月已经办理此项");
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
      result = "上级已收阅" + fullOfficeName(s) + "的册报，信任 +1";
      break;
    case "请拨赈银":
      if (s.player.trust < 10) throw Error("须有十点上级信任方可请拨。");
      if (account === "national") throw Error("京官由本署直接签批。");
      grant = Math.min(120, 40 + Math.floor(s.player.trust / 2));
      if (s.treasury.national < grant) throw Error("国库余额不足");
      s.treasury.national -= grant;
      s.treasury.county += grant;
      s.player.trust = Math.max(0, s.player.trust - 10);
      result = "上级实拨" + seatName(s) + "库 " + grant + " 两，信任 −10";
      break;
    case "请调官吏":
    case "请调武官": {
      const pool = s.people.filter((p) => eligible(s, p));
      s.rng = (Math.imul(s.rng, 1664525) + 1013904223) >>> 0;
      const historic = s.rng % 4 === 0;
      const preferred = pool.filter((x) => x.historical === historic);
      const list = preferred.length ? preferred : pool;
      if (!list.length) throw Error("暂无合适人选");
      const p = list[(s.rng >>> 4) % list.length];
      register(s, p, military);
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
      const gain = addDevelopment(s, d, k, 2);
      if (!gain) throw Error("此项已经兴盛");
      result =
        labels[k] + " +" + gain + "，现为 " + d[k] + " / " + developmentCap;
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
