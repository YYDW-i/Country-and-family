import { z } from "zod";
import { POSITIONS } from "./catalog";
import { storyWoman } from "./encounters";
import type { CareerState, CareerPerson } from "./types";

export const planks = ["兴农", "兴学", "强军"] as const;
export type Plank = (typeof planks)[number];
export const partiesSchema = z.strictObject({
  name: z.string().trim().min(1).max(8),
  plank: z.enum(planks),
  loyal: z.array(z.string().min(1).max(80)).max(400),
  seats: z.record(z.string().min(1).max(80), z.int().min(0).max(3)),
  favor: z.record(z.string().min(1).max(80), z.int().min(0).max(100)),
  resources: z.int().min(0).max(9999),
  month: z.int().positive(),
  actions: z.int().min(0).max(3),
  council: z.int().min(0),
  record: z.string().max(200),
});
export type Parties = z.infer<typeof partiesSchema>;
const posts = [
  "太常寺卿",
  "太仆寺卿",
  "大理寺卿",
  "左副都御史",
  "翰林学士",
  "都察院御史",
  "中书舍人",
  "鸿胪寺卿",
  "大理寺少卿",
  "通政使",
  "户部侍郎",
  "礼部侍郎",
  "兵部侍郎",
  "吏部侍郎",
  "工部侍郎",
  "刑部侍郎",
  "参将",
  "副总兵",
  "游击将军",
  "粮道",
  "布政使",
  "按察使",
  "知府",
  "同知",
];
export const eligibleLeader = (s: CareerState) =>
  POSITIONS.findIndex((p) => p.id === s.player.positionId) >= 13;
const staff = (s: CareerState) => s.expansion!.government.bureau?.staff ?? [];
export const courtPeople = (s: CareerState) =>
  s.people.filter(
    (p) =>
      p.age >= 18 &&
      p.availableMonth <= s.month &&
      (staff(s).some((r) => r.id === p.id) ||
        s.expansion!.life.hires.some((r) => r.personId === p.id) ||
        (!!p.positionId &&
          !storyWoman(p) &&
          !s.expansion!.life.family.some((r) => r.adultPersonId === p.id))),
  );
export function courtPost(s: CareerState, p: CareerPerson) {
  const r = staff(s).find((r) => r.id === p.id);
  const hired = s.expansion!.life.hires.find((x) => x.personId === p.id);
  return (
    r?.job ||
    (hired
      ? hired.role === "general"
        ? "帐下将领"
        : "幕府参议"
      : r
        ? "候调属员"
        : (posts[Number(p.id.split("-")[1])] ??
          (p.abilities.leadership > 85 ? "都督府佥事" : "内阁学士")))
  );
}
const charter = (s: CareerState) => s.expansion?.government?.parties;
const names = ["在野", "经世社", "守成社"];
export function partyNames(s: CareerState) {
  return [...names, charter(s)?.name ?? "尚未结社"];
}
export const allegiance = (s: CareerState, p: CareerPerson) => {
  const parties = charter(s);
  if (parties?.loyal.includes(p.id)) return 3;
  if (parties && Object.hasOwn(parties.seats, p.id)) return parties.seats[p.id];
  if (staff(s).some((r) => r.id === p.id)) return 0;
  return (s.people.indexOf(p) + s.seed) % 3;
};
export function partyStats(s: CareerState) {
  const a = charter(s);
  return [1, 2, 3].map((id) => {
    const list = courtPeople(s).filter((p) => allegiance(s, p) === id);
    const weight = (p: CareerPerson) =>
      Math.round(
        (p.abilities.administration +
          p.abilities.social +
          p.abilities.insight) /
          12,
      ) +
      (p.historical ? 8 : 0) +
      (staff(s).some((r) => r.id === p.id && r.job) ? 8 : 0);
    list.sort((x, y) => weight(y) - weight(x));
    const power = list.reduce(
      (n, p) => n + weight(p),
      id === 3 && a ? Math.floor(s.player.trust / 2) : 0,
    );
    return {
      id,
      name: partyNames(s)[id],
      plank: id === 3 ? a?.plank : id === 1 ? "兴农" : "强军",
      level: Math.floor(power / 60) + 1,
      power,
      list,
      leader:
        id === 3 ? (a ? s.player.name : "虚位") : (list[0]?.name ?? "待推举"),
    };
  });
}
export const favorOf = (s: CareerState, p: CareerPerson) =>
  charter(s)?.favor[p.id] ?? Math.floor((p.trust + p.affection) / 2);
export const targetOf = (s: CareerState, p: CareerPerson) =>
  allegiance(s, p) ? 90 : 65;
