import { civilPath } from "./catalog";
import { lands } from "./journey";
import { jointLevel, seniorCivil, jointAppointment } from "./authority";
import { missions } from "./frontier";
import type { Army, OrderKind, Point, World } from "../core/types";
import type { CareerState } from "./types";
import type {
  FieldPlan,
  BattleRequest,
  BattleResult,
  MilitaryState,
} from "./militaryTypes";
import { POSITIONS, RANKS } from "./catalog";
import { debit, fundOffice, officeFunds } from "./mandate";
import { affairs } from "./aid";
import { createWorld, strength } from "../core/world";
import { step } from "../core/engine";
import { issueOrder, issueAttack, issueAmbushAttack } from "../core/commands";
import { updateIntelligence } from "../systems/intelligence";
import {
  createTraining,
  trainingMission,
  trainingRules,
} from "../systems/training";
import { settleBattle } from "../systems/growth";
import { checkOutcome, finishBattle } from "../systems/campaign";
import { passable } from "../systems/map";
import { serialize, deserialize } from "../persistence/save";
import { specialtyEffects } from "./life";
import type { Duty } from "./lifeTypes";
import { onGovernmentAppointment } from "./government";
import {
  campaignBattle,
  resolveCampaignBattle,
  validateCampaign,
} from "./militaryCampaign";

function effect(s: CareerState, duty: Duty, key: string): number {
  if (!s.expansion?.life?.version) return 0;
  return Math.min(
    20,
    Math.max(
      0,
      ...specialtyEffects(s, duty)
        .filter((e) => e.effect === key)
        .map((e) => e.value),
    ),
  );
}
function preparationCost(s: CareerState, base: number) {
  return Math.max(
    1,
    Math.ceil(
      base * (1 - effect(s, "readiness", "preparationCostReduction") / 100),
    ),
  );
}
export function militaryFoodCost(s: CareerState, amount: number): number {
  return Math.ceil(
    amount / 5 / (1 + effect(s, "supply", "supplyEfficiency") / 100),
  );
}
export function militaryPreparationQuote(s: CareerState, id: string) {
  const count = strength(army(s, id));
  return {
    trainingCost: preparationCost(s, Math.ceil(count / 20)),
    trainingFood: Math.ceil(
      (count / 10) * (1 - effect(s, "supply", "supplyEfficiency") / 100),
    ),
    recoveryCost: preparationCost(s, Math.ceil(count / 25)),
    recoveryFood: Math.ceil(count / 8),
  };
}

export const getMilitary = (s: CareerState): MilitaryState => {
  if (!s.expansion?.military?.version) throw new Error("军务档案尚未初始化");
  return s.expansion.military;
};
const levelOf = (s: CareerState) =>
  RANKS.findIndex((r) => r.id === s.player.rankId);
