import { pregnancyMonth, setHousehold } from "./household";
import { registerTown } from "./encounters";
import { z } from "zod";
import type { CareerState } from "./types";
import type { Scholar } from "./origins";

// Representative home county, prefectural seat, provincial examination city,
// dispatch post and days to the metropolitan examination. Distances are game time.
export const lands = [
  ["北直隶", "大兴", "顺天", "顺天", "蓟镇", "边墙传烽", 5],
  ["南直隶", "常熟", "苏州", "应天", "江淮", "漕船护运", 44],
  ["山东", "曲阜", "兖州", "济南", "登州", "海口瞭望", 22],
  ["山西", "祁", "太原", "太原", "雁门", "关隘守备", 26],
  ["河南", "登封", "河南", "开封", "汴梁", "河堤巡哨", 32],
  ["陕西", "凤翔", "凤翔", "西安", "延绥", "塞外斥候", 49],
  ["四川", "绵竹", "成都", "成都", "松潘", "栈道寻踪", 86],
  ["湖广", "湘潭", "长沙", "武昌", "荆州", "水寨轮值", 58],
  ["江西", "临川", "抚州", "南昌", "鄱阳", "夜渡递信", 63],
  ["浙江", "余姚", "绍兴", "杭州", "宁波", "海塘备倭", 57],
  ["福建", "晋江", "泉州", "福州", "福宁", "海防操弓", 76],
  ["广东", "香山", "广州", "广州", "南海", "港湾守夜", 90],
  ["广西", "阳朔", "桂林", "桂林", "桂北", "山道护送", 98],
  ["云南", "太和", "大理", "云南府", "滇西", "马帮结阵", 126],
  ["贵州", "湄潭", "平越", "贵阳", "黔中", "山隘传檄", 109],
] as const;
export const homeDefault = 8;
export const area = z
  .int()
  .min(0)
  .max(lands.length - 1);
export const calendar = z.strictObject({
  home: area,
  day: z.int().nonnegative().max(72000),
  site: z.int().min(0).max(5),
  next: z.int().min(0).max(72500),
});
export type Calendar = z.infer<typeof calendar>;
export const trialKinds = [
  "卷帙归序",
  "寻印迷阵",
  "九宫印谜",
  "墨雨守卷",
  "卷帙归序",
  "九宫印谜",
  "寻印迷阵",
  "墨雨守卷",
  "寻印迷阵",
  "河堤勘险",
  "御前治河",
];
const sites = [0, 1, 2, 2, 3, 3, 3, 4, 4, 4, 5];
export const months = [2, 4, 6, 7, 8, 8, 8, 2, 2, 2, 3];
const days = [9, 9, 6, 2, 9, 12, 15, 9, 12, 15, 15];
const minima = [
  [36, 0, 0],
  [36, 0, 34],
  [39, 34, 34],
  [40, 36, 36],
  [42, 40, 37],
  // 乡试、会试只在首场验资格。持旧卷续考者也可在封场中交完三卷。
  [0, 0, 0],
  [0, 0, 0],
  [46, 42, 40],
  [0, 0, 0],
  [0, 0, 0],
  [0, 0, 0],
];
export const subjects = ["learning", "administration", "insight"] as const;
export const subjectNames = ["学识", "政务", "洞察"];
export const insideSeries = (i: number) => [5, 6, 8, 9].includes(i);
export function dateText(t: number) {
  const year = Math.floor(t / 360),
    month = Math.floor((t % 360) / 30);
  return (
    "游学第" +
    (year + 1) +
    "年 · " +
    "子丑寅卯辰巳午未申酉戌亥"[year % 12] +
    "年 " +
    "正二三四五六七八九十冬腊"[month] +
    "月" +
    ((t % 30) + 1) +
    "日"
  );
}
export function schedule(i: number, from: number) {
  if (
    !Number.isInteger(i) ||
    !months[i] ||
    !Number.isSafeInteger(from) ||
    from < 0 ||
    from > 72500
  )
    throw Error("考期无效");
  let y = Math.floor(from / 360);
  for (; ; y++) {
    const t = y * 360 + (months[i] - 1) * 30 + days[i] - 1;
    if (t >= from && (i < 3 || y % 3 === (i < 7 ? 0 : 1))) return t;
  }
}
export function itinerary(home: number) {
  const [, county, pref, seat, , , length] = lands[home];
  return [
    [county + "县署", 0],
    [pref + "府署", 3],
    [pref + "提学试院", 4],
    [seat + "贡院", 12],
    ["京师 · 礼部贡院", 12 + length],
    ["京师 · 皇极殿", 13 + length],
  ] as const;
}
export function oldCalendar(i: number, home = homeDefault): Calendar {
  const k = insideSeries(i) || i === 10 ? i : Math.max(0, i - 1);
  return { home, day: i ? schedule(k, 0) : 0, site: sites[k], next: 0 };
}