export function followPatron(s: CareerState, id: string) {
  const a = charter(s);
  if (!a || a.loyal.includes(id)) return;
  a.loyal.push(id);
  a.seats[id] = 3;
  a.favor[id] = 100;
}
export function foundParty(state: CareerState, name: string, plank: Plank) {
  if (
    !eligibleLeader(state) ||
    charter(state) ||
    state.expansion!.military.pending ||
    state.expansion!.life.ending
  )
    throw Error("须在巡抚或以上文职初次结社。");
  name = name.trim();
  if (
    !name ||
    name.length > 8 ||
    names.includes(name) ||
    name === "尚未结社" ||
    !planks.includes(plank)
  )
    throw Error("请另起一至八字社名，并选定主张。");
  const s = structuredClone(state);
  s.expansion!.government.parties = {
    name,
    plank,
    loyal: [],
    seats: {},
    favor: {},
    resources: 40,
    month: s.month,
    actions: 0,
    council: 0,
    record: "开社延贤。每月可走访三次，每季可议政一次。",
  };
  for (const r of staff(s)) followPatron(s, r.id);
  for (const h of s.expansion!.life.hires) followPatron(s, h.personId);
  return s;
}
export function courtAction(
  state: CareerState,
  kind: "拜访" | "拉拢" | "议政",
  id = "",
) {
  if (!["拜访", "拉拢", "议政"].includes(kind))
    throw Error("未识别的朝堂事务。");
  const s = structuredClone(state),
    a = charter(s);
  if (
    !a ||
    !eligibleLeader(s) ||
    s.expansion!.military.pending ||
    s.expansion!.life.ending
  )
    throw Error("需持巡抚以上任书并结社。");
  const life = s.expansion!.life;
  if (kind === "议政") {
    const quarter = Math.ceil(s.month / 3);
    if (a.council >= quarter || a.resources < 15)
      throw Error("每季议政一次，须有十五点朝堂资源。");
    const [one, two, own] = partyStats(s);
    const support = own.power + s.player.abilities.social;
    const opposition = Math.max(one.power, two.power);
    const pass = support >= opposition;
    a.council = quarter;
    a.resources -= 15;
    if (pass) {
      const k =
        a.plank === "兴学"
          ? "education"
          : a.plank === "兴农"
            ? "livelihood"
            : "security";
      s.county[k] = Math.min(100, s.county[k] + 4);
      const g = s.expansion!.government;
      g.counties[g.activeCountyId].indicators = { ...s.county };
      s.player.trust = Math.min(100, s.player.trust + 3);
      life.politicalSupport = Math.min(100, life.politicalSupport + 6);
      life.dynastyStability = Math.min(100, life.dynastyStability + 2);
    } else life.politicalSupport = Math.max(0, life.politicalSupport - 2);
    a.record =
      a.plank +
      "议案 · " +
      support +
      " 对 " +
      opposition +
      (pass
        ? "。廷议通过，支持 +6、信任 +3、稳定 +2，属地" +
          { 兴学: "教育", 兴农: "民生", 强军: "治安" }[a.plank] +
          " +4。"
        : "。廷议未过，支持 −2。可先延揽百官。");
  } else {
    const p = courtPeople(s).find((x) => x.id === id);
    if (!p || allegiance(s, p) === 3) throw Error("该官员已入社或不在任。");
    if (a.actions >= 3 || a.resources < 5)
      throw Error("本月已用完三次交际或朝堂资源不足五点。");
    if (kind === "拉拢") {
      if (favorOf(s, p) < targetOf(s, p)) throw Error("交情尚浅，请先拜访。");
      followPatron(s, p.id);
      a.record = p.name + "应邀入社，共议" + a.plank + "。";
    } else {
      a.favor[id] = Math.min(
        100,
        favorOf(s, p) + 20 + Math.floor(s.player.abilities.social / 5),
      );
      p.met = true;
      p.trust = Math.min(100, p.trust + 4);
      a.record = "拜访" + p.name + "，交情升至 " + a.favor[id] + "。";
    }
    a.actions++;
    a.resources -= 5;
  }
  s.history.push({
    kind: "interaction",
    month: s.month,
    id: "court-" + s.history.length,
    text: a.name + " · " + a.record,
  });
  return s;
}
export function settleParties(s: CareerState) {
  const a = charter(s);
  if (!a || a.month >= s.month) return;
  a.month = s.month;
  a.actions = 0;
  const faction = partyStats(s)[2];
  a.resources = Math.min(9999, a.resources + 12 + 3 * faction.level);
  const pool = courtPeople(s).filter((p) => !allegiance(s, p));
  if (pool.length) {
    const p = pool[(s.month + s.seed) % pool.length],
      side = 1 + (s.month % 2);
    a.seats[p.id] = side;
    a.record =
      names[side] +
      "新得" +
      p.name +
      "相助。" +
      a.name +
      "本月收到资源 " +
      (12 + 3 * faction.level) +
      " 点。";
  }
}
export function validateParties(s: CareerState) {
  const a = charter(s);
  if (!a) return;
  partiesSchema.parse(a);
  const ids = new Set(s.people.map((p) => p.id));
  if (
    a.month > s.month ||
    a.council > Math.ceil(s.month / 3) ||
    new Set(a.loyal).size !== a.loyal.length ||
    [...Object.keys(a.favor), ...Object.keys(a.seats), ...a.loyal].some(
      (id) => !ids.has(id),
    ) ||
    a.loyal.some((id) => a.seats[id] !== 3) ||
    Object.keys(a.seats).some(
      (id) => (a.seats[id] === 3) !== a.loyal.includes(id),
    )
  )
    throw Error("派系卷宗错误");
}