import { makeRoster, authorizedIds, regularCount, raisedLimit } from "./roster";
const titles = [
  "军需见习",
  "军需佐",
  "队官",
  "队官",
  "副校尉",
  "校尉",
  "副营官",
  "营官",
  "副都尉",
  "都尉",
  "参将",
  "统领",
  "副都督",
  "都督",
  "督师副职",
  "督师",
  "军务统筹",
  "大都督",
];
function log(s: CareerState, text: string) {
  s.history.push({
    id: `mil-log-${s.month}-${s.history.length}`,
    month: s.month,
    kind: "appointment",
    text,
  });
}
import { boostFrom } from "./departments";
import { inSession } from "./workday";
function canAct(s: CareerState) {
  if (s.expansion?.life?.ending)
    throw new Error("生涯已经写成终章，不能再办理军务");
  if (getMilitary(s).pending)
    throw new Error("战役进行中，外层月历与军营事务已锁定");
  if (s.ap < 1) throw new Error("本月时段已用尽");
}
function office(s: CareerState, command = false) {
  if (s.expansion?.life?.ending)
    throw new Error("生涯已经写成终章，不能再办理军务");
  const o = getMilitary(s).office;
  if (!o || (command && o.role !== "command"))
    throw new Error("当前没有正式领军职务或战役授权");
  return o;
}
function authorized(s: CareerState, ids: string[]) {
  const o = office(s, true);
  if (
    !ids.length ||
    new Set(ids).size !== ids.length ||
    ids.some((id) => !o.authorizedArmyIds.includes(id))
  )
    throw new Error("军团不在本任书授权范围");
}
function army(s: CareerState, id: string) {
  authorized(s, [id]);
  const a = getMilitary(s).armies.find((a) => a.id === id);
  if (!a) throw new Error("军团档案不存在");
  return a;
}
export function initializeMilitary(state: CareerState): CareerState {
  if (state.expansion?.military?.version === 1) return state;
  const s = structuredClone(state);
  s.expansion = {
    ...(s.expansion ?? {}),
    version: 1,
    military: {
      version: 1,
      office: null,
      formerCivil: null,
      armies: makeRoster(s.seed),
      stores: { food: 1200, recruits: 300 },
      monthlyActions: [],
      grants: [],
      nextRequest: 1,
      pending: null,
      settledRequestIds: [],
      reports: [],
    },
  } as NonNullable<CareerState["expansion"]>;
  return s;
}
export function applyMilitaryOffice(
  state: CareerState,
  role: "supply" | "command",
): CareerState {
  if (state.expansion?.life?.ending)
    throw new Error("生涯已经写成终章，不能再申请军职");
  if (!["supply", "command"].includes(role))
    throw new Error("军职任用类别无效");
  if (state.prologue) throw new Error("启程期间尚未获授军职");
  if (state.player.positionId === "vice-chancellor")
    throw Error("中央尚书专理本部。");
  const m = getMilitary(state),
    level =
      m.office?.level ??
      (seniorCivil(state)
        ? POSITIONS.findIndex((p) => p.id === state.player.positionId)
        : levelOf(state));
  if (m.office?.role === role) return state;
  canAct(state);
  if (state.player.discipline >= 3 || state.player.trust < 30)
    throw new Error("军职任用信任或处分条件不符");
  const tenure = m.office
    ? state.month - m.office.appointedMonth
    : state.player.tenure;
  if (
    role === "command" &&
    (level < 2 ||
      state.player.abilities.leadership < 40 + Math.floor(level / 2) ||
      tenure < 6)
  )
    throw new Error("领军任用须从八资格、统率达标且现职任期六个月");
  return installOffice(state, role, false, level);
}
export function commissionSoldier(state: CareerState) {
  const p = state.prologue;
  if (
    p?.path !== "martial" ||
    p.stage !== missions.length ||
    p.battle ||
    state.player.militaryMerit !== 9 ||
    state.player.abilities.leadership < 41
  )
    throw Error("未立足够军功");
  const s = structuredClone(state);
  s.history.push({
    id: "frontier-debut",
    month: 1,
    kind: "appointment",
    text:
      lands[p.camp.home][0] +
      "籍，自" +
      lands[p.camp.post][4] +
      "投军" +
      (p.camp.day - 1) +
      " 个时段，同袍情谊" +
      p.camp.bond +
      "。雁门十二战，全队斩敌 " +
      p.kills +
      "，寻得物证 " +
      p.traces.length +
      " 件，拜从八品队官。" +
      (p.traces.length === missions.length
        ? "十二物证呈堂，哨兵沉冤得雪。"
        : ""),
  });
  delete s.prologue;
  s.ui.scene = "town";
  s.player.rankId = RANKS[2].id;
  s.player.trust = 45;
  const next = installOffice(s, "command", true);
  next.ui.panel = "";
  if (next.voyage) {
    next.voyage.city = next.expansion!.government.locationId;
    delete next.voyage.to;
  }
  return next;
}
function installOffice(
  state: CareerState,
  role: "supply" | "command",
  commissioned = false,
  level = levelOf(state),
) {
  const s = structuredClone(state),
    n = getMilitary(s);
  if (s.player.positionId && !seniorCivil(s))
    n.formerCivil = {
      positionId: s.player.positionId,
      rankId: s.player.rankId,
      tenure: s.player.tenure,
      month: s.month,
    };
  n.office = {
    id: `mil-office-${s.month}-${role}-${level}`,
    title:
      role === "supply"
        ? level < 2
          ? titles[level]
          : "军需官"
        : titles[level],
    role,
    level,
    appointedMonth: s.month,
    authorizedArmyIds: role === "command" ? authorizedIds(n, level) : [],
    monthlyBudget: role === "supply" ? 200 : 600 + level * 100,
  };
  if (seniorCivil(s)) {
    if (!inSession(s)) s.ap--;
    log(s, "奉诏兼领" + n.office.title + "，保留原任及本月政务，文武分账。");
    return s;
  }
  s.player.positionId = null;
  s.player.tenure = 0;
  if (!commissioned && !inSession(s)) s.ap--;
  s.appointments = [];
  s.budget = { relief: 0, works: 0, security: 0, school: 0, reserve: 0 };
  s.ui.draft.budget = { ...s.budget };
  for (const t of s.tasks)
    if (["pending", "review", "overdue"].includes(t.status)) {
      t.status = "reported";
      t.resolvedMonth = s.month;
      t.result = "转军职，文书交接原主管";
    }
  for (const d of s.expansion?.government?.dockets ?? [])
    if (["pending", "overdue"].includes(d.status)) {
      d.status = "handed-over";
      d.result = "转军职交接原主管";
      d.resolvedMonth = null;
    }
  log(
    s,
    `奉任${n.office.title}，国家军团授权${n.office.authorizedArmyIds.length}支；原文职履历归档，军队非私人所有`,
  );
  return s;
}
function payMilitary(s: CareerState, cost: number) {
  debit(s, cost);
  if (s.expansion!.government?.counties) affairs(s).paid += cost;
}
export function requestMilitaryFunding(
  state: CareerState,
  amount: number,
): CareerState {
  const o = office(state),
    m = getMilitary(state),
    id = `grant-${state.month}`;
  if (!Number.isSafeInteger(amount) || amount <= 0)
    throw new Error("请输入正整数军费数额");
  if (m.grants.some((g) => g.id === id)) return state;
  canAct(state);
  if (state.treasury.national < amount)
    throw new Error("国库余额不足，不能凭空增发军费");
  const s = structuredClone(state);
  if (!inSession(s)) s.ap--;
  s.treasury.national -= amount;
  if (s.player.trust < 10) throw Error("须有十点信任方可请拨。");
  s.player.trust -= 10;
  fundOffice(s, amount);
  if (s.expansion!.government?.counties) affairs(s).received += amount;
  getMilitary(s).grants.push({ id, month: s.month, amount, officeId: o.id });
  log(s, `上级批准军费${amount}两，已入府库，信任 −10`);
  return s;
}
export function procureMilitaryFood(
  state: CareerState,
  amount: number,
): CareerState {
  office(state);
  if (!Number.isSafeInteger(amount) || amount < 100 || amount > 3000)
    throw new Error("单次军粮采购须100至3000份");
  const key = `food-${state.month}`;
  if (getMilitary(state).monthlyActions.includes(key)) return state;
  canAct(state);
  const cost = militaryFoodCost(state, amount);
  if (officeFunds(state) < cost) throw new Error("军费不足以采购粮草");
  const s = structuredClone(state);
  if (!inSession(s)) s.ap--;
  payMilitary(s, cost);
  getMilitary(s).stores.food += amount;
  getMilitary(s).monthlyActions.push(key);
  log(s, `采购军粮${amount}份，实支军费${cost}两`);
  return s;
}
export function trainMilitaryArmy(state: CareerState, id: string): CareerState {
  const a = army(state, id),
    m = getMilitary(state),
    key = `train-${state.month}-${id}`;
  if (m.monthlyActions.includes(key)) return state;
  canAct(state);
  const { trainingFood: food, trainingCost: cost } = militaryPreparationQuote(
    state,
    id,
  );
  if (!strength(a) || officeFunds(state) < cost || m.stores.food < food)
    throw new Error("训练需要实际军费、粮草及在编兵员");
  const s = structuredClone(state);
  if (!inSession(s)) s.ap--;
  payMilitary(s, cost);
  const n = getMilitary(s);
  n.stores.food -= food;
  n.monthlyActions.push(key);
  for (const c of army(s, id).cohorts) {
    const bonus = Math.min(
      20,
      (c.experience < 20 ? effect(state, "training", "recruitTraining") : 0) +
        (c.troopType.includes("Cavalry")
          ? effect(state, "cavalry", "cavalryTraining")
          : 0),
    );
    c.training = Math.min(
      100,
      c.training + boostFrom(s, "监军") + 4 * (1 + bonus / 100),
    );
  }
  log(s, `${a.name}操练：军费${cost}两、军粮${food}份；本月已登记`);
  return s;
}
export function recoverMilitaryArmy(
  state: CareerState,
  id: string,
): CareerState {
  const a = army(state, id),
    m = getMilitary(state),
    key = `recover-${state.month}-${id}`;
  if (m.monthlyActions.includes(key)) return state;
  canAct(state);
  const { recoveryCost: cost, recoveryFood: food } = militaryPreparationQuote(
    state,
    id,
  );
  if (!strength(a) || officeFunds(state) < cost || m.stores.food < food)
    throw new Error("军营休整需要实际军费、军粮与在编兵员");
  const s = structuredClone(state),
    n = getMilitary(s),
    real = army(s, id);
  if (!inSession(s)) s.ap--;
  payMilitary(s, cost);
  n.stores.food -= food;
  n.monthlyActions.push(key);
  real.organization = Math.min(
    100,
    real.organization +
      15 * (1 + effect(state, "recovery", "organizationRecovery") / 100),
  );
  real.morale = Math.min(
    100,
    real.morale + 12 * (1 + effect(state, "morale", "moraleRecovery") / 100),
  );
  real.stamina = Math.min(100, real.stamina + 20);
  log(
    s,
    `${a.name}付费休整：军费${cost}两、粮${food}份。只恢复组织士气体力，阵亡者与经验不变`,
  );
  return s;
}
export function replenishMilitaryArmy(
  state: CareerState,
  id: string,
  count: number,
): CareerState {
  const a = army(state, id),
    m = getMilitary(state),
    key = `recruit-${state.month}-${id}`;
  if (!Number.isSafeInteger(count) || count < 1 || count > 600)
    throw new Error("补员数超出既有编制空缺");
  if (m.monthlyActions.includes(key)) return state;
  if (count > 600 - strength(a)) throw new Error("补员数超出既有编制空缺");
  canAct(state);
  const cost = count * 2;
  if (
    m.stores.recruits < count ||
    m.stores.food < count ||
    officeFunds(state) < cost
  )
    throw new Error("军费、粮草或有限后备新兵不足");
  const s = structuredClone(state);
  if (!inSession(s)) s.ap--;
  payMilitary(s, cost);
  const n = getMilitary(s);
  n.stores.recruits -= count;
  n.stores.food -= count;
  n.monthlyActions.push(key);
  army(s, id).cohorts.push({
    id: `free-recruit-${s.month}-${id}`,
    troopType: a.cohorts[0].troopType,
    count,
    training: 20,
    experience: 0,
    equipment: 50,
    engagement: 0,
  });
  log(
    s,
    `${a.name}补员${count}人，实扣后备新兵、军粮与${cost}两军费；老兵经验不被摊薄改写`,
  );
  return s;
}
function freePosition(w: World, base: Point, occupied: Point[]): Point {
  for (let r = 0; r < 24; r++)
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        const p = { x: base.x + dx, y: base.y + dy };
        if (
          passable(w.map, p) &&
          occupied.every((b) => Math.hypot(p.x - b.x, p.y - b.y) >= 6)
        ) {
          occupied.push(p);
          return p;
        }
      }
  throw new Error("授权军团缺乏合法部署空间");
}
export const DEFAULT_PLAN: FieldPlan = {
  scenario: "cangling",
  victory: "defend",
  days: 1,
  difficulty: "normal",
  size: 128,
};
function rulesOf(plan: FieldPlan) {
  if (
    ![128, 256, 384].includes(plan.size) ||
    !["easy", "normal", "hard"].includes(plan.difficulty)
  )
    throw Error("军令舆图或难度无效");
  return trainingRules(plan.scenario, plan.victory, plan.days);
}
export function beginCareerBattle(
  state: CareerState,
  ids?: string[],
  plan: FieldPlan = DEFAULT_PLAN,
): CareerState {
  const o = office(state, true),
    m = getMilitary(state),
    chosen = ids ?? o.authorizedArmyIds;
  authorized(state, chosen);
  canAct(state);
  if (m.monthlyActions.includes(`battle-${state.month}`))
    throw new Error("本月授权任务已出征，须等待新的战役任书");
  if (chosen.some((id) => strength(army(state, id)) <= 0))
    throw new Error("空编军团不能出征");
  const food = chosen.reduce((n, id) => n + strength(army(state, id)) + 200, 0);
  if (m.stores.food < food)
    throw new Error(`出征需调拨真实军粮${food}份，请先采购`);
  const s = structuredClone(state),
    n = getMilitary(s);
  if (!inSession(s)) s.ap--;
  s.rng = (Math.imul(s.rng, 1664525) + 1013904223) >>> 0;
  if (s.expansion?.life?.version)
    for (const adviser of specialtyEffects(s, "command").filter(
      (e) => e.effect === "initialOrganization",
    )) {
      for (const id of chosen) {
        const key = `organization-${id}-${adviser.personId}`;
        if (n.monthlyActions.includes(key)) continue;
        const a = army(s, id);
        a.organization = Math.min(100, a.organization + adviser.value);
        n.monthlyActions.push(key);
        log(
          s,
          `${adviser.personId}受命统筹${a.name}，初始组织+${adviser.value}，按军团一次登记`,
        );
      }
    }
  return enterField(
    s,
    plan,
    food,
    chosen.map((id) => army(s, id)),
  );
}
export function beginCampaignBattle(
  state: CareerState,
  order: NonNullable<BattleRequest["campaign"]>,
) {
  if (state.expansion?.life.ending || getMilitary(state).pending)
    throw Error("目前不能开战");
  const s = structuredClone(state);
  const front = campaignBattle(s, order);
  s.rng = (Math.imul(s.rng, 1664525) + 1013904223) >>> 0;
  return enterField(s, front.plan, 0, front.troops, front);
}
function enterField(
  s: CareerState,
  plan: FieldPlan,
  food: number,
  initial: Army[],
  front?: ReturnType<typeof campaignBattle>,
) {
  const n = getMilitary(s),
    o = front?.authority ?? office(s, true);
  const chosen = initial.map((a) => a.id);
  const rules = rulesOf(plan);
  const w = createTraining(
    plan.scenario,
    plan.victory,
    plan.size,
    plan.difficulty,
    undefined,
    plan.days,
    front ? "routed" : "standard",
  );
  if (front) {
    w.identity = {
      sheng: "官军",
      shuo: front.enemy.kind,
      command: front.group.name,
    };
    w.economy!.regroupOnly = true;
    w.economy!.accounts = {
      sheng: { money: Math.min(300, officeFunds(s)), income: 0 },
      shuo: { money: 100, income: 0 },
    };
  } else {
    w.economy!.accounts.sheng = {
      money: Math.min(1000, officeFunds(s)),
      income: 0,
    };
  }
  // 战时冻结外层生涯，预支上限不另扣款。结算时仅将已用的库银记一次支出。
  w.training!.opening = structuredClone(w.economy!.accounts);
  w.seed = w.rng = s.rng;
  delete w.mode;
  const request: BattleRequest = {
    ...(front && {
      campaign: { group: front.group.id, enemy: front.enemy.id },
    }),
    mode: "free",
    id: `free-${s.seed}-${s.month}-${n.nextRequest++}`,
    scenarioId: plan.scenario,
    mapId: plan.scenario,
    plan: { ...plan },
    armyIds: [...chosen],
    authorization: {
      officeId: o.id,
      level: o.level,
      armyIds: [...o.authorizedArmyIds],
    },
    objective: {
      kind: plan.victory,
      facilityId: rules.target,
      text: trainingMission(w).description,
    },
    seed: s.rng,
    lockedMonth: s.month,
    maxTicks: rules.limit,
    initialArmies: structuredClone(initial),
    committedFood: food,
  };
  const occupied: Point[] = [];
  const ratio = w.map.size / 128;
  const spawn = (i: number, enemy: boolean) => {
    const home = w.map.facilities.find((f) => f.id === rules.target);
    const x = enemy ? 1 : -1;
    const base =
      plan.victory === "defend" && home
        ? {
            x: home.position.x + x * ((enemy ? 12 : 2) + (i % 3) * 6) * ratio,
            y: home.position.y + Math.floor(i / 3) * 6 * ratio,
          }
        : {
            x: (enemy ? 92 : 32) * ratio + (i % 2) * 8 * ratio,
            y: (45 + Math.floor(i / 2) * 14) * ratio,
          };
    return freePosition(w, base, occupied);
  };
  const friends = request.initialArmies.map((a, i) => {
    const fresh = structuredClone(a);
    fresh.position = spawn(i, false);
    fresh.food = w.economy!.rations.capacity;
    fresh.orders = [];
    fresh.status = "idle";
    fresh.morale = a.morale;
    const readiness = Math.min(
      20,
      effect(s, "readiness", "readinessEfficiency") +
        effect(s, "readiness", "readinessCompletion"),
    );
    fresh.organization = Math.min(100, a.organization * (1 + readiness / 100));
    fresh.stamina = a.stamina;
    fresh.initialStrength = strength(fresh);
    fresh.formationStrength = strength(fresh);
    fresh.lossCarry = 0;
    delete fresh.charge;
    delete fresh.ambush;
    delete fresh.combat;
    delete fresh.skill;
    delete fresh.marchUntil;
    delete fresh.supplyPaused;
    delete fresh.strengthRoutTriggered;
    delete fresh.rallyBlockedSupportIds;
    for (const c of fresh.cohorts) {
      c.careerGroup = c.id;
      c.engagement = 0;
      c.battleStartCount = c.count;
      c.battleStartExperience = c.experience;
    }
    return fresh;
  });
  const opposition = w.armies.filter((a) => a.factionId === "shuo");
  const enemies = Array.from(
    { length: front?.enemy.troops.length ?? chosen.length },
    (_, i) => {
      const a = structuredClone(opposition[i % opposition.length]);
      a.id = "free-enemy-" + i;
      a.position = spawn(i, true);
      if (front) {
        const troop = front.enemy.troops[i];
        a.name = front.enemy.kind + (i ? "后队" : "前锋");
        a.cohorts = [
          {
            id: a.id + "-men",
            careerGroup: a.id,
            troopType: troop.troopType,
            count: troop.count,
            battleStartCount: troop.count,
            training: 40,
            experience: 10,
            battleStartExperience: 10,
            equipment: 55,
            engagement: 0,
          },
        ];
        a.initialStrength = a.formationStrength = troop.count;
        return a;
      }
      const count =
        plan.difficulty === "hard"
          ? 700
          : plan.difficulty === "normal"
            ? 500
            : 380;
      a.cohorts = a.cohorts.map((c, j) => ({
        ...c,
        id: a.id + "-" + j,
        count: j ? count * 0.7 : count * 0.3,
        battleStartCount: j ? count * 0.7 : count * 0.3,
        training: j ? 40 : 48,
        experience: j ? 10 : 20,
        equipment: 55,
      }));
      a.initialStrength = a.formationStrength = count;
      return a;
    },
  );
  w.armies = [...friends, ...enemies];
  w.phase = "deployment";
  w.resources = {
    sheng: { food: 0, equipment: 0, recruits: 0 },
    shuo: { food: 0, equipment: 0, recruits: 0 },
  };
  w.events = [
    {
      tick: 0,
      text: front
        ? front.county.name +
          " · " +
          front.group.name +
          "奉令讨伐" +
          front.enemy.kind +
          "，随军钱款仅供收拢溃兵。"
        : `军令${request.id}：${request.objective.text}；仅${chosen.length}支获准军团`,
    },
  ];
  updateIntelligence(w);
  // Core observations use optional properties set to undefined; omit them in
  // career snapshots so the strict JSON tree validator accepts every phase.
  const serialWorld = JSON.parse(JSON.stringify(w)) as World;
  n.stores.food -= food;
  if (!front) n.monthlyActions.push(`battle-${s.month}`);
  n.pending = {
    request,
    world: serialWorld,
    simulatedTicks: 0,
    completion: null,
    phase: "deployment",
    paused: true,
    speed: 1,
    selected: [chosen[0]],
  };
  s.ui.panel = "";
  return s;
}
function pending(s: CareerState) {
  const p = getMilitary(s).pending;
  if (!p) throw new Error("没有待结算自由战役");
  return p;
}
export function startCareerBattle(state: CareerState): CareerState {
  const p = pending(state);
  if (p.phase !== "deployment") return state;
  const s = structuredClone(state),
    n = pending(s);
  beginDeployment(n);
  return s;
}
export function beginDeployment(n: NonNullable<MilitaryState["pending"]>) {
  if (n.phase !== "deployment") return;
  n.phase = "battle";
  n.world.phase = "battle";
  n.paused = false;
}
/** Mutates only battle-local pending in whole fixed simulation steps. */
export function tickCareerBattle(
  p: NonNullable<MilitaryState["pending"]>,
  ticks: number,
): void {
  if (!Number.isSafeInteger(ticks) || ticks < 0 || ticks > 20000)
    throw new Error("战役固定步数无效");
  validateSimulation(p);
  for (
    let i = 0;
    i < ticks && p.world.phase === "battle" && !p.world.result;
    i++
  ) {
    step(p.world);
    p.simulatedTicks++;
    if (
      !p.world.training &&
      !p.world.result &&
      p.world.tick >= p.request.maxTicks
    ) {
      const held =
        p.world.map.facilities.find(
          (f) => f.id === p.request.objective.facilityId,
        )?.owner === "sheng";
      finishBattle(
        p.world,
        held ? "sheng" : "shuo",
        held ? "接防部队抵达，有限守隘目标完成" : "军令时限已至，关隘未能守住",
      );
    }
    if (p.world.result) p.completion = structuredClone(p.world.result);
  }
  p.phase = p.world.phase as typeof p.phase;
  if (p.world.result) p.paused = true;
}
export function stepCareerBattle(
  state: CareerState,
  ticks: number,
): CareerState {
  const s = structuredClone(state);
  tickCareerBattle(pending(s), ticks);
  return s;
}
export function issueCareerBattleOrder(
  state: CareerState,
  ids: string[],
  kind: OrderKind | "ambushAttack",
  target?: Point,
  append = false,
  enemyId?: string,
): CareerState {
  const p = pending(state);
  if (!p.request.campaign) office(state, true);
  if (
    !ids.length ||
    ids.some(
      (id) =>
        !p.world.armies.some((a) => a.id === id && a.factionId === "sheng"),
    )
  )
    throw new Error("军团未获本次战役授权");
  if (
    ![
      "move",
      "forcedMarch",
      "attack",
      "charge",
      "defend",
      "rest",
      "retreat",
      "ambush",
      "ambushAttack",
    ].includes(kind)
  )
    throw new Error("军令类型无效");
  const s = structuredClone(state),
    n = pending(s);
  const result =
    kind === "ambushAttack"
      ? issueAmbushAttack(n.world, "sheng", ids, enemyId ?? "")
      : enemyId && (kind === "attack" || kind === "charge")
        ? issueAttack(n.world, "sheng", ids, enemyId, append, kind)
        : issueOrder(n.world, "sheng", ids, kind as OrderKind, target, append);
  if (!result.ok) throw new Error(result.message);
  return s;
}
export function checkpointCareerBattle(state: CareerState): CareerState {
  const s = structuredClone(state),
    p = pending(s);
  p.paused = true;
  p.world.accumulator = 0;
  p.world = JSON.parse(JSON.stringify(p.world)) as World;
  validatePending(p, s);
  return s;
}
// Sum the original detachments wherever they ended up. Newly levied groups
// carry no careerGroup, so a battlefield purchase can never refill the roster.
export function homeArmy(w: World, initial: Army): Army {
  if (!w.training)
    return structuredClone(w.armies.find((a) => a.id === initial.id)!);
  const real = structuredClone(initial);
  const parts = w.armies
    .filter((a) => a.factionId === "sheng")
    .flatMap((a) => a.cohorts.map((c) => ({ a, c })));
  let morale = 0,
    organization = 0,
    stamina = 0;
  for (const c of real.cohorts) {
    const fragments = parts.filter((x) => x.c.careerGroup === c.id);
    c.battleStartCount = c.count;
    c.battleStartExperience = c.experience;
    c.count = fragments.reduce((n, x) => n + x.c.count, 0);
    if (c.count) {
      for (const key of ["training", "experience", "equipment"] as const)
        c[key] = Math.min(
          100,
          fragments.reduce((n, x) => n + x.c.count * x.c[key], 0) / c.count,
        );
      c.engagement = Math.max(...fragments.map((x) => x.c.engagement));
    }
    for (const x of fragments) {
      morale += x.a.morale * x.c.count;
      organization += x.a.organization * x.c.count;
      stamina += x.a.stamina * x.c.count;
    }
  }
  const count = Math.max(1, strength(real));
  real.organization = Math.min(100, organization / count);
  real.morale = Math.min(100, morale / count);
  real.stamina = Math.min(100, stamina / count);
  return real;
}
// Evaluate the common training report on a private roster. Reopening the
// report or loading a checkpoint must never add experience a second time.
export function fieldReport(w: World) {
  const view = { ...w, armies: structuredClone(w.armies) };
  settleBattle(view);
  return view;
}
function resultOf(
  p: NonNullable<MilitaryState["pending"]>,
  state: CareerState,
): BattleResult {
  const w = p.world,
    r = p.request;
  if (!w.result || w.phase !== "report")
    throw new Error("战役尚未结束，不能制造战果");
  const finished = r.plan ? fieldReport(w) : w;
  const won = w.result.winner === "sheng",
    armies = r.initialArmies.map((a) => {
      const after = homeArmy(finished, a);
      return {
        id: a.id,
        before: strength(a),
        survivors: strength(after),
        losses: strength(a) - strength(after),
        cohorts: structuredClone(after.cohorts),
      };
    });
  const carried = w.armies
    .filter((a) => a.factionId === "sheng")
    .reduce((n, a) => n + a.food * strength(a) * 0.01, 0);
  const depot = w.map.facilities
    .filter((f) => f.id === "pass" && f.owner === "sheng")
    .reduce((n, f) => n + f.food, 0);
  const foodReturned = Math.max(
    0,
    Math.min(
      r.committedFood,
      Math.floor(
        w.economy
          ? w.armies
              .filter((a) => a.factionId === "sheng")
              .reduce(
                (n, a) =>
                  n +
                  (a.cohorts.reduce(
                    (m, c) => m + (c.careerGroup ? c.count : 0),
                    0,
                  ) *
                    a.food) /
                    w.economy!.rations.capacity,
                0,
              )
          : carried + depot,
      ),
    ),
  );
  const baseMilitaryMerit = won
    ? 8 +
      Math.floor(
        (armies.reduce((n, a) => n + a.survivors, 0) /
          Math.max(
            1,
            armies.reduce((n, a) => n + a.before, 0),
          )) *
          4,
      )
    : 0;
  const appraisal = effect(state, "readiness", "frontierAppraisal");
  const militaryMerit =
    baseMilitaryMerit + Math.round((baseMilitaryMerit * appraisal) / 100);
  return {
    mode: "free",
    ...(r.campaign && { campaign: { ...r.campaign } }),
    ...(r.plan ? { plan: { ...r.plan } } : {}),
    requestId: r.id,
    month: r.lockedMonth,
    objective: r.objective.text,
    won,
    reason: w.result.reason,
    tick: w.tick,
    armies,
    foodUsed: r.committedFood - foodReturned,
    foodReturned,
    report: w.events.map((e) => `${e.tick}刻：${e.text}`),
    meritFacts: won
      ? [
          "完成军令 · " + r.objective.text,
          `实际存活${armies.reduce((n, a) => n + a.survivors, 0)}人，按兵员组保留经验`,
          ...(appraisal
            ? [`边镇考绩职责加成${appraisal}%，按战果评定并取整`]
            : []),
        ]
      : ["任务失败，真实损失及失败履历已记入军档"],
    militaryMerit,
  };
}
export const promotionMerit = (level: number) => 18 + (level - 2) * 14;
const retreatReason = "奉令收兵，保留当前战损，未完成军令。";
export function withdrawFromField(state: CareerState) {
  const s = structuredClone(state),
    p = pending(s);
  if (
    !p.request.plan ||
    p.phase !== "battle" ||
    !p.world.tick ||
    p.world.result
  )
    throw Error("仅在开战后方可收兵");
  finishBattle(p.world, "shuo", retreatReason);
  p.completion = structuredClone(p.world.result!);
  p.phase = "report";
  p.paused = true;
  return settleCareerBattle(s, p.request.id);
}
export function settleCareerBattle(
  state: CareerState,
  requestId: string,
): CareerState {
  const m = getMilitary(state);
  if (m.settledRequestIds.includes(requestId)) return state;
  const p = pending(state);
  if (requestId !== p.request.id || !requestId.startsWith("free-"))
    throw new Error("战役军令ID不匹配，训练营战绩不能计军功");
  validatePending(p, state);
  const r = resultOf(p, state),
    s = structuredClone(state),
    n = getMilitary(s);
  const opening = p.world.training?.opening?.sheng;
  if (opening && p.world.economy && opening.income === 0) {
    const used = Math.max(
      0,
      opening.money - p.world.economy.accounts.sheng.money,
    );
    const paid = Math.min(officeFunds(s), used);
    if (paid) payMilitary(s, paid);
  }
  if (r.campaign) {
    resolveCampaignBattle(s, r);
  } else
    for (const record of r.armies) {
      const index = n.armies.findIndex((a) => a.id === record.id),
        real = homeArmy(
          p.world,
          p.request.initialArmies.find((a) => a.id === record.id)!,
        );
      real.history.push({
        scenarioId: p.request.scenarioId,
        won: r.won,
        losses: record.losses,
        recruits: 0,
        training: 0,
        groups: record.cohorts.map((c) => ({
          id: c.id,
          troopType: c.troopType,
          survivors: c.count,
          losses: (c.battleStartCount ?? c.count) - c.count,
          experienceBefore: c.battleStartExperience ?? c.experience,
          experienceAfter: c.experience,
          training: c.training,
        })),
      });
      real.cohorts = structuredClone(
        record.cohorts.filter(
          (c, i) => c.count || (!record.survivors && i === 0),
        ),
      );
      if (
        r.won &&
        record.cohorts.some((c) => c.engagement) &&
        !real.honors.includes("临阵不退")
      )
        real.honors.push("临阵不退");
      real.battlesParticipated++;
      if (r.won) real.battlesWon++;
      real.orders = [];
      real.food = 0;
      delete real.charge;
      delete real.ambush;
      delete real.combat;
      n.armies[index] = real;
    }
  n.stores.food += r.foodReturned;
  n.reports.push(r);
  n.settledRequestIds.push(requestId);
  n.pending = null;
  s.player.militaryMerit += r.militaryMerit;
  s.player.trust = Math.max(
    0,
    Math.min(100, s.player.trust + (r.won ? 2 : -3)),
  );
  if (
    r.plan &&
    r.won &&
    n.office?.role === "command" &&
    n.office.level < 17 &&
    s.player.militaryMerit >= promotionMerit(n.office.level)
  ) {
    const o = n.office;
    o.level++;
    if (levelOf(s) < o.level) s.player.rankId = RANKS[o.level].id;
    o.id = "mil-office-" + s.month + "-command-" + o.level;
    o.appointedMonth = s.month;
    o.title = titles[o.level];
    o.monthlyBudget = 600 + o.level * 100;
    o.authorizedArmyIds = authorizedIds(n, o.level);
    log(
      s,
      "论功晋为" +
        RANKS[o.level].name +
        o.title +
        "，可调军团" +
        o.authorizedArmyIds.length +
        "支",
    );
  }
  s.ui.panel = r.campaign ? "" : "military";
  log(
    s,
    `${r.won ? "出征告捷" : "出征失利"}：${r.reason}；战损${r.armies.reduce((n, a) => n + a.losses, 0)}人，军功${r.militaryMerit}；军令${requestId}一次结算`,
  );
  return s;
}
export function releaseCommand(state: CareerState) {
  canAct(state);
  if (!jointAppointment(state)) throw Error("仅兼任可单独交还军职");
  const s = structuredClone(state);
  getMilitary(s).office = null;
  if (!inSession(s)) s.ap--;
  log(s, "交还军令，仍守文职。");
  return s;
}
export function jointVacancy(s: CareerState, level: number) {
  const o = s.expansion?.military.office;
  return (
    !s.player.positionId &&
    level >= jointLevel &&
    !!o &&
    level <= o.level &&
    o.role === "command"
  );
}
export function civilExperience(s: CareerState, level: number) {
  return (
    s.player.completedTasks >= POSITIONS[level].minCompleted ||
    (jointVacancy(s, level) &&
      s.player.militaryMerit >= promotionMerit(level - 1))
  );
}
export function returnToCivilOffice(
  state: CareerState,
  vacancyId: string,
): CareerState {
  office(state);
  canAct(state);
  if (state.player.positionId) throw Error("兼任期间请通过任用调职或交还军令");
  const offer = state.appointments.find(
    (o) =>
      o.id === vacancyId &&
      o.month <= state.month &&
      o.expiresMonth >= state.month &&
      !state.declinedOfferIds.includes(o.id),
  );
  const vacancy = state.expansion?.government?.vacancies?.find(
    (v) =>
      v.id === vacancyId &&
      !v.filled &&
      v.month <= state.month &&
      v.expiresMonth >= state.month,
  );
  const target = POSITIONS.find(
    (p) => p.id === (vacancy?.positionId ?? offer?.positionId),
  );
  if (!target) throw new Error("没有合法的在期文职空缺任命");
  const targetLevel = RANKS.findIndex((r) => r.id === target.rankId);
  if (
    !civilPath.includes(targetLevel) ||
    targetLevel > levelOf(state) ||
    state.player.abilities.administration < target.minAbility ||
    state.player.trust < Math.max(30, target.minTrust) ||
    state.player.discipline >= 3 ||
    !civilExperience(state, targetLevel)
  )
    throw new Error("返文职的政务能力、文职履历或任命资格不足");
  const s = structuredClone(state);
  const joint = jointVacancy(state, targetLevel);
  if (!joint) getMilitary(s).office = null;
  s.player.positionId = target.id;
  s.player.tenure = 0;
  if (!inSession(s)) s.ap--;
  s.appointments = [];
  log(
    s,
    joint
      ? "奉诏兼理" + target.name + "，保留原军令。"
      : `依文职空缺奉任${target.name}，移交全部军团与军权；文武履历并存，同一时刻仅一正式职位`,
  );
  return s.expansion?.government?.version === 1
    ? onGovernmentAppointment(s, vacancy?.id)
    : s;
}

