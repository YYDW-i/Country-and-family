import type { World } from "../core/types";
import { createTraining } from "../systems/training";
import { initEconomy } from "../systems/economy";
import {
  cities,
  cityIndex,
  codes,
  isCapital,
  neighbors,
  states,
  type State,
} from "./atlas";
export interface Front {
  from: string;
  to: string;
}
export type Treaty = "joint" | "truce";
interface Pact {
  a: State;
  b: State;
  kind: Treaty;
  expires: number;
}
export interface Realm {
  version: 1;
  season: number;
  player: State;
  owner: Record<string, State>;
  walls: Record<string, number>;
  gold: Record<State, number>;
  relations: Record<State, number>;
  prestige: number;
  pact?: Pact;
  cooldown: number;
  threat?: Front;
  news: string[];
}
export interface Theater extends Front {
  realm: Realm;
  defending: boolean;
}
export const realmKey = "shanhe-three-kingdoms-262-v1";
export const seasonName = (s: number) =>
  "公元 " + (262 + Math.floor(s / 4)) + " 年 · " + "春夏秋冬"[s % 4];
export const active = (r: Realm, k: State) => r.owner[states[k].capital] === k;
export const holdings = (r: Realm, k: State) =>
  cities.filter((c) => r.owner[c.name] === k);
export const ended = (r: Realm) =>
  !active(r, r.player) || codes.filter((k) => active(r, k)).length === 1;
export const income = (r: Realm, k: State) =>
  active(r, k) ? 100 + holdings(r, k).length * 12 : 0;
export function createRealm(player: State): Realm {
  return {
    version: 1,
    player,
    season: 0,
    owner: Object.fromEntries(cities.map((c) => [c.name, c.nation])),
    walls: Object.fromEntries(
      cities.map((c) => [
        c.name,
        isCapital(c.name) ? 3 : c.landscape === "pass" ? 2 : 1,
      ]),
    ),
    gold: { wei: 1400, shu: 1100, wu: 1300 },
    prestige: 35,
    cooldown: 0,
    relations: {
      wei: 18,
      shu: player === "wu" ? 67 : 24,
      wu: player === "shu" ? 67 : 26,
    },
    news: ["景元三年，魏、蜀、吴鼎立。选择边城出师，或遣使结盟。"],
  };
}
function news(r: Realm, line: string) {
  r.news.unshift(seasonName(r.season) + "　" + line);
  r.news.length = Math.min(r.news.length, 24);
}
export const goodwill = (r: Realm, k: State) =>
  Math.min(100, r.relations[k] + Math.floor(r.prestige / 5));
export function ally(r: Realm, id: State) {
  const p = r.pact;
  return p?.a === id ? p.b : p?.b === id ? p.a : undefined;
}
export function canAttack(r: Realm, from: string, to: string, id = r.player) {
  return (
    !ended(r) &&
    r.owner[from] === id &&
    !!cityIndex.get(to) &&
    r.owner[to] !== id &&
    r.owner[to] !== ally(r, id) &&
    neighbors(from).includes(to)
  );
}
export function attackOptions(r: Realm, id = r.player): Front[] {
  return holdings(r, id).flatMap((c) =>
    neighbors(c.name)
      .filter((to) => canAttack(r, c.name, to, id))
      .map((to) => ({ from: c.name, to })),
  );
}
const canTalk = (r: Realm, k: State) =>
  !ended(r) &&
  !r.pact &&
  !r.threat &&
  k !== r.player &&
  active(r, k) &&
  r.cooldown <= r.season &&
  codes.every((id) => active(r, id));
