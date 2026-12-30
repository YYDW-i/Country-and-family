import { z } from "zod";
import type { CareerState, CountyIndicators } from "./types";
import type { CountyId } from "./governmentTypes";
import { POSITIONS } from "./catalog";
import { lands } from "./journey";
import { authorizedIds } from "./roster";

const count = z.int().min(0).max(100000000);
const value = count.max(100);
export const policies = [
  ["吏部", "考选循吏", "security", 3],
  ["户部", "平粜济民", "livelihood", 4],
  ["礼部", "兴办社学", "education", 4],
  ["兵部", "整修营防", "security", 5],
  ["刑部", "巡按清狱", "livelihood", 3],
  ["工部", "疏河修堰", "waterworks", 5],
] as const;
export const mandateSchema = z.strictObject({
  central: count,
  portfolio: z.int().min(-1).max(5),
  officeSince: count,
  lastReport: count,
  nextReport: count,
  sentFood: count,
  sentMen: count,
  trained: count.max(300),
  receipts: z
    .array(
      z.strictObject({
        month: count,
        title: z.string().max(60),
        amount: count,
      }),
    )
    .max(90),
  districts: z.record(
    z.string().max(20),
    z.strictObject({
      livelihood: value,
      security: value,
      waterworks: value,
      education: value,
    }),
  ),
});
export type Mandate = z.infer<typeof mandateSchema>;
export const levelOfOffice = (s: CareerState) =>
  POSITIONS.findIndex((p) => p.id === s.player.positionId);
export function getMandate(s: CareerState): Mandate {
  const g = s.expansion!.government;
  return (
    g.mandate ?? {
      central: 3200,
      portfolio: -1,
      officeSince: g.termStartMonth,
      lastReport: 0,
      nextReport: g.termStartMonth + 2,
      sentFood: 0,
      sentMen: 0,
      trained: 0,
      receipts: [],
      districts: {},
    }
  );
}
export const seatName = (s: CareerState) => {
  const l = levelOfOffice(s);
  return l === 17
    ? "政事堂"
    : l === 16
      ? (policies[getMandate(s).portfolio]?.[0] ?? "部堂")
      : l === 15
        ? "督署"
        : l === 13
          ? "抚署"
          : l === 11
            ? "州署"
            : "县";
};
export const centralIncome = 240;
const centralOffice = (s: CareerState) =>
  levelOfOffice(s) >= 16 ||
  s.expansion?.government?.officeLocationId === "capital";
export const officeFunds = (s: CareerState) =>
  centralOffice(s) ? getMandate(s).central : s.treasury.county;
export function debit(s: CareerState, cost: number) {
  const g = s.expansion!.government;
  const reserve =
    s.budget.school + s.budget.relief + s.budget.security + s.budget.works;
  if (
    !Number.isSafeInteger(cost) ||
    cost < 0 ||
    cost + reserve > officeFunds(s)
  )
    throw Error("任所库银不足");
  if (centralOffice(s)) (g.mandate ??= getMandate(s)).central -= cost;
  else {
    s.treasury.county -= cost;
    if (g?.counties) g.counties[g.activeCountyId].treasury = s.treasury.county;
  }
}
const extras = lands.flatMap(([province, county], i) =>
  i === 8 ? ["南城县"] : i === 10 ? ["晋江县", "闽县"] : [county + "县"],
);
const regions = lands.flatMap(([province], i) =>
  i === 10 ? [province, province] : [province],
);
export function districts(s: CareerState) {
  const g = s.expansion!.government,
    l = levelOfOffice(s),
    mandate = getMandate(s);
  const list = (["linchuan", "linjiang", "yongan"] as CountyId[]).map((id) => ({
    id: id as string,
    name: g.counties[id].name,
    province: id === "yongan" ? "福建" : "江西",
    data: id === g.activeCountyId ? s.county : g.counties[id].indicators,
  }));
  const home = list.find((r) => r.id === g.activeCountyId)!;
  extras.forEach((name, i) =>
    list.push({
      id: "district-" + i,
      name,
      province: regions[i],
      data: mandate.districts["district-" + i] ?? {
        livelihood: 48,
        security: 46,
        education: 39,
        waterworks: 42,
      },
    }),
  );
  if (l >= 16) return list;
  if (l === 15)
    return list.filter((x) => x.province === "江西" || x.province === "福建");
  const region = [
    home,
    ...list.filter((x) => x.province === home.province && x.id !== home.id),
  ];
  return l === 13 ? region : l === 11 ? region.slice(0, 2) : [home];
}
export function scope(s: CareerState) {
  const l = levelOfOffice(s),
    list = districts(s);
  return l >= 16
    ? "全国 · " + seatName(s)
    : l === 15
      ? "江西、福建两省"
      : l === 13
        ? list[0].province + "全省"
        : list.map((r) => r.name).join("、");
}
export function installMandate(s: CareerState, reset = false) {
  const e = s.expansion!,
    g = e.government,
    l = levelOfOffice(s);
  if (l < 11) return;
  const a = (g.mandate ??= getMandate(s));
  if (reset) {
    a.officeSince = s.month;
    a.nextReport = s.month + 2;
    if (l === 16) a.portfolio = -1;
    if (l === 16 && e.military.office) e.military.office = null;
  }
  if (
    (l === 15 || l === 17) &&
    !e.military.pending &&
    (!e.military.office ||
      e.military.office.role !== "command" ||
      e.military.office.level < l)
  ) {
    e.military.office = {
      id: "mil-office-" + s.month + "-command-" + l,
      title: l === 15 ? "两省督军" : "总领兵马",
      role: "command",
      level: l,
      appointedMonth: s.month,
      authorizedArmyIds: authorizedIds(e.military, l),
      monthlyBudget: 600 + l * 100,
    };
  }
}
export function settleMandate(s: CareerState) {
  const g = s.expansion!.government,
    l = levelOfOffice(s);
  if (l < 11) return;
  const a = (g.mandate ??= getMandate(s));
  a.receipts = a.receipts.filter((r) => r.month >= s.month - 1);
  if (l >= 16) a.central += centralIncome;
  a.trained = Math.min(a.trained, s.expansion!.military?.stores.recruits ?? 0);
  if (l === 17 && s.month > a.nextReport) {
    a.nextReport += 3;
    s.player.trust = Math.max(0, s.player.trust - 5);
    s.history.push({
      id: "missed-" + s.month,
      month: s.month,
      kind: "month",
      text: "本季未入朝述职，皇帝降旨催问，信任 −5。",
    });
  }
}
export type Decree =
  | { kind: "领部" | "颁行"; index: number }
  | { kind: "兴修" | "赈济"; district: string }
  | { kind: "募兵" | "练兵" | "输送" | "筹粮" | "面圣" };