const ensure = (condition: unknown, message: string): void => {
  if (!condition) throw new Error(`军务卷宗无效：${message}`);
};
const num = (v: unknown, min = 0, max = Number.MAX_SAFE_INTEGER): v is number =>
  typeof v === "number" && Number.isFinite(v) && v >= min && v <= max;
const int = (v: unknown, min = 0, max = Number.MAX_SAFE_INTEGER): v is number =>
  num(v, min, max) && Number.isSafeInteger(v);
const strings = (v: unknown): v is string[] =>
  Array.isArray(v) &&
  v.every((x) => typeof x === "string" && x.length > 0 && x.length < 2000) &&
  new Set(v).size === v.length;
function validateArmies(armies: Army[], seed: number) {
  // Strictly structural validation; never read training resources or records.
  const probe = createWorld("cangling", seed);
  probe.armies = structuredClone(armies);
  deserialize(serialize(probe));
}
function validateSimulation(p: NonNullable<MilitaryState["pending"]>) {
  const w = p.world;
  ensure(
    int(p.simulatedTicks, 0, p.request.maxTicks) && w.tick === p.simulatedTicks,
    "世界历时与实际固定步计数不符",
  );
  if (w.result) {
    ensure(
      p.completion &&
        p.completion.tick === p.simulatedTicks &&
        p.completion.winner === w.result.winner &&
        p.completion.reason === w.result.reason &&
        p.completion.tick === w.result.tick,
      "战果缺少实际演算结束事实或与世界不符",
    );
  } else ensure(p.completion === null, "未结束战役包含结算事实");
}
function validatePending(
  p: NonNullable<MilitaryState["pending"]>,
  s: CareerState,
) {
  ensure(p && typeof p === "object" && p.request && p.world, "待结算战役缺失");
  validateSimulation(p);
  const r = p.request,
    w = p.world,
    front = r.campaign && campaignBattle(s, r.campaign),
    o = front?.authority ?? getMilitary(s).office;
  if (front) {
    const e = w.economy,
      opening = w.training?.opening;
    ensure(
      JSON.stringify(r.plan) === JSON.stringify(front.plan) &&
        JSON.stringify(r.armyIds) ===
          JSON.stringify(front.authority.authorizedArmyIds) &&
        r.committedFood === 0 &&
        !w.theater &&
        !w.duel &&
        !w.longMarch &&
        e?.recruitment === "routed" &&
        e.regroupOnly === true &&
        e.forts.length === 0 &&
        e.convoys.length === 0 &&
        e.rations.capacity === 4 &&
        e.rations.load === 0.5 &&
        e.rations.price === 10 &&
        opening &&
        (opening.sheng.money === 300 ||
          opening.sheng.money === Math.min(300, officeFunds(s))) &&
        opening.shuo.money === 100 &&
        !opening.sheng.income &&
        !opening.shuo.income &&
        !e.accounts.sheng.income &&
        !e.accounts.shuo.income &&
        e.accounts.sheng.money + e.accounts.shuo.money <=
          opening.sheng.money + 100 &&
        (w.tick > 0 || JSON.stringify(opening) === JSON.stringify(e.accounts)),
      "省图兵额、经济或军令被改写",
    );
  }
  ensure(
    r.mode === "free" &&
      r.id ===
        `free-${s.seed}-${r.lockedMonth}-${getMilitary(s).nextRequest - 1}` &&
      r.lockedMonth === s.month,
    "自由军令模式、序号或锁月不匹配",
  );
  ensure(
    r.plan
      ? !!w.training &&
          !!w.economy &&
          r.plan.scenario === w.scenarioId &&
          r.plan.size === w.map.size &&
          r.plan.difficulty === w.difficulty &&
          r.plan.victory === r.objective.kind &&
          w.training.victory === r.plan.victory &&
          rulesOf(r.plan).target === r.objective.facilityId &&
          rulesOf(r.plan).limit === r.maxTicks &&
          r.maxTicks === w.training.limit &&
          r.objective.text === trainingMission(w).description &&
          r.seed === s.rng &&
          r.mapId === r.scenarioId
      : !w.training &&
          !w.economy &&
          r.scenarioId === "cangling" &&
          r.mapId === r.scenarioId &&
          r.objective?.kind === "defend" &&
          r.objective.facilityId === "pass" &&
          typeof r.objective.text === "string" &&
          r.maxTicks === 1800 &&
          int(r.seed, 0, 4294967295) &&
          int(r.committedFood),
    "目标或历时无效",
  );
  ensure(
    o?.role === "command" &&
      r.authorization?.officeId === o.id &&
      r.authorization.level === o.level &&
      JSON.stringify(r.authorization.armyIds) ===
        JSON.stringify(o.authorizedArmyIds),
    "军令授权与任书不符",
  );
  ensure(
    strings(r.armyIds) &&
      r.armyIds.length > 0 &&
      r.armyIds.every((id) => o!.authorizedArmyIds.includes(id)),
    "军团越权",
  );
  ensure(
    w.mode === undefined &&
      w.seed === r.seed &&
      w.scenarioId === r.scenarioId &&
      w.map.id === r.mapId &&
      ["deployment", "battle", "report"].includes(p.phase) &&
      p.phase === w.phase &&
      w.tick <= r.maxTicks &&
      !w.settled,
    "世界与自由军令或阶段不符",
  );
  ensure(
    typeof p.paused === "boolean" &&
      [0.5, 1, 2, 4].includes(p.speed) &&
      strings(p.selected) &&
      p.selected.every((id) =>
        w.armies.some((a) => a.factionId === "sheng" && a.id === id),
      ),
    "暂停、倍率或选军无效",
  );
  ensure(
    strings(w.armies.filter((a) => a.factionId === "sheng").map((a) => a.id)) &&
      (r.plan
        ? w.armies
            .filter((a) => a.factionId === "sheng")
            .every(
              (a) =>
                r.armyIds.includes(a.id) ||
                (/^wing-[1-9]\d*$/.test(a.id) &&
                  a.cohorts.every(
                    (c) => !!c.careerGroup || w.phase !== "deployment",
                  )) ||
                (w.phase !== "deployment" &&
                  (front
                    ? /^(regroup|detachment)-[1-9]\d*$/
                    : /^(levy|detachment)-[1-9]\d*$/
                  ).test(a.id)),
            )
        : JSON.stringify(
            w.armies.filter((a) => a.factionId === "sheng").map((a) => a.id),
          ) === JSON.stringify(r.armyIds)),
    "出现未授权友军",
  );
  if (front) {
    const enemies = w.armies.filter((a) => a.factionId === "shuo");
    const parts = enemies.flatMap((a) => a.cohorts);
    ensure(
      enemies.every(
        (a) =>
          /^free-enemy-[01]$/.test(a.id) ||
          (w.tick && /^(regroup|ai-detachment)-[1-9]\d*$/.test(a.id)),
      ) &&
        parts.every((c) =>
          front.enemy.troops.some(
            (_, i) => c.careerGroup === "free-enemy-" + i,
          ),
        ) &&
        front.enemy.troops.every((t, i) => {
          const units = parts.filter(
            (c) => c.careerGroup === "free-enemy-" + i,
          );
          return (
            units.every(
              (c) =>
                c.troopType === t.troopType && c.count <= c.battleStartCount!,
            ) &&
            units.reduce((sum, c) => sum + c.battleStartCount!, 0) === t.count
          );
        }),
      "敌军与省图记录不符",
    );
  } else
    ensure(
      w.armies.filter(
        (a) => a.factionId === "shuo" && !(r.plan && /^levy-\d+$/.test(a.id)),
      ).length === r.armyIds.length &&
        w.armies
          .filter(
            (a) =>
              a.factionId === "shuo" && !(r.plan && /^levy-\d+$/.test(a.id)),
          )
          .every((a, i) => a.id === `free-enemy-${i}`),
      "敌军剧本不匹配",
    );
  ensure(
    ["sheng", "shuo"].every((f) => {
      const r = w.resources[f as "sheng" | "shuo"];
      return r.food === 0 && r.recruits === 0 && r.equipment === 0;
    }) &&
      (!!r.plan ||
        w.map.facilities.every((f) =>
          num(
            f.food,
            0,
            ["pass", "city"].includes(f.id) ? r.armyIds.length * 200 : 0,
          ),
        )),
    "混入训练营免费库存或额外补给",
  );
  ensure(
    Array.isArray(r.initialArmies) &&
      r.initialArmies.length === r.armyIds.length,
    "战前兵员缺失",
  );
  ensure(
    r.committedFood ===
      (front ? 0 : r.initialArmies.reduce((n, a) => n + strength(a) + 200, 0)),
    "军粮调拨与实际军团不符",
  );
  ensure(
    JSON.stringify(r.initialArmies.map((a) => a.id)) ===
      JSON.stringify(r.armyIds),
    "军团与军令不符",
  );
  if (r.plan) {
    const known = new Set(
      r.initialArmies.flatMap((a) => a.cohorts.map((c) => c.id)),
    );
    const groups = w.armies
      .filter((a) => a.factionId === "sheng")
      .flatMap((a) => a.cohorts);
    ensure(
      groups.every((c) =>
        c.careerGroup
          ? known.has(c.careerGroup)
          : !front &&
            w.phase !== "deployment" &&
            /^(levy|detachment)-/.test(c.id),
      ),
      "战时征募编制无效",
    );
    for (const a of r.initialArmies) {
      ensure(
        JSON.stringify(a) ===
          JSON.stringify(
            front ? front.troops.find((t) => t.id === a.id) : army(s, a.id),
          ),
        "军档与任书不符",
      );
      for (const c of a.cohorts) {
        const parts = groups.filter((b) => b.careerGroup === c.id);
        ensure(
          parts.every(
            (b) =>
              b.troopType === c.troopType &&
              b.count <= b.battleStartCount! &&
              (w.tick > 0 || !front || b.count === b.battleStartCount) &&
              b.battleStartExperience === c.experience,
          ) && parts.reduce((n, b) => n + b.battleStartCount!, 0) === c.count,
          "拆合军后兵员来源不符",
        );
      }
    }
    deserialize(serialize({ ...w, mode: "training" }));
    const probe: World = {
      ...w,
      phase: "battle",
      result: null,
      review: [],
      events: [],
    };
    checkOutcome(probe);
    const withdrew =
      !probe.result &&
      w.tick > 0 &&
      w.result?.winner === "shuo" &&
      w.result.reason === retreatReason;
    ensure(
      (w.phase === "report") === !!w.result &&
        (withdrew || JSON.stringify(probe.result) === JSON.stringify(w.result)),
      "战果与军令不符",
    );
    return;
  }
  for (const a of r.initialArmies) {
    const current = w.armies.find((b) => b.id === a.id),
      roster = getMilitary(s).armies.find((b) => b.id === a.id);
    ensure(
      r.armyIds.includes(a.id) &&
        roster &&
        JSON.stringify(roster.cohorts) === JSON.stringify(a.cohorts) &&
        current &&
        current.cohorts.length === a.cohorts.length &&
        current.initialStrength === strength(a),
      "战前军档或兵员编制被改写",
    );
    for (const c of current!.cohorts) {
      const before = a.cohorts.find((b) => b.id === c.id);
      ensure(
        before &&
          c.count <= before.count &&
          c.battleStartCount === before.count &&
          c.battleStartExperience === before.experience,
        "兵员战损/经验起点不符",
      );
    }
  }
  deserialize(serialize({ ...w, mode: "training" }));
  if (w.result) {
    const pass = w.map.facilities.find((f) => f.id === "pass")!;
    const alive = w.armies.some(
      (a) =>
        a.factionId === "sheng" && strength(a) > 0 && a.status !== "routed",
    );
    ensure(
      w.phase === "report" &&
        w.result.tick === w.tick &&
        (w.result.winner === "sheng"
          ? w.tick >= r.maxTicks && pass.owner === "sheng" && alive
          : pass.owner === "shuo" ||
            !alive ||
            (w.tick >= r.maxTicks && pass.owner !== "sheng")),
      "胜负不符合真实世界目标",
    );
  } else
    ensure(w.phase !== "report" && w.tick < r.maxTicks, "战报缺少真实胜负");
}
export function validateMilitary(value: unknown, state: CareerState): void {
  ensure(value && typeof value === "object", "结构缺失");
  const m = value as MilitaryState;
  function finiteTree(v: unknown, depth = 0): void {
    ensure(depth < 50, "嵌套过深");
    if (typeof v === "number") ensure(Number.isFinite(v), "包含非有限数值");
    if (Array.isArray(v)) {
      ensure(
        v.length <= 30000 ||
          (v === m.pending?.world?.map?.cells && v.length <= 384 * 384),
        "列表过长",
      );
      for (const x of v) finiteTree(x, depth + 1);
    } else if (v && typeof v === "object")
      for (const x of Object.values(v)) finiteTree(x, depth + 1);
  }
  finiteTree(m);
  validateCampaign(state);
  ensure(
    m.version === 1 &&
      int(m.nextRequest, 1) &&
      m.stores &&
      num(m.stores.food) &&
      int(m.stores.recruits, 0, 300),
    "资源/序号损坏",
  );
  ensure(
    Array.isArray(m.armies) &&
      m.armies.length >= regularCount &&
      m.armies.length <= regularCount + raisedLimit(17) &&
      m.armies.every(
        (a, i) =>
          a.id === `free-army-${i}` &&
          a.factionId === "sheng" &&
          strength(a) <= 600,
      ),
    "国家军团编制损坏",
  );
  validateArmies(m.armies, state.seed);
  ensure(
    strings(m.monthlyActions) &&
      strings(m.settledRequestIds) &&
      Array.isArray(m.grants) &&
      new Set(m.grants.map((g) => g.id)).size === m.grants.length &&
      m.grants.every(
        (g) =>
          g.id === `grant-${g.month}` &&
          int(g.month, 1, state.month) &&
          int(g.amount, 1) &&
          typeof g.officeId === "string",
      ),
    "行动/拨款/结算标记损坏",
  );
  if (m.office) {
    const o = m.office;
    ensure(
      (state.player.positionId === null || jointAppointment(state)) &&
        int(o.level, 0, levelOf(state)) &&
        ["supply", "command"].includes(o.role) &&
        (o.role !== "command" || o.level >= 2) &&
        typeof o.id === "string" &&
        o.id === `mil-office-${o.appointedMonth}-${o.role}-${o.level}` &&
        typeof o.title === "string" &&
        int(o.appointedMonth, 1, state.month) &&
        int(o.monthlyBudget, 1) &&
        o.monthlyBudget === (o.role === "supply" ? 200 : 600 + o.level * 100) &&
        strings(o.authorizedArmyIds) &&
        JSON.stringify(o.authorizedArmyIds) ===
          JSON.stringify(o.role === "supply" ? [] : authorizedIds(m, o.level)),
      "军职与文武兼任资格或授权不符",
    );
  }
  if (m.formerCivil)
    ensure(
      POSITIONS.some((p) => p.id === m.formerCivil!.positionId) &&
        RANKS.some((r) => r.id === m.formerCivil!.rankId) &&
        int(m.formerCivil.tenure) &&
        int(m.formerCivil.month, 1, state.month),
      "原文职履历损坏",
    );
  ensure(
    Array.isArray(m.reports) &&
      m.reports.length === m.settledRequestIds.length &&
      new Set(m.reports.map((r) => r.requestId)).size === m.reports.length,
    "战报和结算ID不符",
  );
  for (const r of m.reports) {
    ensure(
      r.mode === "free" &&
        typeof r.requestId === "string" &&
        r.requestId.startsWith(`free-${state.seed}-`) &&
        m.settledRequestIds.includes(r.requestId) &&
        int(r.month, 1, state.month) &&
        typeof r.won === "boolean" &&
        typeof r.objective === "string" &&
        typeof r.reason === "string" &&
        int(r.tick, 1, r.plan ? rulesOf(r.plan).limit : 1800) &&
        int(r.foodUsed) &&
        int(r.foodReturned) &&
        int(r.militaryMerit, 0, 14) &&
        (r.won || r.militaryMerit === 0) &&
        Array.isArray(r.report) &&
        r.report.every((x) => typeof x === "string") &&
        Array.isArray(r.meritFacts) &&
        r.meritFacts.every((x) => typeof x === "string") &&
        Array.isArray(r.armies),
      "战报字段损坏",
    );
    for (const a of r.armies)
      ensure(
        (r.campaign
          ? /^province-\d+-\d+$/.test(a.id) &&
            a.id.startsWith(r.campaign.group + "-") &&
            /^enemy-\d+$/.test(r.campaign.enemy)
          : m.armies.some((b) => b.id === a.id)) &&
          int(a.before, 1, r.campaign ? 100000 : 600) &&
          int(a.survivors, 0, a.before) &&
          int(a.losses) &&
          a.before === a.survivors + a.losses &&
          Array.isArray(a.cohorts) &&
          a.cohorts.reduce((n, c) => n + c.count, 0) === a.survivors &&
          a.cohorts.every(
            (c) =>
              int(c.count) &&
              num(c.experience, 0, 100) &&
              num(c.training, 0, 100) &&
              num(c.equipment, 0, 100),
          ),
        "战报战损/幸存经验不守恒",
      );
  }
  if (m.pending) {
    ensure(
      !m.settledRequestIds.includes(m.pending.request?.id),
      "待结算ID已经发奖",
    );
    validatePending(m.pending, state);
  } else ensure(m.pending === null, "待结算字段无效");
}
