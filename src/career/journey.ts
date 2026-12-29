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
  "九宫印谜",
  "御前策问",
];
const sites = [0, 1, 2, 2, 3, 3, 3, 4, 4, 4, 5];
const months = [2, 4, 6, 7, 8, 8, 8, 2, 2, 2, 3];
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
export function plan(s: CareerState) {
  const p = s.prologue;
  if (p?.path !== "civil" || p.marks.length >= 11) throw Error("当前没有考期");
  const i = p.marks.length,
    c = p.calendar,
    route = itinerary(c.home),
    dest = sites[i];
  const travel = Math.abs(route[dest][1] - route[c.site][1]);
  const date = schedule(i, Math.max(c.next, c.day));
  const gap = subjects.map((k, j) =>
    Math.max(0, minima[i][j] - s.player.abilities[k]),
  );
  const remaining = date - c.day;
  return {
    i,
    c,
    route,
    dest,
    date,
    travel,
    remaining,
    gap,
    minimum: minima[i],
    ok: !gap.some(Boolean) && c.site === dest && remaining === 0,
    locked: insideSeries(i),
    kind: trialKinds[i],
  };
}
export function tick(s: CareerState, c: Calendar, n: number) {
  if (c.day + n > 72000) throw Error("游历年限已满");
  const age = Math.floor((c.day + n) / 360) - Math.floor(c.day / 360);
  s.player.age += age;
  c.day += n;
}
export function journey(
  state: CareerState,
  action: "travel" | "wait" | "term",
) {
  const s = structuredClone(state),
    p = s.prologue as Scholar;
  const { c, dest, route, date, travel, remaining, i, locked, gap } = plan(s);
  if (action === "travel") {
    if (!travel || locked) throw Error("已在考地");
    tick(s, c, travel);
    c.site = dest;
    if (i === 4 && c.day > date) p.marks.splice(3);
    p.feedback =
      "行路 " +
      travel +
      " 日，抵达" +
      route[dest][0] +
      (c.day > date ? "。已误本期，请看下一科。" : "。");
  } else if (action === "wait") {
    if (!remaining) throw Error("今日即为正期");
    if (travel || gap.some(Boolean)) throw Error("请先备足课业、赶至考地");
    tick(s, c, remaining);
    p.feedback = "场门已开。核对考引，入场落座。";
  } else {
    if (locked || i === 10) throw Error("已列入考册");
    const n = Math.max(0, remaining - travel);
    if (n < 7) throw Error("不足七日，请单独研习");
    const bonus = Math.min(4, Math.floor(n / 7));
    if (gap.some((n) => n > bonus))
      throw Error("随塾温书不足以达到要求，请先补习");
    tick(s, c, n);
    for (const key of subjects)
      s.player.abilities[key] = Math.min(100, s.player.abilities[key] + bonus);
    p.feedback =
      "随塾温书 " + n + " 日，三门各研习 " + bonus + " 点，已留足路程。";
  }
  return s;
}
export function studyDays(s: CareerState, p: Scholar) {
  const { locked, i, date } = plan(s);
  if (locked || i === 10) throw Error("封场期间不可离席研习");
  tick(s, p.calendar, 4);
  if (i === 4 && p.calendar.day > date) p.marks.splice(3);
  return p.calendar.day > date;
}
export function markDate(p: Scholar, i: number, pass: boolean) {
  const c = p.calendar;
  c.next = pass ? 0 : c.day + 1;
  if (!pass && i === 6) p.marks.splice(3); // The provincial qualification expires with this sitting.
}
export function checkCalendar(p: Scholar) {
  const c = p.calendar,
    i = p.marks.length;
  if (
    (i > 0 && c.day < schedule(i - 1, 0)) ||
    c.next > c.day + 1 ||
    (c.site > sites[Math.min(i, 10)] && !(i === 3 && c.site === 3))
  )
    throw Error("考籍行程不符");
  if (
    insideSeries(i) &&
    (c.site !== sites[i] || schedule(i, c.day) - c.day > 3)
  )
    throw Error("连场考期不符");
}