export const terms = {
  truce: { label: "互不侵犯", need: 40, cost: 120 },
  joint: { label: "合兵共伐", need: 65, cost: 240 },
};
export function offerGift(r: Realm, k: State) {
  if (!canTalk(r, k) || r.gold[r.player] < 120 || goodwill(r, k) >= 100)
    return false;
  r.gold[r.player] -= 120;
  r.gold[k] += 120;
  r.relations[k] = Math.min(100, r.relations[k] + 20);
  news(r, "遣使至" + states[k].title + "，赠金一百二十。");
  return true;
}
export function propose(r: Realm, k: State, kind: Treaty) {
  const t = terms[kind];
  if (!canTalk(r, k) || goodwill(r, k) < t.need || r.gold[r.player] < t.cost)
    return false;
  r.gold[r.player] -= t.cost;
  r.pact = { a: r.player, b: k, kind, expires: r.season + 4 };
  news(r, "与" + states[k].title + "立约四季，" + t.label + "。");
  return true;
}
export function dissolve(r: Realm) {
  const k = ally(r, r.player);
  if (!k || r.threat || ended(r)) return false;
  delete r.pact;
  r.prestige = Math.max(0, r.prestige - 25);
  r.relations[k] = Math.max(0, r.relations[k] - 40);
  r.cooldown = r.season + 2;
  news(r, "毁盟撤使，两季内无法再议盟约。");
  return true;
}
export function fortify(r: Realm, name: string) {
  if (
    ended(r) ||
    r.threat ||
    r.owner[name] !== r.player ||
    r.gold[r.player] < 160 ||
    r.walls[name] >= 5
  )
    return false;
  r.walls[name]++;
  r.gold[r.player] -= 160;
  news(r, name + "加固城防，守军出战时可多支取二百军费。");
  return true;
}
export function strengthAt(r: Realm, name: string) {
  return (
    3 +
    r.walls[name] +
    neighbors(name).filter((c) => r.owner[c] === r.owner[name]).length
  );
}
function capture(r: Realm, from: string, to: string) {
  const winner = r.owner[from],
    loser = r.owner[to];
  r.owner[to] = winner;
  r.walls[to] = 1;
  if (winner === r.player) r.prestige = Math.min(100, r.prestige + 9);
  if (loser === r.player) r.prestige = Math.max(0, r.prestige - 6);
  news(r, states[winner].name + "军自" + from + "攻下" + to + "。");
  if (states[loser].capital === to) {
    for (const c of holdings(r, loser)) r.owner[c.name] = winner;
    r.gold[winner] += Math.floor(r.gold[loser] / 2);
    r.gold[loser] = 0;
    delete r.pact;
    news(
      r,
      states[loser].title +
        "失都，余郡归" +
        states[winner].name +
        "，旧盟解散。",
    );
  }
}
function aiPower(r: Realm, f: Front) {
  return (
    strengthAt(r, f.from) -
    strengthAt(r, f.to) +
    (r.pact?.kind === "joint" && ally(r, r.owner[f.from]) ? 2 : 0)
  );
}
function resolveAI(r: Realm, f: Front) {
  const who = r.owner[f.from];
  const roll =
    (r.season * 5 +
      cities.findIndex((c) => c.name === f.to) * 3 +
      codes.indexOf(who)) %
    7;
  if (aiPower(r, f) + roll >= 5) capture(r, f.from, f.to);
  else {
    r.walls[f.to] = Math.max(0, r.walls[f.to] - 1);
    news(r, states[who].name + "军攻" + f.to + "未克，守军折损城防。");
  }
}
// Resolve at most one incoming attack manually. The remaining rivals fight each
// other, or build up a frontier. A just-acquired player city has one season's grace.
export function endSeason(r: Realm, protectedTown?: string) {
  if (ended(r)) return;
  if (r.threat) {
    resolveAI(r, r.threat);
    delete r.threat;
    if (ended(r)) return;
  }
  for (const k of codes) {
    if (k === r.player || !active(r, k) || ended(r)) continue;
    const choices = attackOptions(r, k).filter(
      (f) =>
        f.to !== protectedTown &&
        (!r.threat ||
          (r.owner[f.to] !== r.player &&
            f.to !== r.threat.from &&
            f.to !== states[r.owner[r.threat.from]].capital)),
    );
    const pick = choices.sort((a, b) => aiPower(r, b) - aiPower(r, a))[0];
    if (!pick || r.gold[k] < 150) {
      const place = holdings(r, k).sort(
        (a, b) => r.walls[a.name] - r.walls[b.name],
      )[0];
      r.walls[place.name] = Math.min(5, r.walls[place.name] + 1);
      news(r, states[k].name + "军固守" + place.name + "。");
      continue;
    }
    r.gold[k] -= 150;
    if (r.owner[pick.to] === r.player) {
      r.threat = pick;
      news(
        r,
        states[k].name + "军从" + pick.from + "进逼" + pick.to + "，请定守策。",
      );
    } else resolveAI(r, pick);
  }
  r.season++;
  for (const k of codes) r.gold[k] = Math.min(99999, r.gold[k] + income(r, k));
  if (r.pact && r.pact.expires <= r.season) {
    delete r.pact;
    r.cooldown = r.season + 1;
    news(r, "盟期已满，各国可再争雄。");
  }
  if (
    r.threat &&
    !canAttack(r, r.threat.from, r.threat.to, r.owner[r.threat.from])
  )
    delete r.threat;
  if (
    !r.pact &&
    codes.every((k) => active(r, k)) &&
    r.season % 6 === 3 &&
    r.cooldown <= r.season
  ) {
    const [a, b] = codes.filter((k) => k !== r.player);
    r.pact = { a, b, kind: "joint", expires: r.season + 3 };
    news(r, states[a].title + "、" + states[b].title + "缔约三季，共伐我国。");
  }
}
export function autoDefend(r: Realm) {
  if (!r.threat || ended(r)) return;
  resolveAI(r, r.threat);
  delete r.threat;
}
export const campaignName = (w: World) =>
  w.theater
    ? w.theater.to + (w.theater.defending ? "守卫战" : "攻夺战")
    : undefined;