export function issueDecree(state: CareerState, order: Decree) {
  const s = structuredClone(state),
    { government: g, military: m, life } = s.expansion!,
    l = levelOfOffice(s);
  if (
    l < 11 ||
    s.ap !== 4 ||
    s.dutyMonth !== s.month ||
    g.locationId !== g.officeLocationId ||
    m.pending ||
    life.ending
  )
    throw Error("须在任所清晨上值。");
  const a = (g.mandate ??= getMandate(s));
  let title: string = order.kind,
    cost = 0,
    result = "";
  function improve(id: string, key: keyof CountyIndicators, n: number) {
    const row = districts(s).find((d) => d.id === id);
    if (!row) throw Error("不在本任辖区");
    row.data[key] = Math.min(100, row.data[key] + n);
    if (id.startsWith("district-")) a.districts[id] = row.data;
    if (id === g.activeCountyId)
      g.counties[g.activeCountyId].indicators = { ...s.county };
    return row.name;
  }
  if ("index" in order) {
    const def = policies[order.index];
    if (
      !Number.isInteger(order.index) ||
      !["领部", "颁行"].includes(order.kind) ||
      !def ||
      l < 16
    )
      throw Error("须持中枢任书。");
    if (order.kind === "领部") {
      if (l !== 16 || a.portfolio !== -1) throw Error("只能领一部。");
      a.portfolio = order.index;
      title = "执掌" + def[0];
    } else {
      if (l === 16 && a.portfolio !== order.index)
        throw Error("须由主管部院颁行。");
      title = def[1];
      cost = 90;
      for (const row of districts(s)) improve(row.id, def[2], def[3]);
      result = "全国 " + districts(s).length + " 县奉行，政治支持 +2";
      life.politicalSupport = Math.min(100, life.politicalSupport + 2);
    }
  } else if ("district" in order) {
    if (!["兴修", "赈济"].includes(order.kind))
      throw Error("未识别的地方政令。");
    if (l === 16) throw Error("尚书只执掌一部。");
    cost = order.kind === "兴修" ? 30 : 20;
    title =
      improve(
        order.district,
        order.kind === "兴修" ? "waterworks" : "livelihood",
        5,
      ) + order.kind;
    result = order.kind === "兴修" ? "河工 +5" : "民生 +5";
  } else if (order.kind === "面圣") {
    if (l !== 17 || s.month < a.nextReport) throw Error("尚未到御前奏对之月。");
    a.lastReport = s.month;
    a.nextReport = s.month + 3;
    s.player.trust = Math.min(100, s.player.trust + 4);
    result = "御览百司章奏，所陈皆允，信任 +4";
  } else {
    if (
      !["募兵", "练兵", "输送", "筹粮"].includes(order.kind) ||
      (l !== 13 && l !== 15 && l !== 17)
    )
      throw Error("须奉命执掌军需。");
    const t = m.stores;
    if (order.kind === "募兵") {
      if (t.recruits > 250) throw Error("后备营最多三百人。");
      cost = 60;
      t.recruits += 50;
      result = "新兵五十入营";
    } else if (order.kind === "筹粮") {
      cost = 25;
      t.food += 100;
      result = "军粮 +100";
    } else if (order.kind === "练兵") {
      if (t.recruits - a.trained < 50) throw Error("待训不足五十人。");
      cost = 15;
      a.trained += 50;
      result = "练成五十人";
    } else {
      if (t.food < 100 || a.trained < 50 || t.recruits < 50)
        throw Error("须备军粮百份及精兵五十。");
      t.food -= 100;
      t.recruits -= 50;
      a.trained -= 50;
      a.sentFood += 100;
      a.sentMen += 50;
      title = "押运前线";
      s.player.trust = Math.min(100, s.player.trust + 2);
      s.player.merit += 4;
      result = "前线收讫精兵五十、军粮百份，信任 +2，功绩 +4";
    }
  }
  if (
    a.receipts.some((r) => r.month === s.month && r.title === title) &&
    order.kind === "颁行"
  )
    throw Error("本月已颁此令。");
  debit(s, cost);
  const same = a.receipts.find((r) => r.month === s.month && r.title === title);
  if (same) same.amount += cost;
  else a.receipts.push({ month: s.month, title, amount: cost });
  s.history.push({
    id: "decree-" + s.history.length,
    month: s.month,
    kind: "task",
    text: title + " · " + (cost ? "实支 " + cost + " 两。" : "") + result,
  });
  return s;
}
