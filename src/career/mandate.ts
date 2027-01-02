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
  granaries: z.record(z.string().max(20), count).optional(),
  outlyingFunds: z
    .record(z.string().regex(/^district-\d+(?:-\d+)?$/), count)
    .optional(),
  taxation: z
    .record(
      z.string().max(50),
      z.union([
        z.literal(2),
        z.literal(10),
        z.literal(15),
        z.literal(25),
        z.literal(40),
      ]),
    )
    .optional(),
  arrears: z.record(z.string().max(50), count).optional(),
  portfolio: z.int().min(-1).max(5),
  officeSince: count,
  provinceCommand: z.boolean().optional(),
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
    .max(240),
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
export const officeHall = (s: CareerState) =>
  seatName(s) === "县" ? "县署" : seatName(s);

export const centralOffice = (s: CareerState) =>
  levelOfOffice(s) >= 16 ||
  s.expansion?.government?.officeLocationId === "capital";
// 账本始终按县保存。治所沿用旧档实时余额，其余实县和代表县分别记账，交印时不重复入库。
export function storedGrain(s: CareerState, id: string) {
  const g = s.expansion!.government;
  return g.counties[id as CountyId]?.grain ?? g.mandate?.granaries?.[id] ?? 200;
}
export function provision(s: CareerState) {
  return districts(s).reduce(
    (n, r) => n + Math.max(0, storedGrain(s, r.id) - 80),
    0,
  );
}
export function localFunds(s: CareerState, id: string) {
  const g = s.expansion!.government;
  return id === g.activeCountyId
    ? s.treasury.county
    : (g.counties[id as CountyId]?.treasury ??
        g.mandate?.outlyingFunds?.[id] ??
        600);
}
function writeFunds(s: CareerState, id: string, money: number) {
  const g = s.expansion!.government;
  if (id === g.activeCountyId) s.treasury.county = money;
  const county = g.counties[id as CountyId];
  if (county) county.treasury = money;
  else ((g.mandate ??= getMandate(s)).outlyingFunds ??= {})[id] = money;
}
export function officeFunds(s: CareerState) {
  if (!s.expansion?.government?.counties) return s.treasury.county;
  if (centralOffice(s)) return getMandate(s).central;
  return districts(s).reduce((n, r) => n + localFunds(s, r.id), 0);
}
export function fundOffice(s: CareerState, money: number, id?: string) {
  const g = s.expansion!.government;
  if (!Number.isSafeInteger(money) || money < 0) throw Error("入库银两无效");
  if (!g?.counties) {
    s.treasury.county += money;
    return;
  }
  if (centralOffice(s)) (g.mandate ??= getMandate(s)).central += money;
  else {
    const k = id ?? g.activeCountyId;
    writeFunds(s, k, localFunds(s, k) + money);
  }
}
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
  if (!g?.counties) {
    s.treasury.county -= cost;
    return;
  }
  if (centralOffice(s)) {
    (g.mandate ??= getMandate(s)).central -= cost;
    return;
  }
  for (const r of districts(s)) {
    if (!cost) break;
    const balance = localFunds(s, r.id),
      taken = Math.min(cost, balance);
    writeFunds(s, r.id, balance - taken);
    cost -= taken;
  }
}
// 每行两州，每州两县。既有县库与 district-* 编号均原样接续。
const counties = [
  ["通州", "大兴", "宛平", "蓟州", "玉田", "遵化"],
  ["苏州", "常熟", "吴", "扬州", "江都", "仪真"],
  ["兖州", "曲阜", "滋阳", "青州", "益都", "寿光"],
  ["忻州", "祁", "定襄", "汾州", "介休", "孝义"],
  ["郑州", "登封", "荥阳", "许州", "临颍", "郾城"],
  ["凤州", "凤翔", "岐山", "华州", "华阴", "蒲城"],
  ["绵州", "绵竹", "德阳", "嘉定州", "夹江", "峨眉"],
  ["潭州", "湘潭", "长沙", "荆州", "江陵", "公安"],
  ["抚州", "临川", "南城", "袁州", "临江", "宜春"],
  ["绍兴州", "余姚", "山阴", "杭州", "钱塘", "仁和"],
  ["泉州", "晋江", "闽", "延平州", "永安", "沙"],
  ["广州", "香山", "南海", "潮州", "海阳", "揭阳"],
  ["桂州", "阳朔", "临桂", "柳州", "马平", "雒容"],
  ["大理州", "太和", "云南", "楚雄州", "楚雄", "广通"],
  ["平越州", "湄潭", "瓮安", "安顺州", "普定", "镇宁"],
];
const ids: Record<string, string> = {
  临川: "linchuan",
  临江: "linjiang",
  永安: "yongan",
  南城: "district-8",
  闽: "district-11",
};
export function allDistricts(s: CareerState) {
  const g = s.expansion?.government;
  return counties.flatMap(([a, b, c, d, e, f], i) =>
    [b, c, e, f].map((county, j) => {
      const id =
        ids[county] ??
        (j === 0
          ? "district-" + (i > 10 ? i + 1 : i)
          : "district-" + i + "-" + j);
      const local = g?.counties?.[id as CountyId];
      const data =
        id === g?.activeCountyId
          ? s.county
          : (local?.indicators ??
            g?.mandate?.districts[id] ?? {
              livelihood: 48,
              security: 46,
              education: 39,
              waterworks: 42,
            });
      return {
        id,
        name: local?.name ?? county + "县",
        province: lands[i][0],
        stateName: j < 2 ? a : d,
        data,
      };
    }),
  );
}
export function districts(s: CareerState) {
  const list = allDistricts(s),
    l = levelOfOffice(s),
    home = list.find(
      (x) => x.id === (s.expansion?.government?.activeCountyId ?? "linchuan"),
    )!;
  return [
    home,
    ...list.filter(
      (x) =>
        x !== home &&
        (l >= 16 ||
          (l === 15
            ? ["江西", "福建"].includes(x.province)
            : l === 13
              ? x.province === home.province
              : l === 11 && x.stateName === home.stateName)),
    ),
  ];
}
export function fullOfficeNameAt(s: CareerState, id: string) {
  return fullOfficeName(s, id);
}
export function fullOfficeName(s: CareerState, at?: string) {
  const l = levelOfOffice(s),
    pos = POSITIONS[l];
  if (!pos) return s.expansion?.military.office?.title ?? "在野";
  const home =
    allDistricts(s).find(
      (row) =>
        row.id ===
        (at ?? s.expansion?.government?.activeCountyId ?? "linchuan"),
    ) ?? districts(s)[0];
  return l === 15
    ? "江西福建总督"
    : l === 13
      ? home.province + "巡抚"
      : l === 11
        ? home.stateName + "知州"
        : l === 5
          ? home.name.replace(/县$/, "") + "县令"
          : l === 16 &&
              s.expansion?.government?.mandate &&
              getMandate(s).portfolio >= 0
            ? seatName(s) + "尚书"
            : (at ? home.name : "") + pos.name;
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
    [13, 15, 17].includes(l) &&
    (reset || !a.provinceCommand) &&
    !e.military.pending &&
    (!e.military.office ||
      e.military.office.role !== "command" ||
      e.military.office.level < l)
  ) {
    a.provinceCommand = true;
    e.military.office = {
      id: "mil-office-" + s.month + "-command-" + l,
      title: l === 13 ? "一省督军" : l === 15 ? "两省督军" : "总领兵马",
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
  // 税入和固定开支由月末统一清算。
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
  | { kind: "兴修"; district: string }
  | { kind: "募兵" | "练兵" | "输送" | "筹粮" | "调仓" | "面圣" };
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
    if (order.kind !== "兴修" || l === 16) throw Error("未持地方任书。");
    cost = 30;
    title = improve(order.district, "waterworks", 5) + order.kind;
    result = "河工 +5";
  } else if (order.kind === "面圣") {
    if (l !== 17 || s.month < a.nextReport) throw Error("尚未到御前奏对之月。");
    a.lastReport = s.month;
    a.nextReport = s.month + 3;
    s.player.trust = Math.min(100, s.player.trust + 4);
    result = "御览百司章奏，所陈皆允，信任 +4";
  } else {
    if (
      !["募兵", "练兵", "输送", "筹粮", "调仓"].includes(order.kind) ||
      (l !== 13 && l !== 15 && l !== 17)
    )
      throw Error("须奉命执掌军需。");
    const t = m.stores;
    if (order.kind === "募兵") {
      if (t.recruits > 250) throw Error("后备营最多三百人。");
      cost = 60;
      t.recruits += 50;
      result = "新兵五十入营";
    } else if (order.kind === "调仓") {
      let remaining = 100;
      for (const r of districts(s)) {
        const stock = storedGrain(s, r.id);
        const draw = Math.min(remaining, Math.max(0, stock - 80));
        if (!draw) continue;
        const county = g.counties[r.id as CountyId];
        if (county) county.grain -= draw;
        else (a.granaries ??= {})[r.id] = stock - draw;
        remaining -= draw;
        if (!remaining) break;
      }
      if (remaining) throw Error("各县须留民粮八十石，可调仓粮不足百石。");
      t.food += 100;
      result = "属县仓粮一百石入营，军粮 +100";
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
    ["颁行", "兴修"].includes(order.kind)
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
