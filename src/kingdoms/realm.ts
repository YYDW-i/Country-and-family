import type { World } from "../core/types";
import { strength } from "../core/world";
import { returneeCount } from "../systems/rally";
import { applyArmySetup } from "../systems/setup";
import { updateIntelligence } from "../systems/intelligence";
import { postGuard } from "../systems/structures";
import { seatMap, stationForces } from "./seatMap";
import {
  openRolls,
  checkRolls,
  type Rolls,
  fieldSize,
  losses,
  changeGarrison,
  headcount,
  householdQuota,
  battlePool,
  battleBudget,
  national,
  service,
  grow,
  enlist,
  transferTroops,
  availableLevy,
  committed,
} from "./register";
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
  version: 1 | 2;
  rolls: Rolls;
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
  legacy?: boolean;
  /** Held on the battlefield copy until the campaign is settled. */
  levied?: number;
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
  active(r, k) ? national(r, k).income : 0;
export function createRealm(player: State): Realm {
  const owner = Object.fromEntries(cities.map((c) => [c.name, c.nation]));
  return {
    version: 2,
    rolls: openRolls(owner),
    player,
    season: 0,
    owner,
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
    Math.round(headcount(r.rolls.towns[name].guard) / 4000) +
    r.walls[name] +
    neighbors(name).filter((c) => r.owner[c] === r.owner[name]).length
  );
}
function capture(r: Realm, from: string, to: string, survivors: number) {
  const winner = r.owner[from],
    loser = r.owner[to];
  changeGarrison(r, from, to, survivors);
  r.owner[to] = winner;
  r.walls[to] = 1;
  if (winner === r.player) r.prestige = Math.min(100, r.prestige + 9);
  if (loser === r.player) r.prestige = Math.max(0, r.prestige - 6);
  news(r, states[winner].name + "军自" + from + "攻下" + to + "。");
  if (states[loser].capital === to) {
    for (const c of holdings(r, loser)) r.owner[c.name] = winner;
    r.gold[winner] += Math.floor(r.gold[loser] / 2);
    r.gold[loser] = 0;
    r.rolls.field[loser].fill(0);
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
  const field = r.rolls.field[r.owner[f.from]],
    guard = r.rolls.towns[f.to].guard;
  const power = (n: number, a: number[]) =>
    n * (0.48 + service(a).training / 100 + service(a).veteranPercent / 250);
  const ratio =
    power(fieldSize(r, f.from, f.to), field) /
    Math.max(1, power(headcount(guard), guard) * (1 + 0.14 * r.walls[f.to]));
  return (
    Math.min(6, Math.floor(4 * (ratio - 1))) +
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
  const attacking = fieldSize(r, f.from, f.to),
    guard = headcount(r.rolls.towns[f.to].guard);
  if (!attacking) return;
  const won = !guard || aiPower(r, f) + roll >= 5;
  const dead = Math.min(
    attacking - 1,
    Math.ceil(attacking * (won ? 0.09 : 0.21)),
  );
  const fallen = Math.min(guard, Math.ceil(guard * (won ? 0.28 : 0.08)));
  losses(r, f.from, f.to, dead, fallen);
  news(r, f.to + "交战，攻方损失" + dead + "人，守方损失" + fallen + "人。");
  if (won || fallen === guard) capture(r, f.from, f.to, attacking - dead);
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
  // Each AI pays the same levy, population and service costs as the player.
  for (const k of codes) {
    if (k === r.player || !active(r, k)) continue;
    const towns = holdings(r, k).sort(
      (a, b) => availableLevy(r, b.name) - availableLevy(r, a.name),
    );
    const name = towns[0].name;
    const n = Math.min(
      availableLevy(r, name),
      Math.floor(r.gold[k] * 1.4),
      1600,
    );
    if (enlist(r, name, n, k))
      transferTroops(r, name, Math.ceil(n * 0.7), "out", k);
    const border = attackOptions(r, k)
      .map((x) => x.from)
      .sort((a, b) => strengthAt(r, a) - strengthAt(r, b))[0];
    if (
      border &&
      headcount(r.rolls.towns[border].guard) < 4500 &&
      headcount(r.rolls.field[k]) > 5000
    )
      transferTroops(r, border, 1200, "in", k);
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
    // In the opening year Wu and Shu usually look north before attacking one another.
    const priority = (f: Front) =>
      aiPower(r, f) +
      (r.season < 4 && k !== "wei" && r.owner[f.to] === "wei" ? 3 : 0);
    const pick = choices.sort((a, b) => priority(b) - priority(a))[0];
    if (!pick || r.gold[k] < 150 || headcount(r.rolls.field[k]) < 1000) {
      const place = holdings(r, k).sort(
        (a, b) => r.walls[a.name] - r.walls[b.name],
      )[0];
      r.walls[place.name] = Math.min(5, r.walls[place.name] + 1);
      news(r, states[k].name + "军固守" + place.name + "。");
      continue;
    }
    r.gold[k] -= 150;
    if (
      r.owner[pick.to] === r.player &&
      headcount(r.rolls.towns[pick.to].guard) > 0
    ) {
      r.threat = pick;
      news(
        r,
        states[k].name + "军从" + pick.from + "进逼" + pick.to + "，请定守策。",
      );
    } else resolveAI(r, pick);
  }
  r.season++;
  grow(r);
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
  if (
    !cityIndex.has(from) ||
    !cityIndex.has(to) ||
    !headcount(r.rolls.field[r.owner[from]])
  )
    return false;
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
  const w = createTraining(
    "linchuan",
    defending ? "defend" : "capture",
    256,
    "normal",
    undefined,
    defending ? 3 : 14,
  );
  w.map = seatMap(to, defending);
  const theater = { realm: structuredClone(r), from, to, defending };
  stationForces(w);
  for (const side of ["sheng", "shuo"] as const) {
    const pool = battlePool(theater, side);
    const count =
      (side === "sheng") === defending
        ? Math.min(headcount(pool), 80000)
        : fieldSize(r, from, to);
    const troops = w.armies.filter((a) => a.factionId === side);
    const slots = Math.min(troops.length, count);
    w.armies = w.armies.filter(
      (a) => a.factionId !== side || troops.indexOf(a) < slots,
    );
    const result = applyArmySetup(
      w,
      troops.slice(0, slots).map((a, i) => ({
        armyId: a.id,
        troopType: a.cohorts[0].troopType,
        count: Math.floor(count / slots) + (i < count % slots ? 1 : 0),
        ...service(pool),
      })),
    );
    if (!result.ok) throw Error(result.message);
  }
  w.theater = theater;
  if (!defending) {
    const defenders = w.armies.filter((a) => a.factionId === "shuo");
    const gates = w.map.facilities.filter((f) => f.type === "pass");
    // Leave a field reserve and at least one formation in front of the city.
    for (const [i, index] of [2, 1, 4].entries()) {
      if (!defenders[index] || defenders.length < i + 3) continue;
      const guard = defenders[index];
      guard.position = { ...gates[i].position };
      postGuard(w, guard, gates[i]);
    }
  }
  w.identity = {
    sheng: states[r.player].title,
    shuo: states[enemy].title,
    command: defending ? to + "守备" : from + "行营",
  };
  initEconomy(w, {
    sheng: battleBudget(theater, "sheng"),
    shuo: battleBudget(theater, "shuo"),
  });
  w.training!.opening = structuredClone(w.economy!.accounts);
  w.map.facilities.find((f) => f.id === (defending ? "city" : "west"))!.name =
    from + (defending ? "敌营" : "行营");
  w.intelligence = { sheng: {}, shuo: {} };
  updateIntelligence(w);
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
  const attacker = defending ? "shuo" : "sheng",
    defender = defending ? "sheng" : "shuo";
  const alive = (side: "sheng" | "shuo") =>
    w.armies.reduce(
      (n, a) => n + (a.factionId === side ? strength(a) + returneeCount(a) : 0),
      0,
    );
  const dead = (side: "sheng" | "shuo") =>
    Math.max(0, committed(w, side) - alive(side));
  // First settle regular casualties against their original service bands.
  // Only surviving civilians join the youngest band, even if merged in combat.
  const levies = defensiveLevy(w);
  losses(
    r,
    from,
    to,
    dead(attacker),
    dead(defender) - (levies.total - levies.alive),
  );
  const town = r.rolls.towns[to];
  town.people -= levies.total;
  town.drafted += levies.total;
  town.guard[0] += levies.alive;
  news(
    r,
    to +
      "之战，攻方损失" +
      dead(attacker) +
      "人，守方损失" +
      dead(defender) +
      "人。",
  );
  if (levies.total)
    news(
      r,
      to +
        "战时征募百姓 " +
        levies.total +
        " 人，" +
        levies.alive +
        " 人生还归入新兵籍。",
    );
  if (victory !== defending) capture(r, from, to, alive(attacker));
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
    (r.version !== 1 && r.version !== 2) ||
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
  if (r.version === 1) {
    r.rolls = openRolls(r.owner);
    r.version = 2;
  }
  checkRolls(r.rolls);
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
function defensiveLevy(w: World) {
  const t = w.theater!;
  const total = t.levied ?? 0;
  const groups = w.armies.flatMap((a) =>
    a.cohorts.filter((c) => c.cityLevy && a.factionId === "sheng"),
  );
  const alive = groups.reduce((n, c) => n + c.count, 0);
  if (
    !Number.isSafeInteger(total) ||
    total < 0 ||
    total > (t.defending ? householdQuota(t.realm, t.to) : 0) ||
    (total && w.economy?.recruitment === "routed") ||
    groups.some(
      (c) =>
        c.cityLevy !== true ||
        c.battleStartExperience !== 0 ||
        c.count > (c.battleStartCount ?? 0),
    ) ||
    groups.reduce((n, c) => n + (c.battleStartCount ?? 0), 0) !== total ||
    w.armies.some(
      (a) => a.factionId === "shuo" && a.cohorts.some((c) => c.cityLevy),
    ) ||
    alive > total
  )
    throw Error("守城征募与户籍不符");
  return { total, alive };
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
  if (t.realm.version === 1) t.legacy = true;
  checkRealm(t.realm);
  if ((t.legacy && w.map.seat) || (!t.legacy && w.map.seat !== t.to))
    throw Error("战场与城邑不符");
  const levy = defensiveLevy(w);
  if (!t.legacy) {
    for (const side of ["sheng", "shuo"] as const) {
      if (
        committed(w, side) >
          headcount(battlePool(t, side)) +
            (side === "sheng" ? levy.total : 0) ||
        w.armies
          .filter((a) => a.factionId === side)
          .reduce((n, a) => n + strength(a) + returneeCount(a), 0) >
          committed(w, side)
      )
        throw Error("出战兵力超过兵籍");
    }
  }
  if (
    w.training.victory !== (t.defending ? "defend" : "capture") ||
    !legal(t.realm, t.from, t.to, t.defending)
  )
    throw Error("世界战役与舆图不符");
}
