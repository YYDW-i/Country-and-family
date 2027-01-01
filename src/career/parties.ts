import { z } from "zod";
import { POSITIONS } from "./catalog";
import {
  courtDirectory,
  militarySeat,
  officeCatalog,
  rankedPost,
  type Seat,
} from "./courtDirectory";
import { commanderBusy } from "./campaign";
export { isCourtAppointee } from "./courtDirectory";
import type { CareerState, CareerPerson } from "./types";

export const planks = ["兴农", "兴学", "强军"] as const;
export type Plank = (typeof planks)[number];
export const partiesSchema = z.strictObject({
  name: z.string().trim().min(1).max(8),
  plank: z.enum(planks),
  loyal: z.array(z.string().min(1).max(80)).max(800),
  appointments: z
    .record(
      z.string().min(1).max(80),
      z.strictObject({
        id: z.string().min(1).max(80),
        since: z.int().positive(),
      }),
    )
    .optional(),
  seats: z.record(z.string().min(1).max(80), z.int().min(0).max(3)),
  favor: z.record(z.string().min(1).max(80), z.int().min(0).max(100)),
  resources: z.int().min(0).max(9999),
  month: z.int().positive(),
  actions: z.int().min(0).max(3),
  council: z.int().min(0),
  record: z.string().max(200),
});
export type Parties = z.infer<typeof partiesSchema>;
export const eligibleLeader = (s: CareerState) =>
  POSITIONS.findIndex((p) => p.id === s.player.positionId) >= 13;
const staff = (s: CareerState) => s.expansion!.government.bureau?.staff ?? [];
export const courtPeople = (s: CareerState) =>
  courtDirectory(s).flatMap((seat) => (seat.person ? [seat.person] : []));
export function courtPost(s: CareerState, p: CareerPerson) {
  const seat = courtDirectory(s).find((x) => x.person?.id === p.id);
  return seat ? rankedPost(seat) : "候补";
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
  const index = s.people.findIndex((x) => x.id === p.id);
  if (index >= 0) return (index + s.seed) % 3;
  const code = [...p.id].reduce((n, c) => n + c.charCodeAt(0), s.seed);
  return code % 5 < 3 ? 0 : (code % 2) + 1;
};
export function partyStats(s: CareerState, seats = courtDirectory(s)) {
  const a = charter(s);
  const byPerson = new Map(seats.map((x) => [x.person?.id, x]));
  const groups: CareerPerson[][] = [[], [], [], []];
  for (const { person } of seats)
    if (person) groups[allegiance(s, person)].push(person);
  return [1, 2, 3].map((id) => {
    const list = groups[id];
    const weight = (p: CareerPerson) => {
      const seat = byPerson.get(p.id)!;
      const ability = militarySeat(seat)
        ? p.abilities.leadership
        : p.abilities.administration;
      const expertise = Math.round(
        (ability + p.abilities.social + p.abilities.insight) / 12,
      );
      return (
        (p.id.startsWith("court-") ? Math.ceil(expertise / 4) : expertise) +
        (p.historical ? 8 : 0) +
        (seat.core ? 8 : 0) +
        (a?.appointments?.[seat.title] ? 12 : 0)
      );
    };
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
export function recruitChance(s: CareerState, seat: Seat) {
  if (!seat.person || favorOf(s, seat.person) < targetOf(s, seat.person))
    return 0;
  if (!militarySeat(seat)) return 100;
  return Math.min(
    100,
    45 +
      Math.floor(s.player.militaryMerit / 2) +
      favorOf(s, seat.person) -
      targetOf(s, seat.person),
  );
}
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
export const patronageCost = 20;
export function proteges(s: CareerState, seats: Seat[]) {
  return seats.flatMap(({ person }) =>
    person &&
    allegiance(s, person) === 3 &&
    !commanderBusy(s, person.id) &&
    !s.expansion!.life.hires.some((h) => h.personId === person.id)
      ? [person]
      : [],
  );
}
export function courtAction(
  state: CareerState,
  kind: "拜访" | "拉拢" | "议政" | "扶植",
  id = "",
  title = "",
) {
  if (!["拜访", "拉拢", "议政", "扶植"].includes(kind))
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
  if (kind === "扶植") {
    const seats = courtDirectory(s);
    const vacancy = seats.find(
      (x) => x.title === title && x.category !== "府属",
    );
    if (!vacancy || vacancy.player || vacancy.person)
      throw Error("本职已有正任或不在官册。");
    if (a.resources < patronageCost) throw Error("扶植须二十点朝堂资源。");
    const p = proteges(s, seats).find((x) => x.id === id);
    if (!p) throw Error("须选本派未出征、未受聘的官员。");
    const appointments = (a.appointments ??= {});
    for (const [post, holder] of Object.entries(appointments))
      if (holder.id === id) delete appointments[post];
    const bureau = s.expansion!.government.bureau;
    if (bureau) {
      bureau.staff = bureau.staff.filter((r) => r.id !== id);
      delete bureau.appointed?.[id];
    }
    appointments[title] = { id, since: s.month };
    a.resources -= patronageCost;
    a.record =
      "奉旨擢" +
      p.name +
      "为" +
      rankedPost(vacancy) +
      "，用朝堂资源 " +
      patronageCost +
      " 点。";
  } else if (kind === "议政") {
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
    const seat = courtDirectory(s).find((x) => x.person?.id === id);
    const p = seat?.person;
    if (!p || allegiance(s, p) === 3) throw Error("该官员已入社或不在任。");
    if (a.actions >= 3 || a.resources < 5)
      throw Error("本月已用完三次交际或朝堂资源不足五点。");
    if (kind === "拉拢") {
      if (favorOf(s, p) < targetOf(s, p)) throw Error("交情尚浅，请先拜访。");
      const chance = recruitChance(s, seat);
      if (chance < 100) s.rng = (Math.imul(s.rng, 1664525) + 1013904223) >>> 0;
      if (chance === 100 || s.rng / 4294967296 < chance / 100) {
        followPatron(s, p.id);
        a.record = p.name + "应邀入社，共议" + a.plank + "。";
      } else {
        a.favor[id] = Math.min(100, favorOf(s, p) + 5);
        a.record =
          p.name +
          "仍在观望，交情增至 " +
          a.favor[id] +
          "。积累军功可提高将领入社机会。";
      }
    } else {
      a.favor[id] = Math.min(
        100,
        favorOf(s, p) + 20 + Math.floor(s.player.abilities.social / 5),
      );
      if (!p.id.startsWith("court-")) {
        p.met = true;
        p.trust = Math.min(100, p.trust + 4);
      }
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
  const seats = courtDirectory(s);
  const faction = partyStats(s, seats)[2];
  a.resources = Math.min(9999, a.resources + 12 + 3 * faction.level);
  const pool = seats.flatMap(({ person }) =>
    person && !allegiance(s, person) ? [person] : [],
  );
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
  const posts = new Set(officeCatalog(s).map((p) => p.title));
  const ids = new Set([
    ...s.people.map((p) => p.id),
    ...Array.from(posts, (post) => "court-" + post),
  ]);
  const awarded = Object.entries(a.appointments ?? {});
  if (
    a.month > s.month ||
    new Set(awarded.map(([, p]) => p.id)).size !== awarded.length ||
    awarded.some(
      ([name, p]) =>
        !posts.has(name) ||
        !a.loyal.includes(p.id) ||
        p.since > s.month ||
        staff(s).some((r) => r.id === p.id),
    ) ||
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
