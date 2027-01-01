import { giveLoot } from "./inventory";
import { spendStrength } from "./vitality";
import { followPatron } from "./parties";
import { debit, officeFunds } from "./mandate";
import {
  here,
  worldMonth,
  atlas,
  officeCities,
  travelCities,
  finishPhase,
} from "./journey";
import { pregnancyMonth, marriageAge, dueFor, familyChance } from "./household";
import { setHousehold, settleResidents } from "./household";
import { isStaff, visibleVisitor, validResident } from "./encounters";
import { validateInventory } from "./inventory";
import { eventInOffice, officialStory } from "./authority";
import { heroines, storyWoman, encounterId, hasEncounter } from "./encounters";
import { validateMiniGameSnapshot } from "./minigames";
import { POSITIONS, RANKS } from "./catalog";
import {
  EVENT_TEMPLATES,
  STREET_EVENTS,
  HISTORICAL_PEOPLE,
  eventTemplate,
} from "./eventCatalog";
import type { Ability, CareerState } from "./types";
import type {
  Duty,
  EventTemplate,
  LifeEnding,
  LifeState,
  Relative,
  SpecialtyEffect,
} from "./lifeTypes";
const clamp = (n: number, min = 0, max = 100) =>
  Math.max(min, Math.min(max, n));
const copy = (s: CareerState) => structuredClone(s);
export function getLife(s: CareerState): LifeState {
  const l = (s as unknown as { expansion?: { life?: LifeState } }).expansion
    ?.life;
  if (!l || l.version !== 1) throw new Error("生活卷宗尚未初始化");
  return l;
}
const ext = (s: CareerState) =>
  (s as unknown as { expansion?: Record<string, any> }).expansion ?? {};
const rank = (s: CareerState) =>
  RANKS.find((r) => r.id === s.player.rankId)?.level ?? 0;
const office = (s: CareerState) =>
  POSITIONS.find((p) => p.id === s.player.positionId);
const officeLevel = (s: CareerState) =>
  RANKS.find((r) => r.id === office(s)?.rankId)?.level ?? -1;