export const phases = ["清晨", "晌午", "黄昏", "深夜"] as const;
export const timeOf = (s: CareerState) => phases[4 - s.ap] ?? "月末";
export const worldMonth = (s: CareerState, month = s.month) =>
  month + (s.voyage?.elapsed ?? 0);
export const displayMonth = (n: number) =>
  "景和" +
  (Math.floor((n - 1) / 12) + 1) +
  "年 · " +
  "正二三四五六七八九十冬腊"[(n - 1) % 12] +
  "月";
export const seasonDate = (s: CareerState) =>
  displayMonth(worldMonth(s)) + " · " + timeOf(s);
export const landmarks = [
  "居庸关",
  "秦淮河",
  "杏坛",
  "雁门关",
  "嵩阳书院",
  "古长安",
  "锦江",
  "黄鹤楼",
  "滕王阁",
  "西湖",
  "清源山",
  "珠江",
  "漓江",
  "滇池",
  "黔灵山",
];
export type City = { id: string; name: string; region: number };
export const capital = "capital";
export function cities(r: number): City[] {
  const l = lands[r];
  const list = [
    { id: "county-" + r, name: l[1] + "县", region: r },
    { id: "pref-" + r, name: l[2] + "府", region: r },
  ];
  if (l[3] !== l[2]) list.push({ id: "seat-" + r, name: l[3], region: r });
  list.push({
    id: "post-" + r,
    name: l[4].endsWith("镇") ? l[4] : l[4] + "镇",
    region: r,
  });
  if (!r) list.push({ id: capital, name: "京师", region: 0 });
  return list;
}
export const atlas = lands.flatMap((_, r) => cities(r));
export const officeCities: City[] = [
  { id: "linchuan", name: "临川县", region: 8 },
  { id: "linjiang", name: "临江县", region: 8 },
  { id: "yongan", name: "永安县", region: 10 },
  { id: "frontier", name: "边镇", region: 3 },
  { id: capital, name: "京师", region: 0 },
];
export function examCity(r: number, site: number) {
  if (site >= 4) return capital;
  if (site === 0) return "county-" + r;
  return (site === 3 && lands[r][2] !== lands[r][3] ? "seat-" : "pref-") + r;
}
export const travelCities = [
  ...officeCities,
  ...atlas.filter(
    (c) => !officeCities.some((o) => o.id === c.id) && c.id !== "county-8",
  ),
];
export function here(s: CareerState): City {
  if (!s.prologue)
    return (
      travelCities.find((a) => a.id === s.expansion?.government?.locationId) ??
      officeCities[0]
    );
  return atlas.find((a) => a.id === s.voyage?.city)!;
}
export const voyageSchema = z.strictObject({
  elapsed: z.int().min(0).max(2399),
  city: z.string().max(16),
  to: z.string().max(16).optional(),
  metThisMonth: z.boolean().optional(),
  admitted: z.int().min(0).max(10).optional(),
});
export type Voyage = z.infer<typeof voyageSchema>;
// Legacy calendars used a 360-day year. Keep the stored date as the first
// day of the current month. The old ap field encodes the current phase.
export function resumeJourney(s: CareerState) {
  const p = s.prologue;
  if (!p || s.voyage) return;
  if (p.path === "civil") {
    const c = p.calendar;
    const elapsed = Math.floor(c.day / 30);
    if (insideSeries(p.marks.length) && sites[p.marks.length] !== c.site)
      throw Error("连场地点有误");
    s.voyage = { elapsed, city: examCity(c.home, c.site) };
    s.ap = insideSeries(p.marks.length)
      ? 4 - ((p.marks.length - 4) % 3)
      : 4 - Math.floor((c.day % 30) / 8);
    if (c.next > c.day) c.next = (elapsed + 1) * 30;
    else c.next = 0;
    c.day = elapsed * 30;
  } else {
    s.voyage = {
      elapsed: Math.floor((p.camp.day - 1) / 4),
      city: "post-" + p.camp.post,
    };
    s.ap = 4 - ((p.camp.day - 1) % 4);
  }
  const life = s.expansion?.life;
  if (life) {
    const home =
      "county-" + (p.path === "civil" ? p.calendar.home : p.camp.home);
    const town = atlas.find((c) => c.id === (life.residence ?? home));
    if (town) setHousehold(s, town);
    registerTown(s, here(s));
    // 启程时的补书人随玩家选定的开局地点落籍，此后不再跟随旅途。
    const first = s.people.find((person) => person.id === "person-6");
    if (
      first &&
      !first.met &&
      !s.voyage.elapsed &&
      !life.family.some((r) => r.adultPersonId === first.id)
    )
      first.location = here(s).name;
  }
}
export function plan(s: CareerState) {
  const p = s.prologue;
  if (p?.path !== "civil" || p.marks.length >= 11) throw Error("当前没有考期");
  const i = p.marks.length,
    c = p.calendar,
    route = itinerary(c.home),
    dest = sites[i],
    city = examCity(c.home, dest);
  const travel = here(s).id === city ? 0 : 1;
  const date = schedule(i, Math.max(c.next, c.day)),
    remaining = Math.floor(date / 30) - Math.floor(c.day / 30);
  const gap = subjects.map((k, j) =>
    Math.max(0, minima[i][j] - s.player.abilities[k]),
  );
  const examIndex = i <= 3 ? i : i <= 6 ? 4 : i <= 9 ? 5 : 6;
  const needed = i >= 4 && i <= 9 ? (i <= 6 ? 7 : 10) - i : 1;
  const ok = !travel && !remaining && !gap.some(Boolean) && s.ap >= needed;
  return {
    i,
    c,
    route,
    dest,
    city,
    date,
    travel,
    remaining,
    gap,
    minimum: minima[i],
    ok,
    examIndex,
    locked: insideSeries(i),
    kind: trialKinds[i],
    needed,
  };
}
export function admit(state: CareerState, site: number) {
  const info = plan(state);
  if (!info.ok || info.dest !== site) throw Error("考场、月份、时段或课业不符");
  const next = structuredClone(state);
  next.voyage!.admitted = info.i;
  if (next.prologue?.path === "civil") next.prologue.calendar.site = site;
  return next;
}
function nextMonth(s: CareerState) {
  const v = s.voyage!,
    p = s.prologue!;
  if (v.elapsed >= 2399) throw Error("已达游历年限");
  if (p.path === "civil" && insideSeries(p.marks.length))
    throw Error("请先交齐本期三卷");
  v.elapsed++;
  delete v.metThisMonth;
  s.ap = 4;
  if (v.elapsed % 12 === 0) {
    s.player.age++;
    for (const r of s.expansion!.life.family) if (r.alive) r.age++;
    for (const person of s.people) if (person.age < 250) person.age++;
  }
  pregnancyMonth(s, s.month, true);
  if (v.to) {
    v.city = v.to;
    registerTown(s, here(s));
    delete v.to;
    s.ui.scene = "town";
    p.feedback += " 抵达" + here(s).name + "。";
  }
  if (p.path === "civil") {
    const c = p.calendar;
    if (
      p.marks.length === 4 &&
      v.elapsed > Math.floor(schedule(4, c.day) / 30)
    ) {
      p.marks.splice(3);
      p.feedback += " 已过秋闱，下一科须重新参加科试。";
    }
    c.day = v.elapsed * 30;
    if (c.day >= c.next) c.next = 0;
  }
}
// The caller works on its own clone. Family and social actions already
// debit a phase, so only the calendar transition remains in those cases.
export function finishPhase(s: CareerState, debited = false) {
  const p = s.prologue!;
  if (!debited) {
    if (s.ap < 1) throw Error("本月时段已用尽");
    s.ap--;
  }
  delete s.voyage!.admitted;
  if (p.path === "martial") p.camp.day++;
  if (!s.ap) nextMonth(s);
}
export function idle(state: CareerState, month = false) {
  const s = structuredClone(state),
    p = s.prologue;
  if (
    !p ||
    (p.path === "civil"
      ? insideSeries(p.marks.length) || p.marks.length >= 11
      : !!p.battle || p.stage >= 12)
  )
    throw Error("请先完成当前场次");
  p.feedback = month ? "收拾行囊，静候下月。" : "稍作休息，养精蓄锐。";
  s.player.stress = Math.max(0, s.player.stress - 2);
  s.player.health = Math.min(100, s.player.health + 1);
  if (month) s.ap = 1;
  finishPhase(s);
  return s;
}
export function bookTrip(state: CareerState, to: string) {
  const s = structuredClone(state),
    v = s.voyage,
    p = s.prologue;
  const target = atlas.find((a) => a.id === to);
  if (!v || !p || !target || target.id === v.city || v.to)
    throw Error("此程无法安排");
  if (
    p.path === "civil"
      ? insideSeries(p.marks.length) || p.marks.length >= 11
      : !!p.battle || p.stage >= 12
  )
    throw Error("此时不能离开");
  v.to = to;
  p.feedback = "行程已定，下月清晨抵达" + target.name + "。";
  finishPhase(s);
  return s;
}
export function cancelTrip(state: CareerState) {
  const s = structuredClone(state);
  if (!s.voyage?.to) throw Error("没有待发的行程");
  delete s.voyage.to;
  if (s.prologue) s.prologue.feedback = "已撤销行程，已用的时段不返还。";
  return s;
}
export function journey(
  state: CareerState,
  action: "travel" | "wait" | "term",
) {
  const s = structuredClone(state),
    p = s.prologue as Scholar;
  const info = plan(s);
  if (info.locked) throw Error("请先完成连场");
  if (action === "travel") return bookTrip(s, info.city);
  if (action === "term") {
    subjects.forEach(
      (k) => (s.player.abilities[k] = Math.min(100, s.player.abilities[k] + 1)),
    );
    p.feedback = "温习旧卷，学识、政务与洞察各进一点。";
    finishPhase(s);
    return s;
  }
  if (info.travel || s.voyage!.to || info.gap.some(Boolean) || !info.remaining)
    throw Error("须先抵达考地、补齐课业且无其他行程");
  p.feedback = "已至考月，请前往" + info.route[info.dest][0] + "。";
  for (let j = 0; j < info.remaining; j++) nextMonth(s);
  delete s.voyage!.admitted;
  return s;
}
export function markDate(p: Scholar, i: number, pass: boolean) {
  p.calendar.next = pass ? 0 : p.calendar.day + 30;
  if (!pass && i === 6) p.marks.splice(3);
}
export function checkCalendar(p: Scholar, s: CareerState) {
  const i = p.marks.length,
    c = p.calendar;
  if (
    !s.voyage ||
    s.ap < 1 ||
    c.day !== s.voyage.elapsed * 30 ||
    (c.next !== 0 && c.next !== c.day + 30) ||
    (i > 0 && c.day < Math.floor(schedule(i - 1, 0) / 30) * 30)
  )
    throw Error("考籍行程不符");
  if (
    (insideSeries(i) || s.voyage.admitted !== undefined) &&
    (i >= 11 ||
      !plan(s).ok ||
      c.site !== sites[i] ||
      (s.voyage.admitted !== undefined && s.voyage.admitted !== i))
  )
    throw Error("连场考期不符");
}