function legal(r: Realm, from: string, to: string, defending: boolean) {
  return defending
    ? r.threat?.from === from &&
        r.threat.to === to &&
        r.owner[to] === r.player &&
        canAttack(r, from, to, r.owner[from])
    : !r.threat && canAttack(r, from, to) && r.gold[r.player] >= 200;
}
export function beginBattle(
  r: Realm,
  from: string,
  to: string,
  defending = false,
) {
  if (!legal(r, from, to, defending))
    throw Error("此路不可出兵，请核对军资、敌情与盟约");
  const enemy = r.owner[defending ? from : to];
  const terrain = cityIndex.get(to)!.landscape;
  const board =
    terrain === "pass"
      ? "cangling"
      : terrain === "river"
        ? "linchuan"
        : "dongan";
  const w = createTraining(
    board,
    defending ? "defend" : "capture",
    256,
    "normal",
    undefined,
    defending ? 3 : 14,
  );
  w.theater = { realm: structuredClone(r), from, to, defending };
  w.identity = {
    sheng: states[r.player].title,
    shuo: states[enemy].title,
    command: from + (defending ? "守备" : "行营"),
  };
  const budget = (k: State, defender: boolean) => ({
    money:
      850 +
      (defender ? r.walls[to] * 200 : 0) +
      (ally(r, k) && r.pact?.kind === "joint" ? 400 : 0),
    income: 35 + Math.min(35, holdings(r, k).length * 2),
  });
  initEconomy(w, {
    sheng: budget(r.player, defending),
    shuo: budget(enemy, !defending),
  });
  w.training!.opening = structuredClone(w.economy!.accounts);
  const sites: Record<string, string> = {
    west: defending ? to + "本营" : from + "行营",
    city: defending ? from + "敌营" : to,
    pass: defending ? to + "关" : to + "隘口",
    north: "北粮台",
    south: "南粮台",
  };
  for (const f of w.map.facilities) f.name = sites[f.id] ?? f.name;
  w.events = [
    {
      tick: 0,
      text: seasonName(r.season) + "，" + from + "出兵，兵临" + to + "。",
    },
  ];
  return w;
}
export function finishCampaignBattle(w: World) {
  if (!w.result || !w.theater) throw Error("战役尚未结束");
  checkTheater(w);
  const { realm, from, to, defending } = w.theater;
  const r = structuredClone(realm);
  const victory = w.result.winner === "sheng" && !w.result.draw;
  if (defending) delete r.threat;
  else r.gold[r.player] -= 200;
  if (victory !== defending) capture(r, from, to);
  else
    news(
      r,
      states[r.owner[to]].name + "军守住" + to + "，进攻方退回" + from + "。",
    );
  if (!defending) endSeason(r, to);
  return r;
}
export function checkRealm(r: Realm) {
  const num = (n: number, max = 1000000) =>
    Number.isSafeInteger(n) && n >= 0 && n <= max;
  const bad = () => {
    throw Error("三国舆图存档损坏");
  };
  if (
    !r ||
    r.version !== 1 ||
    !codes.includes(r.player) ||
    !num(r.season) ||
    !num(r.cooldown) ||
    !num(r.prestige, 100) ||
    !Array.isArray(r.news) ||
    r.news.length > 24 ||
    r.news.some((n) => typeof n !== "string" || n.length > 160)
  )
    bad();
  for (const k of codes)
    if (!num(r.gold?.[k]) || !num(r.relations?.[k], 100)) bad();
  for (const c of cities)
    if (
      !codes.includes(r.owner?.[c.name]) ||
      !active(r, r.owner[c.name]) ||
      !num(r.walls?.[c.name], 5)
    )
      bad();
  const p = r.pact;
  if (
    p !== undefined &&
    (!p ||
      !codes.includes(p.a) ||
      !codes.includes(p.b) ||
      p.a === p.b ||
      !codes.every((k) => active(r, k)) ||
      !num(p.expires) ||
      p.expires <= r.season ||
      p.expires > r.season + 4 ||
      !["joint", "truce"].includes(p.kind))
  )
    bad();
  const f = r.threat;
  if (
    f !== undefined &&
    (!f ||
      !cityIndex.has(f.from) ||
      !cityIndex.has(f.to) ||
      r.owner[f.to] !== r.player ||
      !canAttack(r, f.from, f.to, r.owner[f.from]))
  )
    bad();
}
export function checkTheater(w: World) {
  const t = w.theater;
  if (
    !t ||
    !w.training ||
    w.duel ||
    w.longMarch ||
    typeof t.defending !== "boolean" ||
    !cityIndex.has(t.from) ||
    !cityIndex.has(t.to)
  )
    throw Error("世界战役无效");
  checkRealm(t.realm);
  if (
    w.training.victory !== (t.defending ? "defend" : "capture") ||
    !legal(t.realm, t.from, t.to, t.defending)
  )
    throw Error("世界战役与舆图不符");
}