export const lifeLocation = (s: CareerState): string => {
  if (s.prologue && s.voyage) {
    const city = here(s);
    return city.id === "capital" ? "京城" : city.name;
  }
  const id = ext(s).government?.locationId;
  if (atlas.some((a) => a.id === id) && id !== "capital") return here(s).name;
  return (
    (
      {
        linchuan: "临川县",
        yongan: "永安县",
        linjiang: "临江县",
        capital: "京城",
        frontier: "边镇",
        "county-linchuan": "临川县",
        "county-yongan": "永安县",
        "county-linjiang": "临江县",
      } as Record<string, string>
    )[id] ??
    (typeof id === "string" &&
    ["临川县", "永安县", "临江县", "京城", "边镇"].includes(id)
      ? id
      : (office(s)?.location ?? "临川县"))
  );
};
function random(s: { rng: number }) {
  s.rng = (Math.imul(s.rng, 1664525) + 1013904223) >>> 0;
  return s.rng / 4294967296;
}
function log(s: CareerState, text: string) {
  s.history.push({
    id: `life-log-${s.month}-${s.history.length}`,
    month: s.month,
    kind: "interaction",
    text,
  });
}
import { clockIn, inSession, checkDuty } from "./workday";
function live(s: CareerState) {
  if (getLife(s).ending) throw new Error("生涯已进入终章，不能继续行动");
  if (ext(s).military?.pending) throw new Error("战役进行中，请先返回战报");
}
function checkSpending(
  s: CareerState,
  ap: number,
  cost = 0,
  emergency = false,
) {
  live(s);
  if (!Number.isSafeInteger(ap) || ap < 0 || s.ap < ap)
    throw new Error("本月时段不足");
  if (ap && inSession(s) && !emergency) throw Error("请先退堂，再安排私事。");
  if (cost < 0 || !Number.isFinite(cost) || s.treasury.household < cost)
    throw new Error("家财不足，不能挪用公款");
}
function spend(s: CareerState, ap: number, cost = 0, emergency = false) {
  checkSpending(s, ap, cost, emergency);
  s.ap -= ap;
  if (ap > 0) spendStrength(s, 5 * ap);
  s.treasury.household -= cost;
}
export function initializeLife(state: CareerState): CareerState {
  if (
    (state as unknown as { expansion?: { life?: LifeState } }).expansion?.life
      ?.version === 1
  )
    return state;
  const s = copy(state);
  const container = ext(s);
  (s as unknown as { expansion: Record<string, unknown> }).expansion =
    container;
  container.version = 1;
  const rest = HISTORICAL_PEOPLE.filter(
    (p) => !["xiao-he", "zhuge-liang"].includes(p.id),
  ).map((p) => p.id);
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(random(s) * (i + 1));
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  container.life = {
    version: 1,
    activeHistoricalIds: ["xiao-he", "zhuge-liang"],
    historicalPoolOrder: ["xiao-he", "zhuge-liang", ...rest],
    hires: [],
    family: [],
    familyHome: lifeLocation(s),
    marriagePreference: "open",
    pregnancyDue: null,
    agesRevised: true,
    childSequence: 0,
    familyLedger: [],
    publicLedger: [],
    events: [],
    settledEventIds: [],
    cooldowns: {},
    minigames: [],
    politicalSupport: 35,
    dynastyStability: 75,
    importantMonths: 0,
    powerful: false,
    turningPoint: false,
    ending: null,
    lastAdvancedMonth: s.month,
    lastFamilyActionMonth: 0,
  } satisfies LifeState;
  const l = getLife(s);
  const old = new Map(s.people.map((p) => [p.id, p]));
  s.people = s.people.filter((p) => !p.historical);
  const names = new Set<string>();
  s.people = s.people.filter((p) => {
    if (names.has(p.name)) return false;
    names.add(p.name);
    return true;
  });
  for (const h of HISTORICAL_PEOPLE) {
    const previous = old.get(h.id),
      active = l.activeHistoricalIds.includes(h.id);
    s.people.push({
      id: h.id,
      name: h.name,
      age: previous?.age ?? 30 + Math.floor(random(s) * 12),
      historical: true,
      prototype: `${h.prototype}；跨时代架空同世，年龄、相遇与关系为虚构。`,
      abilities: { ...h.abilities },
      trust: previous?.trust ?? 30,
      affection: previous?.affection ?? 20,
      personality:
        previous?.personality ?? (h.stance === "法度" ? "守正" : "审慎"),
      stance: h.stance,
      positionId: previous?.positionId ?? `historical-${h.id}-office`,
      location: active
        ? lifeLocation(s)
        : h.duties.some((d) =>
              ["command", "cavalry", "recovery", "training", "morale"].includes(
                d.duty,
              ),
            )
          ? "边镇"
          : "京城",
      availableMonth: active ? s.month : 2147483647,
      met: active,
      specialty: h.specialty,
    });
  }
  const surname = s.player.name.slice(0, 1);
  l.family = [
    {
      id: "father",
      name: `${surname}父`,
      relation: "father",
      age: s.player.age + 27,
      health: 82,
      affection: 65,
      location: l.familyHome,
      alive: true,
      education: null,
      educationMonths: 0,
      adultPersonId: null,
      companionMonth: s.month,
    },
    {
      id: "mother",
      name: `${surname}母`,
      relation: "mother",
      age: s.player.age + 24,
      health: 86,
      affection: 70,
      location: l.familyHome,
      alive: true,
      education: null,
      educationMonths: 0,
      adultPersonId: null,
      companionMonth: s.month,
    },
  ];
  settleResidents(s);
  createEvent(s, "public-ledger", null);
  createEvent(s, "xiao-he-0", null);
  createEvent(s, "street-lights", null);
  createEvent(s, "street-prints", null);
  return s;
}
function createEvent(
  s: CareerState,
  templateId: string,
  followupOf: string | null,
) {
  const l = getLife(s),
    t = eventTemplate(templateId);
  if (!t || !eventEligible(s, t)) return false;
  const id = `event-${s.seed}-${s.month}-${templateId}-${l.events.length}`;
  const seed = Math.floor(random(s) * 4294967296);
  l.events.push({
    id,
    templateId,
    month: s.month,
    deadline: s.month + t.duration,
    seed,
    location: lifeLocation(s),
    personId: t.personId,
    status: "open",
    choiceId: null,
    result: "",
    followupOf,
  });
  l.cooldowns[t.id] = s.month;
  return true;
}
function eventEligible(s: CareerState, t: EventTemplate): boolean {
  const l = getLife(s),
    level = rank(s);
  return (
    eventInOffice(s, t.id) &&
    level >= t.minRank &&
    level <= t.maxRank &&
    (!t.locations.length || t.locations.includes(lifeLocation(s))) &&
    (!t.militaryOnly || Boolean(ext(s).military?.office)) &&
    (!t.personId ||
      s.people.some(
        (p) =>
          p.id === t.personId &&
          p.met &&
          p.location === lifeLocation(s) &&
          p.availableMonth <= s.month,
      )) &&
    (!l.cooldowns[t.id] || s.month - l.cooldowns[t.id] >= t.cooldown) &&
    !l.events.some(
      (e) =>
        e.status === "open" &&
        eventTemplate(e.templateId)?.exclusive === t.exclusive,
    )
  );
}
export function eligibleLifeEvents(s: CareerState) {
  return EVENT_TEMPLATES.filter((t) => eventEligible(s, t));
}
export function openLifeEvent(state: CareerState, eventId: string) {
  if (!getLife(state).events.some((e) => e.id === eventId))
    throw new Error("事件实例不存在");
  const s = copy(state);
  s.ui.panel = "events";
  s.ui.draft.taskId = eventId;
  return s;
}
export function previewLifeChoice(
  s: CareerState,
  eventId: string,
  choiceId: string,
) {
  const e = getLife(s).events.find((e) => e.id === eventId),
    t = e && eventTemplate(e.templateId),
    c = t?.choices.find((c) => c.id === choiceId);
  if (!e || !c) throw new Error("事件选项不存在");
  const duty = officialStory(t!.id);
  let canAfford = true,
    reason = "";
  try {
    checkedLifeChoice(s, eventId, choiceId);
  } catch (error) {
    reason = error instanceof Error ? error.message : "暂不可办理";
    canAfford = false;
  }
  return {
    choice: c,
    duty,
    reason,
    apAfter: s.ap - (duty ? 0 : 1),
    householdAfter: s.treasury.household - c.household,
    publicAfter: officeFunds(s) - c.publicCost,
    canAfford,
    risk: c.risk,
  };
}
function publicAccount(s: CareerState): "county" | "national" {
  return ext(s).government?.officeLocationId === "capital" ||
    office(s)?.location === "京城"
    ? "national"
    : "county";
}
function publicAvailable(s: CareerState, cost: number, minRank: number) {
  const p = office(s),
    g = ext(s).government,
    account = publicAccount(s);
  if (!p || officeLevel(s) < minRank || rank(s) < minRank)
    throw new Error("当前职位、品秩没有该项支出权限");
  if (g && g.locationId !== g.officeLocationId)
    throw new Error("不在实际任所地点，不能在旅行中签批公款");
  const reserved =
    s.budget.relief + s.budget.works + s.budget.security + s.budget.school;
  if (cost + reserved > officeFunds(s)) throw new Error("公库余额不足");
  return account;
}
function checkedLifeChoice(s: CareerState, eventId: string, choiceId: string) {
  const event = getLife(s).events.find((e) => e.id === eventId),
    t = event && eventTemplate(event.templateId),
    c = t?.choices.find((c) => c.id === choiceId);
  if (!event || !t || !c) throw new Error("事件或选项不存在");
  if (!eventInOffice(s, t.id)) throw Error("此事不属现职权限");
  if (event.status !== "open" || event.deadline < s.month)
    throw new Error("事件已截止，不能重复办理");
  if (rank(s) < c.minRank) throw new Error("当前品秩没有此项权限");
  const account = c.publicCost
    ? publicAvailable(s, c.publicCost, c.minRank)
    : publicAccount(s);
  const duty = officialStory(t.id);
  if (duty) checkDuty(s);
  checkSpending(s, duty ? 0 : 1, c.household);
  return { t, c, account, duty };
}
export function resolveLifeEvent(
  state: CareerState,
  eventId: string,
  choiceId: string,
): CareerState {
  const life = getLife(state);
  if (life.settledEventIds.includes(eventId)) return state;
  const { t, c, account, duty } = checkedLifeChoice(state, eventId, choiceId);
  const s = copy(state),
    l = getLife(s),
    e = l.events.find((e) => e.id === eventId)!;
  if (duty) {
    clockIn(s);
    if (
      s.player.positionId &&
      s.expansion!.government?.bureau?.audience?.ids.includes(eventId)
    ) {
      s.player.completedTasks++;
      s.player.abilities.administration = clamp(
        s.player.abilities.administration + 1,
      );
      s.history.push({
        id: "audience-" + eventId,
        kind: "task",
        month: s.month,
        text: "接见办结 · " + t.title,
      });
    }
  }
  spend(s, duty ? 0 : 1, c.household, Boolean(t.urgent));
  if (duty) spendStrength(s, 4);
  if (
    !duty &&
    (t.category === "民生" || (c.effect.county?.livelihood ?? 0) > 0)
  )
    s.player.completedTasks++;
  if (c.publicCost) debit(s, c.publicCost);
  if (c.publicCost) {
    l.publicLedger.push({
      eventId,
      month: s.month,
      officeId: s.player.positionId!,
      amount: c.publicCost,
      account,
    });
    const gov = ext(s).government;
    if (gov?.counties?.[gov.activeCountyId] && account === "county")
      gov.counties[gov.activeCountyId].treasury = s.treasury.county;
    if (gov?.nationalBudget && account === "national")
      gov.nationalBudget.spent += c.publicCost;
  }
  const g = l.minigames.find(
    (g) =>
      g.eventInstanceId === eventId &&
      (g.status === "completed" || g.status === "delegated"),
  );
  const bonus = g ? (0.2 * g.score) / 100 : 0;
  const effect = c.effect;
  s.player.merit += Math.floor(Math.max(0, (effect.merit ?? 0) * (1 + bonus)));
  s.player.trust = clamp(s.player.trust + (effect.trust ?? 0));
  s.player.health = clamp(s.player.health + (effect.health ?? 0));
  s.player.stress = clamp(s.player.stress + (effect.stress ?? 0));
  l.politicalSupport = clamp(l.politicalSupport + (effect.support ?? 0));
  l.dynastyStability = clamp(l.dynastyStability + (effect.stability ?? 0));
  s.treasury.household = Math.max(
    0,
    s.treasury.household + (effect.household ?? 0),
  );
  if (effect.county)
    for (const key of Object.keys(
      effect.county,
    ) as (keyof CareerState["county"])[])
      s.county[key] = clamp(s.county[key] + (effect.county[key] ?? 0));
  if (c.id === "fund" && t.category === "家庭") {
    if (t.id === "public-ill-parent") {
      const parent = l.family
        .filter(
          (r) =>
            r.alive && (r.relation === "father" || r.relation === "mother"),
        )
        .sort((a, b) => a.health - b.health)[0];
      if (parent) {
        parent.health = clamp(parent.health + 12);
        parent.affection = clamp(parent.affection + 5);
        parent.companionMonth = s.month;
      }
    }
    if (t.id === "public-reunion")
      for (const r of l.family.filter((r) => r.alive)) {
        r.affection = clamp(r.affection + 5);
        r.companionMonth = s.month;
      }
    if (t.id === "public-child-study")
      for (const r of l.family.filter(
        (r) => r.alive && r.relation === "child" && r.age < 18,
      ))
        r.affection = clamp(r.affection + 5);
  }
  if (e.personId) {
    const p = s.people.find((p) => p.id === e.personId);
    if (p) {
      p.affection = clamp(p.affection + (effect.relationship ?? 0));
      p.trust = clamp(p.trust + Math.trunc((effect.relationship ?? 0) / 2));
      if (choiceId === "disagree") {
        const hire = l.hires.find((h) => h.personId === p.id);
        if (hire) {
          hire.opinionConflicts++;
          if (hire.opinionConflicts >= 2) {
            l.hires = l.hires.filter((h) => h !== hire);
            p.positionId = null;
            log(s, `${p.name}因持续意见分歧辞去受聘职责，双方保留书面意见。`);
          }
        }
      }
    }
  }
  const gov = ext(s).government;
  if (gov?.counties?.[gov.activeCountyId])
    gov.counties[gov.activeCountyId].indicators = { ...s.county };
  e.status = "resolved";
  e.choiceId = choiceId;
  const extra =
    Math.floor((effect.merit ?? 0) * (1 + bonus)) - (effect.merit ?? 0);
  e.result =
    c.outcome + (g && extra > 0 ? " 亲办另获 " + extra + " 点功绩。" : "");
  if (g && g.status === "completed" && g.score > 0) {
    s.player.abilities.social = clamp(s.player.abilities.social + 1);
    e.result += " 交际 +1。";
  }
  if (e.seed % 4 === 0 || (g?.status === "completed" && g.score >= 60))
    e.result += " 获得「" + giveLoot(s, e.seed + s.month) + "」，已入背包。";
  l.settledEventIds.push(e.id);
  if (c.followup && !createEvent(s, c.followup, e.id))
    e.result +=
      " 后续事项尚不具备所需权限、地点、人物或时间条件，待资格条件齐备后再议。";
  log(s, `${t.title}：${e.result}`);
  updatePower(s);
  return s;
}
export function hireCapacity(
  s: CareerState,
  role: "adviser" | "general" = "adviser",
) {
  if (role === "general") {
    const m = ext(s).military?.office;
    return m?.role === "command" ? Math.min(5, 1 + Math.floor(m.level / 4)) : 0;
  }
  return officeLevel(s) < 5
    ? 0
    : officeLevel(s) >= 13
      ? 5
      : officeLevel(s) >= 9
        ? 3
        : 2;
}
export function hirePerson(
  state: CareerState,
  personId: string,
  role: "adviser" | "general" = "adviser",
  term = 12,
): CareerState {
  if (
    !["adviser", "general"].includes(role) ||
    !Number.isSafeInteger(term) ||
    term < 3 ||
    term > 24
  )
    throw new Error("聘期须为3至24个月，职责类别须合法");
  const l = getLife(state),
    p = state.people.find((p) => p.id === personId);
  if (isStaff(state, personId))
    throw new Error("此人已入衙任职，须先清退才能另行聘任。");
  if (
    !p ||
    !p.met ||
    p.availableMonth > state.month ||
    p.location !== lifeLocation(state)
  )
    throw new Error("尚未相识或不在当前地点");
  if (
    !hireCapacity(state, role) ||
    l.hires.filter((h) => h.role === role).length >= hireCapacity(state, role)
  )
    throw new Error("当前职位无聘任授权或名额已满，文职至少须为县令");
  if (l.hires.some((h) => h.personId === personId))
    throw new Error("已经聘任此人");
  if (
    p.positionId &&
    (!p.positionId.startsWith("historical-") ||
      state.month - p.availableMonth < 12)
  )
    throw new Error("对方仍有现职任期，不能因私交背离现职");
  if (p.trust < 55 || p.affection < 40 || state.player.discipline >= 3)
    throw new Error("对方尚未同意，关系、信任或合规记录不足");
  const wage = p.historical ? 6 : 3;
  if (state.treasury.household < wage * 3)
    throw new Error("须预留至少三个月家财预算");
  const s = copy(state);
  spend(s, inSession(s) ? 0 : 1, wage);
  const n = s.people.find((n) => n.id === p.id)!;
  followPatron(s, personId);
  n.positionId = `player-${role}`;
  getLife(s).hires.push({
    personId,
    role,
    since: s.month,
    until: s.month + term,
    wage,
    consent: true,
    primary: null,
    secondary: null,
    opinionConflicts: 0,
  });
  log(s, `${p.name}同意受聘${term}月，月酬${wage}两；职责尚待正式分派。`);
  return s;
}
export function dismissPerson(state: CareerState, personId: string) {
  const s = copy(state),
    l = getLife(s),
    hire = l.hires.find((h) => h.personId === personId);
  if (!hire) throw new Error("此人没有受聘职责");
  live(s);
  l.hires = l.hires.filter((h) => h !== hire);
  const p = s.people.find((p) => p.id === personId)!;
  p.positionId = null;
  p.affection = clamp(p.affection - 3);
  log(s, `解除${p.name}受聘职责，保留原有共事履历。`);
  return s;
}
const militaryDuties: Duty[] = [
  "command",
  "cavalry",
  "readiness",
  "recovery",
  "training",
  "morale",
  "supply",
];
export function canAssignDuty(
  s: CareerState,
  role: "adviser" | "general",
  d: Duty,
) {
  return militaryDuties.includes(d)
    ? role === "general" && s.expansion?.military?.office?.role === "command"
    : role === "adviser" && !!s.player.positionId;
}
export function assignDuty(
  state: CareerState,
  personId: string,
  primary: Duty | null,
  secondary: Duty | null = null,
) {
  const s = copy(state),
    l = getLife(s),
    hire = l.hires.find((h) => h.personId === personId);
  live(s);
  if (!hire) throw new Error("须先合法聘任再分派职责");
  const template = HISTORICAL_PEOPLE.find((h) => h.id === personId);
  const allowed = template?.duties.map((d) => d.duty) ?? [
    "administration",
    "supervision",
  ];
  if (
    (primary && !allowed.includes(primary)) ||
    (secondary && !allowed.includes(secondary)) ||
    (primary === secondary && primary !== null)
  )
    throw new Error("该人物不具此项特长职责，主副职责不可重复");
  if (personId === "zhuge-liang" && primary && secondary)
    throw new Error("综理政务与军务顾问特长须择一职责");
  if ([primary, secondary].some((d) => d && !canAssignDuty(s, hire.role, d)))
    throw Error("须凭当前任书分派职责，军务特长须有合法军职与将领职责");
  if (primary || secondary) followPatron(s, personId);
  hire.primary = primary;
  hire.secondary = secondary;
  log(
    s,
    `分派受聘职责：主${primary ?? "未定"}，副${secondary ?? "无"}；同类效果取最高。`,
  );
  return s;
}
function specialtyKey(id: string, duty: Duty): string {
  const keys: Record<string, Partial<Record<Duty, string>>> = {
    "guan-zhong": { finance: "financeEfficiency" },
    "xiao-he": { finance: "ledgerRiskReduction", supply: "supplyEfficiency" },
    "zhuge-liang": {
      administration: "delegationCompletion",
      readiness: "readinessEfficiency",
    },
    "fan-zhongyan": {
      livelihood: "livelihoodEfficiency",
      readiness: "frontierAppraisal",
    },
    "wang-anshi": { reform: "reformEfficiency" },
    "zhang-juzheng": {
      supervision: "reviewCostReduction",
      administration: "oversightEfficiency",
    },
    "di-renjie": { justice: "evidenceAccuracy" },
    "han-xin": { command: "initialOrganization" },
    "huo-qubing": { cavalry: "cavalryTraining" },
    "wei-qing": { readiness: "readinessCompletion" },
    "yue-fei": { recovery: "organizationRecovery" },
    "qi-jiguang": { training: "recruitTraining" },
    "li-jing": { readiness: "preparationCostReduction" },
    "guo-ziyi": { morale: "moraleRecovery" },
  };
  return keys[id]?.[duty] ?? duty;
}
export function specialtyEffects(
  s: CareerState,
  duty: Duty,
): SpecialtyEffect[] {
  const values: SpecialtyEffect[] = [];
  const l = ext(s).life as LifeState | undefined;
  if (!l) return values;
  for (const h of l.hires) {
    if (
      !h.consent ||
      h.until <= s.month ||
      (h.primary !== duty && h.secondary !== duty) ||
      !hireCapacity(s, h.role)
    )
      continue;
    const def = HISTORICAL_PEOPLE.find((p) => p.id === h.personId)?.duties.find(
      (d) => d.duty === duty,
    );
    if (!def) continue;
    if (
      h.personId === "fan-zhongyan" &&
      duty === "readiness" &&
      lifeLocation(s) !== "边镇"
    )
      continue;
    if (!canAssignDuty(s, h.role, duty)) continue;
    values.push({
      effect: specialtyKey(h.personId, duty),
      duty,
      value: Math.min(20, def.value * (h.primary === duty ? 1 : 0.5)),
      unit: def.unit,
      personId: h.personId,
      secondary: h.primary !== duty,
    });
  }
  return values
    .sort((a, b) => b.value - a.value)
    .filter((e, i, a) => a.findIndex((x) => x.effect === e.effect) === i);
}
export function interactLifePerson(
  state: CareerState,
  personId: string,
  kind: "learn" | "work" | "visit" | "debate",
) {
  if (!["learn", "work", "visit", "debate"].includes(kind))
    throw new Error("互动选项无效");
  const p = state.people.find((p) => p.id === personId);
  if (
    !p ||
    p.availableMonth > state.month ||
    p.location !== lifeLocation(state) ||
    (p.historical && !getLife(state).activeHistoricalIds.includes(p.id))
  )
    throw new Error("此人尚未登场或不在此地");
  const s = copy(state);
  spend(s, 1);
  const n = s.people.find((x) => x.id === p.id)!;
  n.met = true;
  n.affection = clamp(
    n.affection + (kind === "visit" ? 8 : kind === "debate" ? -2 : 4),
  );
  n.trust = clamp(n.trust + (kind === "work" ? 5 : 3));
  if (kind === "learn") {
    const best = (Object.keys(n.abilities) as Ability[]).sort(
      (a, b) => n.abilities[b] - n.abilities[a],
    )[0];
    s.player.abilities[best] = clamp(
      s.player.abilities[best] +
        (n.abilities[best] > s.player.abilities[best] ? 3 : 1),
    );
  }
  if (kind === "work") {
    s.player.abilities.administration = clamp(
      s.player.abilities.administration + 1,
    );
    s.player.trust = clamp(s.player.trust + 1);
  }
  if (kind === "debate") {
    getLife(s).politicalSupport = clamp(getLife(s).politicalSupport + 1);
    const h = getLife(s).hires.find((h) => h.personId === personId);
    if (h && ++h.opinionConflicts >= 2) {
      getLife(s).hires = getLife(s).hires.filter((x) => x !== h);
      n.positionId = null;
      log(s, `${p.name}保留异议，决定结束聘任。`);
    }
  }
  log(
    s,
    `${kind === "learn" ? "请教" : kind === "work" ? "共事" : kind === "debate" ? "商议分歧" : "探访"}${p.name}：交换近况与意见，关系已记入卷宗。`,
  );
  return s;
}
export type FamilyAction =
  | "visit"
  | "care"
  | "leave"
  | "marry"
  | "plan-child"
  | "divorce"
  | "outing"
  | "unmarried"
  | "open-marriage"
  | "literature"
  | "military"
  | "commerce";
