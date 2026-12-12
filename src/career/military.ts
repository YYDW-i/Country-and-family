import type { Army, OrderKind, Point, World } from "../core/types";
import type { CareerState } from "./types";
import type {
  BattleRequest,
  BattleResult,
  MilitaryState,
} from "./militaryTypes";
import { POSITIONS, RANKS } from "./catalog";
import { createWorld, strength } from "../core/world";
import { step } from "../core/engine";
import { issueOrder, issueAttack, issueAmbushAttack } from "../core/commands";
import { updateIntelligence } from "../systems/intelligence";
import { finishBattle } from "../systems/campaign";
import { passable } from "../systems/map";
import { serialize, deserialize } from "../persistence/save";
import { specialtyEffects } from "./life";
import type { Duty } from "./lifeTypes";
import { onGovernmentAppointment } from "./government";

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
const limitFor = (level: number) =>
  level < 2 ? 0 : Math.min(8, 1 + Math.floor((level - 2) / 2));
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
function canAct(s: CareerState) {
  if (s.expansion?.life?.ending)
    throw new Error("生涯已经写成终章，不能再办理军务");
  if (getMilitary(s).pending)
    throw new Error("战役进行中，外层月历与军营事务已锁定");
  if (s.ap < 1) throw new Error("本月行动点已用尽");
  if (
    s.ap === 1 &&
    (s.tasks.some(
      (t) => t.urgent && ["pending", "review", "overdue"].includes(t.status),
    ) ||
      s.expansion?.government?.dockets?.some(
        (t) => t.urgent && ["pending", "overdue"].includes(t.status),
      ))
  )
    throw new Error("最后一点行动须留给紧急公务");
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
function makeRoster(seed: number): Army[] {
  const template = createWorld("dongan", seed).armies.filter(
    (a) => a.factionId === "sheng",
  );
  return template.map((a, i) => ({
    ...a,
    id: `free-army-${i}`,
    name: [
      "守隘营",
      "长风营",
      "穿云营",
      "骁骑营",
      "武卫营",
      "虎贲营",
      "镇远营",
      "神策营",
    ][i],
    cohorts: [
      {
        id: `free-cohort-${i}`,
        troopType: a.cohorts[0].troopType,
        count: 600,
        training: 45,
        experience: 10,
        equipment: 65,
        engagement: 0,
      },
    ],
    position: { x: 23, y: 70 },
    initialStrength: 600,
    formationStrength: 600,
    food: 0,
    history: [],
    founded: "朝廷边军现役编制",
  }));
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
  const m = getMilitary(state),
    level = levelOf(state);
  if (m.office?.role === role && m.office.level === level) return state;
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
  const s = structuredClone(state),
    n = getMilitary(s);
  if (s.player.positionId)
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
    authorizedArmyIds:
      role === "command"
        ? n.armies.slice(0, limitFor(level)).map((a) => a.id)
        : [],
    monthlyBudget: role === "supply" ? 200 : 600 + level * 100,
  };
  s.player.positionId = null;
  s.player.tenure = 0;
  s.ap--;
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
export function requestMilitaryFunding(
  state: CareerState,
  amount: number,
): CareerState {
  const o = office(state),
    m = getMilitary(state),
    id = `grant-${state.month}`;
  if (!Number.isSafeInteger(amount) || amount <= 0 || amount > o.monthlyBudget)
    throw new Error("请求超过上级批准月度拨款额度");
  if (m.grants.some((g) => g.id === id)) return state;
  canAct(state);
  if (state.treasury.national < amount)
    throw new Error("国库余额不足，不能凭空增发军费");
  const s = structuredClone(state);
  s.ap--;
  s.treasury.national -= amount;
  s.treasury.military += amount;
  getMilitary(s).grants.push({ id, month: s.month, amount, officeId: o.id });
  log(s, `上级批准国库拨军费${amount}两，国库与军费等额划转`);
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
  if (state.treasury.military < cost) throw new Error("军费不足以采购粮草");
  const s = structuredClone(state);
  s.ap--;
  s.treasury.military -= cost;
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
  if (!strength(a) || state.treasury.military < cost || m.stores.food < food)
    throw new Error("训练需要实际军费、粮草及在编兵员");
  const s = structuredClone(state);
  s.ap--;
  s.treasury.military -= cost;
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
    c.training = Math.min(100, c.training + 4 * (1 + bonus / 100));
  }
  log(s, `${a.name}操练：军费${cost}两、军粮${food}份、行动1；本月已登记`);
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
  if (!strength(a) || state.treasury.military < cost || m.stores.food < food)
    throw new Error("军营休整需要实际军费、军粮与在编兵员");
  const s = structuredClone(state),
    n = getMilitary(s),
    real = army(s, id);
  s.ap--;
  s.treasury.military -= cost;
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
    `${a.name}付费休整：军费${cost}两、粮${food}份、行动1；只恢复组织士气体力，阵亡者与经验不变`,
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
    state.treasury.military < cost
  )
    throw new Error("军费、粮草或有限后备新兵不足");
  const s = structuredClone(state);
  s.ap--;
  s.treasury.military -= cost;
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
export function beginCareerBattle(
  state: CareerState,
  ids?: string[],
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
  s.ap--;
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
  const request: BattleRequest = {
    mode: "free",
    id: `free-${s.seed}-${s.month}-${n.nextRequest++}`,
    scenarioId: "cangling",
    mapId: "cangling",
    armyIds: [...chosen],
    authorization: {
      officeId: o.id,
      level: o.level,
      armyIds: [...o.authorizedArmyIds],
    },
    objective: {
      kind: "defend",
      facilityId: "pass",
      text: "守住苍梧隘至第1800刻接防；军团全部溃散或关隘失守即失败",
    },
    seed: s.rng,
    lockedMonth: s.month,
    maxTicks: 1800,
    initialArmies: structuredClone(chosen.map((id) => army(s, id))),
    committedFood: food,
  };
  const w = createWorld(request.scenarioId, request.seed);
  delete w.mode;
  const enemyTemplate = w.armies.find((a) => a.factionId === "shuo")!,
    occupied: Point[] = [];
  const friends = request.initialArmies.map((a, i) => {
    const fresh = structuredClone(a);
    fresh.position = freePosition(
      w,
      { x: 33 - (i % 3) * 6, y: 27 + Math.floor(i / 3) * 6 },
      occupied,
    );
    fresh.food = 100;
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
    delete fresh.strengthRoutTriggered;
    delete fresh.rallyBlockedSupportIds;
    for (const c of fresh.cohorts) {
      c.battleStartCount = c.count;
      c.battleStartExperience = c.experience;
    }
    return fresh;
  });
  const enemies = chosen.map((_, i) => {
    const a = structuredClone(enemyTemplate);
    a.id = `free-enemy-${i}`;
    a.name = `北朔前哨${i + 1}`;
    a.position = freePosition(
      w,
      { x: 43 + (i % 3) * 6, y: 27 + Math.floor(i / 3) * 6 },
      occupied,
    );
    a.cohorts = [
      {
        id: `free-enemy-cohort-${i}`,
        troopType: "lightInfantry",
        count: 500,
        training: 42,
        experience: 12,
        equipment: 55,
        engagement: 0,
        battleStartCount: 500,
        battleStartExperience: 12,
      },
    ];
    a.initialStrength = 500;
    a.formationStrength = 500;
    return a;
  });
  w.armies = [...friends, ...enemies];
  w.phase = "deployment";
  w.resources = {
    sheng: { food: 0, equipment: 0, recruits: 0 },
    shuo: { food: 0, equipment: 0, recruits: 0 },
  };
  // Remove training's free depot stocks; both sides have finite mission supplies.
  for (const f of w.map.facilities)
    f.food =
      f.id === "pass"
        ? chosen.length * 200
        : f.id === "city"
          ? enemies.length * 200
          : 0;
  w.events = [
    {
      tick: 0,
      text: `军令${request.id}：${request.objective.text}；仅${chosen.length}支获准军团`,
    },
  ];
  updateIntelligence(w);
  // Core observations use optional properties set to undefined; omit them in
  // career snapshots so the strict JSON tree validator accepts every phase.
  const serialWorld = JSON.parse(JSON.stringify(w)) as World;
  n.stores.food -= food;
  n.monthlyActions.push(`battle-${s.month}`);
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
  n.phase = "battle";
  n.world.phase = "battle";
  n.paused = false;
  return s;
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
    if (!p.world.result && p.world.tick >= p.request.maxTicks) {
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
  authorized(state, ids);
  if (ids.some((id) => !p.request.armyIds.includes(id)))
    throw new Error("军团未获本次战役授权");
  if (
    ![
      "move",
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
function resultOf(
  p: NonNullable<MilitaryState["pending"]>,
  state: CareerState,
): BattleResult {
  const w = p.world,
    r = p.request;
  if (!w.result || w.phase !== "report")
    throw new Error("战役尚未结束，不能制造战果");
  const won = w.result.winner === "sheng",
    armies = r.initialArmies.map((a) => {
      const after = w.armies.find((b) => b.id === a.id)!;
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
    Math.min(r.committedFood, Math.floor(carried + depot)),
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
          "奉合法军令守住苍梧隘",
          `实际存活${armies.reduce((n, a) => n + a.survivors, 0)}人，按兵员组保留经验`,
          ...(appraisal
            ? [`边镇考绩职责加成${appraisal}%，按真实守隘成绩评定并取整`]
            : []),
        ]
      : ["任务失败，真实损失及失败履历已记入军档"],
    militaryMerit,
  };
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
  for (const record of r.armies) {
    const index = n.armies.findIndex((a) => a.id === record.id),
      real = structuredClone(p.world.armies.find((a) => a.id === record.id)!);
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
  s.ui.panel = "military";
  log(
    s,
    `${r.won ? "守隘告捷" : "守隘失利"}：${r.reason}；战损${r.armies.reduce((n, a) => n + a.losses, 0)}人，军功${r.militaryMerit}；军令${requestId}一次结算`,
  );
  return s;
}
export function returnToCivilOffice(
  state: CareerState,
  vacancyId: string,
): CareerState {
  office(state);
  canAct(state);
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
    targetLevel > levelOf(state) ||
    state.player.abilities.administration < target.minAbility ||
    state.player.trust < Math.max(30, target.minTrust) ||
    state.player.discipline >= 3 ||
    state.player.completedTasks < target.minCompleted
  )
    throw new Error("返文职的政务能力、文职履历或任命资格不足");
  const s = structuredClone(state);
  getMilitary(s).office = null;
  s.player.positionId = target.id;
  s.player.rankId = target.rankId;
  s.player.tenure = 0;
  s.ap--;
  s.appointments = [];
  log(
    s,
    `依文职空缺奉任${target.name}，移交全部军团与军权；文武履历并存，同一时刻仅一正式职位`,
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
    o = getMilitary(s).office;
  ensure(
    r.mode === "free" &&
      r.id ===
        `free-${s.seed}-${r.lockedMonth}-${getMilitary(s).nextRequest - 1}` &&
      r.lockedMonth === s.month,
    "自由军令模式、序号或锁月不匹配",
  );
  ensure(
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
      p.selected.every((id) => r.armyIds.includes(id)),
    "暂停、倍率或选军无效",
  );
  ensure(
    strings(w.armies.filter((a) => a.factionId === "sheng").map((a) => a.id)) &&
      JSON.stringify(
        w.armies.filter((a) => a.factionId === "sheng").map((a) => a.id),
      ) === JSON.stringify(r.armyIds),
    "出现未授权友军",
  );
  ensure(
    w.armies.filter((a) => a.factionId === "shuo").length ===
      r.armyIds.length &&
      w.armies
        .filter((a) => a.factionId === "shuo")
        .every((a, i) => a.id === `free-enemy-${i}`),
    "敌军剧本不匹配",
  );
  ensure(
    ["sheng", "shuo"].every((f) => {
      const r = w.resources[f as "sheng" | "shuo"];
      return r.food === 0 && r.recruits === 0 && r.equipment === 0;
    }) &&
      w.map.facilities.every((f) =>
        num(
          f.food,
          0,
          ["pass", "city"].includes(f.id) ? r.armyIds.length * 200 : 0,
        ),
      ),
    "混入训练营免费库存或额外补给",
  );
  ensure(
    Array.isArray(r.initialArmies) &&
      r.initialArmies.length === r.armyIds.length,
    "战前兵员缺失",
  );
  ensure(
    r.committedFood ===
      r.initialArmies.reduce((n, a) => n + strength(a) + 200, 0),
    "军粮调拨与实际军团不符",
  );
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
      ensure(v.length <= 30000, "列表过长");
      for (const x of v) finiteTree(x, depth + 1);
    } else if (v && typeof v === "object")
      for (const x of Object.values(v)) finiteTree(x, depth + 1);
  }
  finiteTree(m);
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
      m.armies.length === 8 &&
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
      state.player.positionId === null &&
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
        o.authorizedArmyIds.length ===
          (o.role === "supply" ? 0 : limitFor(o.level)) &&
        o.authorizedArmyIds.every((id, i) => id === m.armies[i].id),
      "军职与唯一职位或授权不符",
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
        int(r.tick, 1, 1800) &&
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
        m.armies.some((b) => b.id === a.id) &&
          int(a.before, 1, 600) &&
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