export function localEncounter(s: CareerState) {
  if (
    getLife(s).ending ||
    (s.prologue
      ? s.voyage?.metThisMonth
      : s.history.some(
          (h) => h.month === s.month && h.id.startsWith("encounter-"),
        ))
  )
    return;
  const location = lifeLocation(s);
  const present = s.people.filter(
    (p) =>
      visibleVisitor(s, p, location) &&
      !getLife(s).family.some(
        (r) => r.adultPersonId === p.id && r.relation !== "spouse",
      ),
  );
  const local = [
    ...heroines.filter((h) =>
      present.some((p) => p.id === h.id && storyWoman(p)),
    ),
    ...present
      .filter((p) => p.id.startsWith("resident-"))
      .flatMap((p) => {
        const h = storyWoman(p);
        return h ? [h] : [];
      }),
  ];
  // 老卷宗可能已有配偶，优先补上她本人的相逢剧情。
  const spouse = spouseCharacter(s);
  if (spouse && !hasEncounter(s, spouse.id))
    return local.find((h) => h.id === spouse.id);
  for (let i = 0; i < local.length; i++) {
    const h = local[(worldMonth(s) - 1 + i) % local.length];
    if (!hasEncounter(s, h.id)) return h;
  }
}
export function playEncounter(state: CareerState, id: string, choice: 0 | 1) {
  live(state);
  const h = localEncounter(state);
  if (!h || h.id !== id || ![0, 1].includes(choice))
    throw Error("此地此月没有这段相逢");
  const s = copy(state),
    p = s.people.find((p) => p.id === h.id)!;
  spend(s, 1);
  p.met = true;
  p.affection = clamp(p.affection + (choice === 1 ? 10 : 4));
  p.trust = clamp(p.trust + (choice === 0 ? 8 : 3));
  s.history.push({
    id: encounterId(p.id),
    month: s.month,
    kind: "interaction",
    text: `【${h.title}】${s.prologue ? here(s).name : lifeLocation(s)}遇见${p.name}，${h.choices[choice]}。${choice === 0 ? "她记住了这次援手。" : "两人约好改日再聚。"}`,
  });
  if (s.prologue && s.voyage) s.voyage.metThisMonth = true;
  return s;
}
export function marriageCandidates(s: CareerState) {
  return s.people.filter(
    (p) =>
      storyWoman(p) &&
      hasEncounter(s, p.id) &&
      p.met &&
      marriageAge(s, p.age) &&
      !isStaff(s, p.id) &&
      !getLife(s).hires.some((h) => h.personId === p.id) &&
      p.availableMonth <= s.month &&
      p.location === lifeLocation(s) &&
      !getLife(s).family.some((r) => r.adultPersonId === p.id),
  );
}
function spouseCharacter(s: CareerState) {
  const r = getLife(s).family.find((r) => r.alive && r.relation === "spouse");
  const p = s.people.find((p) => p.id === r?.adultPersonId);
  return r &&
    p &&
    p.age >= 18 &&
    r.age >= 18 &&
    s.player.age >= 18 &&
    storyWoman(p) &&
    p.name === r.name
    ? p
    : undefined;
}
export function storySpouse(s: CareerState) {
  const p = spouseCharacter(s);
  return !!p && hasEncounter(s, p.id);
}
export function familyAction(
  state: CareerState,
  kind: FamilyAction,
  targetId?: string,
): CareerState {
  if (
    ![
      "visit",
      "care",
      "leave",
      "marry",
      "plan-child",
      "divorce",
      "outing",
      "unmarried",
      "open-marriage",
      "literature",
      "military",
      "commerce",
    ].includes(kind)
  )
    throw new Error("家庭行动选项无效");
  const s = copy(state),
    l = getLife(s);
  live(s);
  if (kind === "unmarried" || kind === "open-marriage") {
    if (
      l.family.some((r) => r.relation === "spouse" && r.alive) &&
      kind === "unmarried"
    )
      throw new Error("已有伴侣，须尊重既有婚姻意愿");
    l.marriagePreference = kind === "unmarried" ? "unmarried" : "open";
    log(
      s,
      kind === "unmarried"
        ? "选择不婚，仍可陪伴长辈、经营自己的生涯。"
        : "愿意考虑婚姻，仍以双方意愿为前提。",
    );
    return s;
  }
  if (kind === "marry") {
    const p = marriageCandidates(s).find((p) => p.id === targetId);
    if (
      l.marriagePreference === "unmarried" ||
      l.family.filter((r) => r.relation === "spouse" && r.alive).length >= 3
    )
      throw new Error("当前没有双方同意的婚姻安排");
    if (!p || p.affection < 65 || p.trust < 45)
      throw new Error("须先在本地剧情中结识成年女性，建立信任与好感");
    spend(s, 1, 8);
    l.family.push({
      id: `spouse-${p.id}`,
      name: p.name,
      relation: "spouse",
      age: p.age,
      health: 95,
      affection: p.affection,
      location: l.familyHome,
      alive: true,
      education: null,
      educationMonths: 0,
      adultPersonId: p.id,
      companionMonth: s.month,
    });
    p.location = l.familyHome;
    log(s, `与${p.name}商定成婚，婚仪支出8两，尊重双方意愿。`);
    return s;
  }
  const r = l.family.find(
    (r) =>
      r.alive &&
      (targetId
        ? r.id === targetId
        : kind === "plan-child" && r.relation === "spouse"),
  );
  if (!r) throw new Error("亲属不存在或已故");
  if (kind === "plan-child" || kind === "divorce" || kind === "outing") {
    if (r.relation !== "spouse" || !atHome(s))
      throw Error("请回自宅与伴侣商议。");
    const partner = s.people.find((x) => x.id === r.adultPersonId);
    if (kind === "divorce") {
      if (dueFor(s, r.id)) throw Error("伴侣待产，暂缓和离。");
      spend(s, 1);
      l.family = l.family.filter((x) => x.id !== r.id);
      if (partner) {
        partner.affection = 25;
        partner.trust = 30;
      }
      log(s, "与" + r.name + "各立和离书，孩子仍在童安居生活。");
      return s;
    }
    if (kind === "outing") {
      spend(s, 1, 2);
      r.affection = clamp(r.affection + 12);
      r.health = clamp(r.health + 4);
      r.companionMonth = s.month;
      s.player.stress = clamp(s.player.stress - 10);
      log(
        s,
        "【游园】与" +
          r.name +
          "携手放纸鸢，在桥边分食一包糖栗。亲情 +12，体力 +10。",
      );
      return s;
    }
    if (
      !partner ||
      !storyWoman(partner) ||
      partner.name !== r.name ||
      partner.age < 18 ||
      r.age < 18 ||
      s.player.age < 18
    )
      throw Error("须为成年伴侣。");
    spend(s, 1);
    r.affection = clamp(r.affection + 5);
    r.companionMonth = s.month;
    if (dueFor(s, r.id)) {
      log(s, "【月下】你陪" + r.name + "坐在花架下，商量给孩子取个什么名字。");
    } else if (random(s) * 100 < familyChance(s, r.age)) {
      if (!l.pregnancyDue) {
        l.motherId = r.id;
        l.pregnancyDue = s.month + 9;
      } else (l.expecting ??= []).push({ id: r.id, due: s.month + 9 });
      log(
        s,
        "【有喜】月光落在窗纸上，" +
          r.name +
          "轻声道，家里怕是要添一双筷子了。医者来报喜脉，约九个月后临盆。",
      );
    } else
      log(
        s,
        "【月下】和" +
          r.name +
          "凭栏赏花，谈起初见时的光景。虽未有喜，情谊更深。",
      );
    return s;
  }
  if (["literature", "military", "commerce"].includes(kind)) {
    if (r.relation !== "child" || r.age >= 18)
      throw new Error("只有未成年子女可安排教养");
    spend(s, 1, 3);
    r.education = kind as Relative["education"];
    r.affection = clamp(r.affection + 3);
    log(
      s,
      `与${r.name}商量教养方向：${kind === "literature" ? "文读" : kind === "military" ? "武艺" : "经商"}，月度教育另支3两。`,
    );
    return s;
  }
  const cost = kind === "care" ? 5 : kind === "leave" ? 8 : 0;
  spend(s, 1, cost);
  r.affection = clamp(r.affection + (kind === "care" ? 5 : 10));
  r.health = clamp(
    r.health + (kind === "care" ? 12 : kind === "leave" ? 8 : 2),
  );
  r.companionMonth = s.month;
  l.lastFamilyActionMonth = s.month;
  s.player.stress = clamp(s.player.stress - 6);
  if (kind === "leave") s.player.trust = clamp(s.player.trust - 1);
  log(
    s,
    `${kind === "care" ? "请医照料" : kind === "leave" ? "请假探亲" : atHome(s) ? "陪伴" : "寄家书给"}${r.name}，支家财${cost}两，亲情与近况留档。`,
  );
  return s;
}
/** 兼容旧调用，统一经过地图搬家的费用和校验。 */
export function relocateFamily(state: CareerState, mode: "together") {
  if (mode !== "together") throw Error("请在地图选择新居");
  return atHome(state) ? state : moveHome(state, here(state).id);
}
function importantOffice(s: CareerState): boolean {
  const m = ext(s).military?.office;
  return (
    officeLevel(s) >= 15 || Boolean(m && m.role === "command" && m.level >= 15)
  );
}
function updatePower(s: CareerState) {
  const l = getLife(s),
    p = office(s);
  l.powerful = Boolean(
    importantOffice(s) &&
    rank(s) >= 15 &&
    l.importantMonths >= 12 &&
    l.politicalSupport >= 65 &&
    s.player.trust >= 60 &&
    s.player.discipline < 3 &&
    (s.player.merit >= 60 || s.player.militaryMerit >= 60),
  );
  l.turningPoint = l.powerful && l.dynastyStability <= 45;
}
export function endingOptions(s: CareerState): LifeEnding["kind"][] {
  const l = getLife(s),
    options: LifeEnding["kind"][] = ["retired"];
  if (l.ending) return [];
  const p = office(s),
    power = Boolean(
      importantOffice(s) &&
      rank(s) >= 15 &&
      l.importantMonths >= 12 &&
      l.politicalSupport >= 65 &&
      s.player.trust >= 60 &&
      s.player.discipline < 3 &&
      (s.player.merit >= 60 || s.player.militaryMerit >= 60),
    );
  if (power && l.dynastyStability <= 45)
    options.push("new-dynasty", "loyalist");
  if (s.player.discipline >= 8 && s.player.trust < 20) options.push("fallen");
  if (s.player.health <= 0 || s.player.age >= 85) options.push("natural");
  return options;
}
export function chooseEnding(
  state: CareerState,
  kind: LifeEnding["kind"],
  dynasty = "",
  era = "",
): CareerState {
  if (getLife(state).ending) return state;
  if (!endingOptions(state).includes(kind))
    throw new Error("实际职权、重要履历、政治支持或王朝局势尚不满足此结局");
  if (
    kind === "new-dynasty" &&
    (!/^[\p{Script=Han}A-Za-z]{1,8}$/u.test(dynasty) ||
      !/^[\p{Script=Han}A-Za-z]{1,8}$/u.test(era))
  )
    throw new Error("国号与年号须为1至8字");
  const s = copy(state),
    l = getLife(s),
    titles = {
      "new-dynasty": "新朝肇建",
      loyalist: "山河尽忠",
      retired: "归田长卷",
      fallen: "风雨失势",
      natural: "一代终老",
    };
  l.ending = {
    kind,
    month: s.month,
    dynasty: kind === "new-dynasty" ? dynasty : "大晟",
    era: kind === "new-dynasty" ? era : "景和",
    title: titles[kind],
    paragraphs: [
      `${s.player.name}自二十岁入仕，至${s.player.age}岁，历${s.month}月。${kind === "new-dynasty" ? `定国号${dynasty}，建元${era}，此处为建国终章。` : kind === "loyalist" ? "在王朝风雨中守其职责，以一身承担最后的旧朝责任。" : kind === "retired" ? "交还印信，归家安居，往后岁月留给自己与所爱之人。" : kind === "fallen" ? "因处分与信任崩解离开权位，卷宗仍保留功过。" : "一代人生终了，不开启子女接续。"}`,
      `生涯：${
        s.history
          .filter((h) => h.kind === "appointment")
          .map((h) => h.text)
          .slice(-8)
          .join("；") || "由县署案牍起步"
      }。政绩${Math.round(s.player.merit)}，完成公务${s.player.completedTasks}件，重要职务履历${l.importantMonths}月。`,
      `家庭：${l.family.map((r) => `${r.name}（${r.alive ? `${r.age}岁，情谊${r.affection}` : "已故"}）`).join("、")}。家财${Math.round(s.treasury.household)}两。`,
      `地方：民生${s.county.livelihood}，治安${s.county.security}，河工${s.county.waterworks}，教育${s.county.education}；军功${s.player.militaryMerit}，政治支持${Math.round(l.politicalSupport)}，王朝稳定${Math.round(l.dynastyStability)}。`,
    ],
  };
  s.ui.panel = "ending";
  log(s, `生涯终章：${titles[kind]}`);
  return s;
}
export function continueCareer(state: CareerState) {
  const s = copy(state);
  live(s);
  const l = getLife(s);
  l.dynastyStability = clamp(l.dynastyStability + 8);
  l.turningPoint = false;
  log(s, "朝议决定继续履职，优先稳定民生，保留往后的生涯选择。");
  return s;
}
export function advanceLifeMonth(state: CareerState): CareerState {
  const old = getLife(state);
  if (old.ending || old.lastAdvancedMonth >= state.month) return state;
  const s = copy(state),
    l = getLife(s),
    elapsed = s.month - l.lastAdvancedMonth;
  for (let month = l.lastAdvancedMonth + 1; month <= s.month; month++) {
    const alive = l.family.filter((r) => r.alive);
    let cost =
      alive.length +
      (atHome(s) ? 0 : alive.length * 2) +
      alive.filter((r) => r.relation === "child" && r.education && r.age < 18)
        .length *
        3;
    for (const h of [...l.hires]) {
      const person = s.people.find((p) => p.id === h.personId)!;
      if (
        h.until <= month ||
        s.treasury.household < cost + h.wage ||
        !hireCapacity(s, h.role)
      ) {
        l.hires = l.hires.filter((x) => x !== h);
        person.positionId = null;
        log(
          s,
          `${person.name}因${h.until <= month ? "聘期届满" : s.treasury.household < cost + h.wage ? "无法续付酬金" : "职责授权变更"}离任。`,
        );
      } else cost += h.wage;
    }
    const paid = Math.min(Math.max(0, s.treasury.household), cost);
    s.treasury.household -= paid;
    l.familyLedger.push({
      month,
      cost: paid,
      description: `赡养、异地食宿、子女教育与聘金，应支${cost}两${paid < cost ? "；家财不足，家人健康与关系受影响" : ""}`,
    });
    for (const r of alive) {
      if ((month - 1 + (s.voyage?.elapsed ?? 0)) % 12 === 0) r.age++;
      const distant = month - r.companionMonth > 6;
      const loss =
        (r.age >= 65 ? 1 : 0) + (paid < cost ? 2 : 0) + (r.health < 35 ? 1 : 0);
      r.health = clamp(r.health - loss);
      if (distant) r.affection = clamp(r.affection - 1);
      if (r.relation === "child" && r.education && r.age < 18 && paid >= cost)
        r.educationMonths++;
      if (r.health <= 0 || r.age >= 92) {
        r.alive = false;
        log(s, `${r.name}辞世，家中将其一生记入亲属卷。`);
      }
      if (r.relation === "child" && r.age >= 18 && !r.adultPersonId) {
        const id = `adult-${r.id}`,
          base = 35 + Math.min(30, Math.floor(r.educationMonths / 12) * 3),
          abilities = {
            learning: 35,
            administration: 35,
            leadership: 35,
            social: 35,
            insight: 35,
          };
        if (r.education === "literature")
          abilities.learning = abilities.administration = base;
        if (r.education === "military") abilities.leadership = base;
        if (r.education === "commerce") abilities.social = base;
        r.adultPersonId = id;
        s.people.push({
          id,
          name: r.name,
          age: r.age,
          historical: false,
          prototype: "本代子女成年；不开放继承主角生涯",
          abilities,
          trust: 50,
          affection: r.affection,
          personality: "自立",
          stance: "民生",
          positionId: null,
          location: r.location,
          availableMonth: month,
          met: true,
          specialty: "随教养成长，无自动官职",
        });
        log(s, `${r.name}成年，成为普通人物，可交往与合法举荐。`);
      }
    }
    pregnancyMonth(s, month);
    if (paid < cost) spendStrength(s, 3);
    s.player.health = clamp(
      s.player.health -
        (s.player.age >= 60 && month % 2 === 0 ? 1 : 0) -
        (s.player.stress >= 75 ? 1 : 0) +
        (s.player.stress < 40 && s.player.age < 60 && month % 4 === 0 ? 1 : 0),
    );
    if (importantOffice(s) && rank(s) >= 15) l.importantMonths++;
    if (s.player.completedTasks > 0 && s.player.trust >= 60)
      l.politicalSupport = clamp(l.politicalSupport + 0.5);
    if (worldMonth(s, month) % 12 === 1) {
      l.dynastyStability = clamp(
        l.dynastyStability - 4 + (s.county.livelihood < 35 ? -3 : 0),
      );
      for (const p of s.people)
        if (!(p.id.startsWith("adult-") && p.availableMonth === month)) p.age++;
    }
  }
  l.lastAdvancedMonth = s.month;
  const count = Math.min(
    6 + (s.seed % 3),
    2 + Math.floor(rank(s) / 3) + Math.floor((s.month - 1) / 36),
  );
  for (const id of l.historicalPoolOrder.slice(0, count)) {
    if (!l.activeHistoricalIds.includes(id)) {
      l.activeHistoricalIds.push(id);
      const p = s.people.find((p) => p.id === id)!;
      p.availableMonth = s.month;
      p.location = lifeLocation(s);
      p.met = false;
      log(s, `${p.name}调至${p.location}，可在人物名录相识。`);
    }
  }
  for (const e of l.events) {
    if (e.status === "open" && e.deadline < s.month) {
      e.status = "expired";
      if (!eventInOffice(s, e.templateId)) {
        e.result = "职务交接，已交原主管。";
        continue;
      }
      if (e.templateId.startsWith("street-")) {
        e.result = "街市散场，下一回再来。";
        continue;
      }
      if (
        officialStory(e.templateId) &&
        !s.expansion?.government?.bureau?.audience?.ids.includes(e.id)
      ) {
        e.result = "未排入本月接见，由原司收转。";
        continue;
      }
      if (!e.followupOf) {
        e.result = "错过这段见闻，无额外奖惩。";
        continue;
      }
      e.result = "未履行后续约定，信任减一。";
      s.player.trust = clamp(s.player.trust - 1);
    }
  }
  createEvent(s, STREET_EVENTS[s.month % STREET_EVENTS.length].id, null);
  const candidates = eligibleLifeEvents(s).filter((t) => t.probability > 0);
  // Give late entries and personal stories a turn at the three monthly slots.
  for (let k = candidates.length - 1; k > 0; k--) {
    const i = Math.floor(random(s) * (k + 1));
    [candidates[k], candidates[i]] = [candidates[i], candidates[k]];
  }
  let generated = 0;
  for (const t of candidates) {
    if (generated >= 3) break;
    if (random(s) < Math.min(1, t.probability * elapsed)) {
      if (createEvent(s, t.id, null)) generated++;
    }
  }
  updatePower(s);
  if (s.player.health <= 0 || s.player.age >= 85)
    return chooseEnding(s, "natural");
  if (s.player.discipline >= 8 && s.player.trust < 20)
    return chooseEnding(s, "fallen");
  return s;
}
export function validateLife(value: unknown, state: CareerState): void {
  const fail = () => {
    throw new Error("人物、家庭、事件或小游戏卷宗格式无效");
  };
  const obj = (v: unknown): v is Record<string, any> =>
    Boolean(v && typeof v === "object" && !Array.isArray(v));
  const num = (
    v: unknown,
    min = 0,
    max = Number.MAX_SAFE_INTEGER,
  ): v is number =>
    typeof v === "number" && Number.isFinite(v) && v >= min && v <= max;
  const integer = (v: unknown, min = 0, max = Number.MAX_SAFE_INTEGER) =>
    num(v, min, max) && Number.isSafeInteger(v);
  const text = (v: unknown, max = 10000): v is string =>
    typeof v === "string" && v.length <= max;
  const unique = (a: any[], key: (v: any) => unknown = (v) => v) =>
    new Set(a.map(key)).size === a.length;
  if (!obj(value)) return fail();
  const l = value as unknown as LifeState;
  if (
    (l.townsReady !== undefined && typeof l.townsReady !== "boolean") ||
    state.people.some((p) => p.id.startsWith("resident-") && !validResident(p))
  )
    return fail();
  validateInventory(state);
  if (
    l.version !== 1 ||
    !Array.isArray(l.family) ||
    l.family.length > 300 ||
    (l.agesRevised !== undefined && typeof l.agesRevised !== "boolean") ||
    !Array.isArray(l.hires) ||
    l.hires.length > 5 ||
    !Array.isArray(l.events) ||
    !Array.isArray(l.minigames) ||
    !Array.isArray(l.settledEventIds) ||
    !Array.isArray(l.activeHistoricalIds) ||
    !Array.isArray(l.historicalPoolOrder) ||
    !Array.isArray(l.familyLedger) ||
    !Array.isArray(l.publicLedger) ||
    !obj(l.cooldowns)
  )
    return fail();
  if (
    !unique(l.family, (r) => r.id) ||
    !unique(l.hires, (h) => h.personId) ||
    !unique(l.events, (e) => e.id) ||
    !unique(l.minigames, (g) => g.id) ||
    !unique(l.minigames, (g) => g.eventInstanceId) ||
    !unique(l.settledEventIds) ||
    !unique(l.activeHistoricalIds) ||
    !unique(l.historicalPoolOrder) ||
    l.historicalPoolOrder.length !== 14 ||
    l.historicalPoolOrder.some(
      (id) => !HISTORICAL_PEOPLE.some((h) => h.id === id),
    ) ||
    l.activeHistoricalIds.length < 2 ||
    l.activeHistoricalIds.length > 8 ||
    l.activeHistoricalIds.some((id) => !l.historicalPoolOrder.includes(id))
  )
    return fail();
  if (
    !num(l.politicalSupport, 0, 100) ||
    !num(l.dynastyStability, 0, 100) ||
    !integer(l.importantMonths) ||
    !integer(l.lastAdvancedMonth, 1, state.month) ||
    !integer(l.lastFamilyActionMonth, 0, state.month) ||
    !integer(l.childSequence, 0, 300) ||
    !text(l.familyHome, 40) ||
    !["open", "unmarried"].includes(l.marriagePreference) ||
    (l.pregnancyDue !== null && !integer(l.pregnancyDue, 1)) ||
    typeof l.powerful !== "boolean" ||
    typeof l.turningPoint !== "boolean"
  )
    return fail();
  for (const h of HISTORICAL_PEOPLE) {
    const p = state.people.find((p) => p.id === h.id);
    if (
      !p ||
      !p.historical ||
      p.name !== h.name ||
      Object.keys(h.abilities).some(
        (k) => p.abilities[k as Ability] !== h.abilities[k as Ability],
      )
    )
      return fail();
  }
  for (const r of l.family) {
    if (
      !obj(r) ||
      !text(r.id, 100) ||
      !text(r.name, 30) ||
      (r.gender !== undefined && !["male", "female"].includes(r.gender)) ||
      (r.needsName !== undefined &&
        (typeof r.needsName !== "boolean" || r.relation !== "child")) ||
      !["father", "mother", "spouse", "child"].includes(r.relation) ||
      !integer(r.age, 0, 120) ||
      !num(r.health, 0, 100) ||
      !num(r.affection, 0, 100) ||
      !text(r.location, 40) ||
      typeof r.alive !== "boolean" ||
      (r.education !== null &&
        !["literature", "military", "commerce"].includes(r.education)) ||
      !integer(r.educationMonths) ||
      !integer(r.companionMonth, 0, state.month) ||
      (r.adultPersonId !== null &&
        !state.people.some((p) => p.id === r.adultPersonId))
    )
      return fail();
  }
  if (
    (l.residence !== undefined &&
      ![...atlas, ...officeCities].some((a) => a.id === l.residence)) ||
    (l.expecting !== undefined &&
      (!Array.isArray(l.expecting) ||
        !l.pregnancyDue ||
        !l.motherId ||
        l.expecting.length > 2 ||
        !unique(l.expecting, (x) => x.id) ||
        l.expecting.some(
          (x) =>
            !integer(x.due, state.month, state.month + 9) ||
            x.id === l.motherId ||
            !l.family.some(
              (r) => r.id === x.id && r.alive && r.relation === "spouse",
            ),
        ))) ||
    (l.motherId !== undefined &&
      (!l.pregnancyDue ||
        !l.family.some(
          (r) => r.id === l.motherId && r.relation === "spouse",
        ))) ||
    l.family.some(
      (r) =>
        r.motherId !== undefined &&
        (!text(r.motherId, 100) || r.relation !== "child"),
    ) ||
    l.family.filter((r) => r.relation === "spouse" && r.alive).length > 3
  )
    return fail();
  for (const relation of ["father", "mother"])
    if (l.family.filter((r) => r.relation === relation).length > 1)
      return fail();
  for (const h of l.hires) {
    const p = state.people.find((p) => p.id === h.personId),
      template = HISTORICAL_PEOPLE.find((p) => p.id === h.personId);
    const allowed = template?.duties.map((d) => d.duty) ?? [
      "administration",
      "supervision",
    ];
    if (
      !p ||
      !["adviser", "general"].includes(h.role) ||
      isStaff(state, h.personId) ||
      !integer(h.since, 1, state.month) ||
      !integer(h.until, h.since + 3, h.since + 24) ||
      !integer(h.wage, 1, 20) ||
      h.consent !== true ||
      !integer(h.opinionConflicts, 0, 2) ||
      (h.primary !== null && !allowed.includes(h.primary)) ||
      (h.secondary !== null && !allowed.includes(h.secondary)) ||
      (h.primary && h.primary === h.secondary) ||
      (h.personId === "zhuge-liang" && h.primary && h.secondary)
    )
      return fail();
  }
  for (const e of l.events) {
    const t = eventTemplate(e.templateId);
    if (
      !t ||
      !text(e.id, 240) ||
      !integer(e.month, 1, state.month) ||
      !integer(e.deadline, e.month, e.month + 6) ||
      !integer(e.seed, 0, 4294967295) ||
      !text(e.location, 40) ||
      !["open", "resolved", "expired"].includes(e.status) ||
      e.personId !== t.personId ||
      !text(e.result) ||
      (e.followupOf !== null && !l.events.some((x) => x.id === e.followupOf)) ||
      (e.choiceId !== null && !t.choices.some((c) => c.id === e.choiceId)) ||
      (e.status === "resolved" &&
        (!e.choiceId || !l.settledEventIds.includes(e.id))) ||
      (e.status !== "resolved" && l.settledEventIds.includes(e.id))
    )
      return fail();
  }
  if (
    l.settledEventIds.some(
      (id) => !l.events.some((e) => e.id === id && e.status === "resolved"),
    )
  )
    return fail();
  for (const [id, month] of Object.entries(l.cooldowns))
    if (!eventTemplate(id) || !integer(month, 1, state.month)) return fail();
  if (!unique(l.publicLedger, (row) => row.eventId)) return fail();
  for (const row of l.publicLedger) {
    const e = l.events.find((e) => e.id === row.eventId),
      c =
        e &&
        eventTemplate(e.templateId)?.choices.find((c) => c.id === e.choiceId);
    if (
      !e ||
      e.status !== "resolved" ||
      !c ||
      row.amount !== c.publicCost ||
      !integer(row.month, 1, state.month) ||
      !POSITIONS.some((p) => p.id === row.officeId) ||
      !["county", "national"].includes(row.account)
    )
      return fail();
  }
  if (!unique(l.familyLedger, (a) => a.month)) return fail();
  for (const row of l.familyLedger)
    if (
      !integer(row.month, 1, state.month) ||
      !num(row.cost) ||
      !text(row.description)
    )
      return fail();
  for (const g of l.minigames) {
    if (
      !obj(g) ||
      !text(g.id, 260) ||
      g.id !== `mini-${g.eventInstanceId}` ||
      !l.events.some((e) => e.id === g.eventInstanceId) ||
      ![
        "ledger",
        "water",
        "warehouse",
        "documents",
        "lantern",
        "pairs",
      ].includes(g.kind) ||
      !["playing", "paused", "completed", "delegated"].includes(g.status) ||
      !integer(g.seed, 0, 4294967295) ||
      !integer(g.moves, 0, 100) ||
      !integer(
        g.maxMoves,
        g.kind === "water" ? 48 : 100,
        g.kind === "water" ? 48 : 100,
      ) ||
      g.moves > g.maxMoves ||
      !integer(g.score, 0, 100) ||
      !integer(g.resetCount) ||
      !Array.isArray(g.ledger) ||
      g.ledger.length !== 9 ||
      !Array.isArray(g.marked) ||
      !Array.isArray(g.pipes) ||
      g.pipes.length !== 20 ||
      !Array.isArray(g.cargo) ||
      g.cargo.length !== 5 ||
      !Array.isArray(g.documents) ||
      g.documents.length !== 6 ||
      !Array.isArray(g.order) ||
      g.order.length !== 6
    )
      return fail();
    if (
      !unique(g.ledger, (r) => r.id) ||
      !unique(g.marked) ||
      g.marked.some((id) => !g.ledger.some((r) => r.id === id)) ||
      !unique(g.cargo, (c) => c.id) ||
      !unique(g.documents, (d) => d.id) ||
      !unique(g.order) ||
      g.order.some((id) => !g.documents.some((d) => d.id === id)) ||
      !g.cargo.some((c) => c.id === g.selectedCargo)
    )
      return fail();
    for (const row of g.ledger)
      if (
        !text(row.id, 60) ||
        !text(row.label, 60) ||
        !integer(row.recorded) ||
        !integer(row.voucher)
      )
        return fail();
    if (
      g.ledger.filter((r) => r.recorded !== r.voucher).length < 3 ||
      g.ledger.filter((r) => r.recorded !== r.voucher).length > 5
    )
      return fail();
    for (const p of g.pipes)
      if (
        !["straight", "elbow", "tee"].includes(p.shape) ||
        !integer(p.rotation, 0, 3)
      )
        return fail();
    const occupied = new Set<string>();
    let total = 0;
    for (const c of g.cargo) {
      if (
        !text(c.id, 50) ||
        !text(c.label, 50) ||
        !Array.isArray(c.cells) ||
        c.cells.length !== 4 ||
        !integer(c.rotation, 0, 3) ||
        (c.x !== null && !integer(c.x, 0, 4)) ||
        (c.y !== null && !integer(c.y, 0, 3)) ||
        (c.x === null) !== (c.y === null)
      )
        return fail();
      total += c.cells.length;
      let cells: [number, number][] = [];
      for (const pair of c.cells) {
        if (
          !Array.isArray(pair) ||
          pair.length !== 2 ||
          !integer(pair[0], 0, 4) ||
          !integer(pair[1], 0, 3)
        )
          return fail();
        cells.push([pair[0], pair[1]]);
      }
      if (!unique(cells, (p) => p.join(","))) return fail();
      for (let i = 0; i < c.rotation; i++)
        cells = cells.map(([x, y]) => [-y, x]);
      const minX = Math.min(...cells.map((p) => p[0])),
        minY = Math.min(...cells.map((p) => p[1]));
      if (c.x !== null && c.y !== null)
        for (const [dx, dy] of cells) {
          const x = c.x + dx - minX,
            y = c.y + dy - minY,
            key = `${x},${y}`;
          if (x < 0 || x > 4 || y < 0 || y > 3 || occupied.has(key))
            return fail();
          occupied.add(key);
        }
    }
    if (total !== 20) return fail();
    validateMiniGameSnapshot(g, state);
    for (const d of g.documents)
      if (
        !text(d.id, 50) ||
        !text(d.title, 80) ||
        !integer(d.date, 1, 31) ||
        !integer(d.urgency, 0, 3) ||
        !integer(d.authority, 0, 17)
      )
        return fail();
  }
  if (l.ending !== null) {
    const e = l.ending;
    if (
      !obj(e) ||
      !["new-dynasty", "loyalist", "retired", "fallen", "natural"].includes(
        e.kind,
      ) ||
      !integer(e.month, 1, state.month) ||
      !text(e.dynasty, 8) ||
      !text(e.era, 8) ||
      !text(e.title, 50) ||
      !Array.isArray(e.paragraphs) ||
      e.paragraphs.length < 4 ||
      e.paragraphs.some((p) => !text(p))
    )
      return fail();
  }
  // Ensure malicious non-finite values cannot hide in otherwise unused extension fields.
  const walk = (v: unknown): void => {
    if (typeof v === "number" && !Number.isFinite(v)) fail();
    if (Array.isArray(v)) v.forEach(walk);
    else if (obj(v)) Object.values(v).forEach(walk);
  };
  walk(l);
}

export function residence(s: CareerState) {
  const l = getLife(s),
    p = s.prologue;
  const id =
    l.residence ??
    (p
      ? "county-" + (p.path === "civil" ? p.calendar.home : p.camp.home)
      : officeCities.find(
          (a) =>
            a.name === l.familyHome ||
            (a.id === "capital" && l.familyHome === "京城"),
        )?.id);
  return (
    [...officeCities, ...atlas].find(
      (a) => a.id === (!p && id === "county-8" ? "linchuan" : id),
    ) ?? officeCities[0]
  );
}
export function atHome(s: CareerState) {
  return residence(s).id === here(s).id;
}
export const moveCost = (s: CareerState) =>
  10 + getLife(s).family.filter((x) => x.alive).length * 2;
export function moveHome(state: CareerState, id: string) {
  const town = (state.prologue ? atlas : travelCities).find((a) => a.id === id);
  if (!town || id === residence(state).id) throw Error("请另选新居");
  const s = copy(state),
    l = getLife(s),
    cost = moveCost(s);
  spend(s, 1, cost);
  setHousehold(s, town);
  log(s, "托人将家眷迁至" + town.name + "，家财支出" + cost + "两。");
  if (s.ui.scene === "home") s.ui.scene = "town";
  if (s.prologue) {
    s.prologue.feedback = s.history.at(-1)!.text;
    finishPhase(s, true);
  }
  return s;
}
