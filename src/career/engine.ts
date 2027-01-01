import { spendStrength } from "./vitality";
import { centralIncome, levelOfOffice } from "./mandate";
import { jointLevel } from "./authority";
import {
  preparePetition,
  petitionFor,
  petitionChoice,
  benefits,
  petitionEchoes,
} from "./petitions";
import {
  nextCivil,
  previousCivil,
  BACKGROUNDS,
  FOCUSES,
  POSITIONS,
  RANKS,
} from "./catalog";
import { salaryFor } from "./grades";
import { economy, artisanWages } from "./departments";
import { clockIn } from "./workday";
import { eligibleForOffice, onGovernmentAppointment } from "./government";
import { specialtyEffects } from "./life";
import type {
  Abilities,
  Ability,
  AppointmentOffer,
  Budget,
  CareerPerson,
  CareerState,
  CareerTask,
  CountyIndicators,
  CreateCareerOptions,
  MonthPreview,
  Position,
} from "./types";

const clamp = (n: number, min = 0, max = 100) =>
  Math.max(min, Math.min(max, n));
export const emptyBudget = (): Budget => ({
  relief: 0,
  works: 0,
  security: 0,
  school: 0,
  reserve: 0,
});
export const currentPosition = (state: CareerState) =>
  POSITIONS.find((p) => p.id === state.player.positionId);
const unresolved = (t: CareerTask) =>
  ["pending", "review", "overdue"].includes(t.status);
const clone = (state: CareerState) => structuredClone(state);
const log = (
  s: CareerState,
  kind: CareerState["history"][number]["kind"],
  text: string,
) => {
  s.history.push({
    id: `log-${s.month}-${s.history.length}`,
    month: s.month,
    kind,
    text,
  });
};
function random(s: { rng: number }): number {
  s.rng = (Math.imul(s.rng, 1664525) + 1013904223) >>> 0;
  return s.rng / 4294967296;
}
function action(s: CareerState) {
  if (s.expansion?.military.pending)
    throw new Error("战役进行中，外层行动已锁定");
  if (s.expansion?.life.ending) throw new Error("生涯已结束，请读取旧卷宗继续");
  if (s.ap <= 0) throw new Error("本月时段已用尽");
}
function abilities(value: number): Abilities {
  return {
    learning: value,
    administration: value,
    leadership: value,
    social: value,
    insight: value,
  };
}
function makePeople(s: CareerState): CareerPerson[] {
  const names = [
    "陆景行",
    "顾清和",
    "许怀瑾",
    "沈怀远",
    "林知衡",
    "周砚秋",
    "宋明仪",
    "程守言",
    "杨望舒",
    "陈子瑜",
    "何静川",
    "赵明远",
    "吴思齐",
    "郑清晏",
    "王承安",
    "李昭宁",
    "徐文渊",
    "谢怀玉",
    "孟知微",
    "苏行简",
    "杜长风",
    "江如晦",
    "方守正",
    "陶望山",
  ];
  const people: CareerPerson[] = names.map((name, i) => ({
    id: `person-${i}`,
    name,
    age: [1, 6, 8, 15, 18, 21, 23].includes(i)
      ? 19 + Math.floor(random(s) * 4)
      : 24 + Math.floor(random(s) * 36),
    historical: false,
    prototype: "",
    abilities: Object.fromEntries(
      FOCUSES.map((a) => [a.id, 35 + Math.floor(random(s) * 40)]),
    ) as Abilities,
    trust: 30,
    affection: 20,
    personality: ["谨慎", "务实", "细致", "直率"][i % 4],
    stance: ["民生", "法度", "工务"][i % 3],
    positionId: `npc-office-${i}`,
    location:
      i < 12
        ? "临川县"
        : i < 16
          ? "京城"
          : i < 20
            ? "边镇"
            : i < 22
              ? "永安县"
              : "临江县",
    availableMonth: 1,
    met: i < 3,
    specialty: ["地方治理", "工务协调", "账务复核", "考绩审查"][i % 4],
  }));
  people.push(
    {
      id: "xiao-he",
      name: "萧何",
      age: 38,
      historical: true,
      prototype: "西汉萧何，治理关中、保障后方；本作采用跨时代架空同世设定",
      abilities: {
        learning: 89,
        administration: 96,
        leadership: 62,
        social: 82,
        insight: 90,
      },
      trust: 30,
      affection: 20,
      personality: "沉稳",
      stance: "法度",
      positionId: "historical-finance-adviser",
      location: "临川县",
      availableMonth: 1,
      met: true,
      specialty: "度支有方：账务复核见长；无任命不产生财政加成",
    },
    {
      id: "zhuge-liang",
      name: "诸葛亮",
      age: 32,
      historical: true,
      prototype: "蜀汉诸葛亮，整顿吏治、主持军政；本作采用跨时代架空同世设定",
      abilities: {
        learning: 96,
        administration: 97,
        leadership: 88,
        social: 78,
        insight: 96,
      },
      trust: 30,
      affection: 20,
      personality: "审慎",
      stance: "民生",
      positionId: "historical-policy-adviser",
      location: "临川县",
      availableMonth: 1,
      met: true,
      specialty: "综理政务：政务规划见长；无任命不产生委托加成",
    },
  );
  return people;
}
export function generateTasks(s: CareerState) {
  if (!s.player.positionId) return;
  const level = POSITIONS.findIndex((p) => p.id === s.player.positionId);
  const kinds: CareerTask["kind"][] = [
    "ledger",
    "documents",
    "warehouse",
    "patrol",
    "works",
    "governance",
  ];
  const titles = [
    "秋粮账册复核",
    "公文时限整理",
    "仓房领用清册",
    "市集巡查回报",
    "东堤工料核验",
    "县务收支核查",
  ];
  for (let i = 0; i < 3; i++) {
    if (s.tasks.some((t) => t.id === `task-${s.seed}-${s.month}-${level}-${i}`))
      continue;
    const kind =
      i === 0 ? kinds[Math.min(level, 5)] : i === 1 ? "ledger" : "documents";
    const recorded = 100 + Math.floor(random(s) * 250);
    const difference = 2 + Math.floor(random(s) * 15);
    const received = recorded - difference;
    const first = Math.floor(received * 0.4),
      second = Math.floor(received * 0.3);
    s.tasks.push({
      id: `task-${s.seed}-${s.month}-${level}-${i}`,
      templateId: `${kind}-reconcile`,
      kind,
      title:
        i === 0
          ? titles[Math.min(level, 5)]
          : i === 1
            ? "税粮凭证复核"
            : "往来公文清点",
      description:
        "对照申报数与三张实收凭证，核定差额；如实上呈或委托官署复核。核验不直接创造钱粮。",
      month: s.month,
      dueMonth: s.month,
      urgent: i === 0,
      status: "pending",
      ledger: {
        recorded,
        received,
        vouchers: [first, second, received - first - second],
      },
      answer: null,
      result: "",
      assignedPersonId: null,
      attempts: 0,
      resolvedMonth: null,
    });
    if (i === 0) preparePetition(s, s.tasks.at(-1)!);
  }
}
function refreshAppointments(s: CareerState) {
  if ((s.month - 1) % 3 !== 0) return;
  const current = POSITIONS.findIndex((p) => p.id === s.player.positionId);
  const rank = RANKS.findIndex((r) => r.id === s.player.rankId);
  const targets: { index: number; kind: AppointmentOffer["kind"] }[] = [];
  const maxLevel = s.expansion ? 17 : 5;
  if (current < 0)
    targets.push({
      index: previousCivil(Math.min(rank, maxLevel) + 1),
      kind: "reappointment",
    });
  else {
    if (current < maxLevel)
      targets.push({ index: nextCivil(current), kind: "promotion" });
    if (!s.expansion) targets.push({ index: current, kind: "transfer" });
    if (current > 0 && s.player.discipline >= 3)
      targets.push({ index: previousCivil(current), kind: "demotion" });
  }
  s.appointments = targets.map(({ index, kind }) => ({
    id: `offer-${s.month}-${POSITIONS[index].id}-${kind}`,
    positionId: POSITIONS[index].id,
    rankId: POSITIONS[index].rankId,
    month: s.month,
    expiresMonth: s.month + 2,
    kind,
  }));
}
export function createCareer(options: CreateCareerOptions): CareerState {
  if (!options.name.trim() || options.name.trim().length > 24)
    throw new Error("姓名须为1至24字");
  if (
    !["male", "female"].includes(options.gender) ||
    !BACKGROUNDS.some((b) => b.id === options.background) ||
    !FOCUSES.some((f) => f.id === options.focus)
  )
    throw new Error("角色选项无效");
  const seed = options.seed ?? 20261211;
  if (!Number.isSafeInteger(seed) || seed < 0 || seed > 4294967295)
    throw new Error("随机种子无效");
  const base = abilities(30);
  base[options.focus] += 10;
  if (options.background === "scholar") {
    base.learning += 5;
    base.administration += 5;
  }
  if (options.background === "farmer") {
    base.administration += 5;
    base.insight += 5;
  }
  if (options.background === "merchant") {
    base.social += 10;
  }
  if (options.background === "soldier") {
    base.leadership += 10;
  }
  const state: CareerState = {
    mode: "free",
    schemaVersion: 1,
    seed,
    rng: seed,
    month: 1,
    ap: 4,
    player: {
      id: "player",
      name: options.name.trim(),
      gender: options.gender,
      background: options.background,
      focus: options.focus,
      age: 20,
      abilities: base,
      rankId: RANKS[0].id,
      positionId: POSITIONS[0].id,
      tenure: 0,
      merit: 0,
      trust: 35,
      completedTasks: 0,
      discipline: 0,
      health: 100,
      stress: 0,
      militaryMerit: 0,
    },
    treasury: {
      household: options.background === "merchant" ? 60 : 30,
      county: 1240,
      national: 0,
      military: 0,
    },
    county: { livelihood: 55, security: 60, waterworks: 50, education: 45 },
    budget: emptyBudget(),
    tasks: [],
    people: [],
    appointments: [],
    declinedOfferIds: [],
    history: [],
    monthlyLedger: [],
    lastSettledMonth: 0,
    ui: {
      scene: "office",
      panel: "",
      selectedPersonId: "xiao-he",
      draft: { taskId: "", answer: "", budget: emptyBudget(), saveName: "" },
    },
  };
  state.people = makePeople(state);
  generateTasks(state);
  refreshAppointments(state);
  return state;
}
export function resolveTask(
  state: CareerState,
  taskId: string,
  choice: "verify" | "report" | "delegate" | "petition",
  answer?: number,
): CareerState {
  const task = state.tasks.find((t) => t.id === taskId);
  if (!task) throw new Error("公务不存在");
  if (!unresolved(task)) return state;
  if (task.status === "review" && choice === "verify" && task.answer === answer)
    return state;
  if (!currentPosition(state)) throw new Error("当前没有处理公务的职务权限");
  if (
    petitionFor(task)
      ? choice !== "petition"
      : !["verify", "report", "delegate"].includes(choice)
  )
    throw new Error("公务选项无效");
  if (
    choice === "verify" &&
    (!Number.isSafeInteger(answer) || Math.abs(answer!) > 1000000)
  )
    throw new Error("请填写有效差额");
  const s = clone(state),
    t = s.tasks.find((t) => t.id === taskId)!;
  clockIn(s);
  spendStrength(s, 4);
  t.attempts++;
  t.resolvedMonth = s.month;
  if (choice === "petition") {
    const [decision, key] = petitionChoice(t, answer!);
    t.answer = answer!;
    t.status = "completed";
    const before = s.county[key];
    s.county[key] = clamp(before + 3);
    t.result =
      decision +
      " · " +
      benefits[key] +
      " +" +
      (s.county[key] - before) +
      "，下月可在指引回看后续。";
    s.player.merit += 8;
    s.player.trust = clamp(s.player.trust + 3);
    s.player.completedTasks++;
    s.player.abilities.administration = clamp(
      s.player.abilities.administration + 2,
    );
    s.player.abilities.social = clamp(s.player.abilities.social + 1);
  } else if (choice === "verify") {
    t.answer = answer!;
    if (answer === t.ledger.recorded - t.ledger.received) {
      t.status = "completed";
      t.result = "凭证相符，差额已核实，按职权提交复核报告";
      s.player.merit += 8;
      s.player.trust = clamp(s.player.trust + 3);
      s.player.completedTasks++;
      s.player.abilities.administration = clamp(
        s.player.abilities.administration + 2,
      );
      s.player.abilities.insight = clamp(s.player.abilities.insight + 1);
    } else {
      t.status = "review";
      t.result = "差额有误，退回复查；可重新核验或上呈";
      s.player.merit = Math.max(0, s.player.merit - 2);
      s.player.trust = clamp(s.player.trust - 2);
      s.player.stress = clamp(s.player.stress + 3);
    }
  } else if (choice === "report") {
    t.status = "reported";
    t.result = "已如实上呈，由有权上级安排复查；未计入合格核验履历";
    s.player.trust = clamp(s.player.trust + 1);
    s.player.abilities.administration = clamp(
      s.player.abilities.administration + 1,
    );
  } else {
    const position = currentPosition(s)!;
    const already = s.tasks.filter(
      (x) => x.resolvedMonth === s.month && x.status === "delegated",
    ).length;
    // 书办只能把紧急文书交上级安排，不能私自调人或动用县库。
    if (already >= Math.max(1, position.delegation))
      throw new Error("本月官署可用委派人力已满");
    const colleague = s.people.find(
      (p) => p.location === position.location && !p.historical,
    )!;
    t.status = "delegated";
    t.assignedPersonId =
      position.delegation === 0 ? position.superiorId : colleague.id;
    const reduction = s.expansion
      ? Math.min(
          20,
          specialtyEffects(s, "finance").find(
            (e) => e.effect === "ledgerRiskReduction",
          )?.value ?? 0,
        )
      : 0;
    const failureRisk =
      1 - Math.min(0.9, 0.5 + colleague.abilities.administration / 250);
    const success = random(s) < 1 - failureRisk * (1 - reduction / 100);
    t.result = success
      ? "官署人力已接办并复核，责任仍由本官承担"
      : "官署已接办，预计延期；月结记录复查责任";
    if (reduction > 0)
      t.result += `；萧何按财政职责将核账差错风险降低${reduction}%`;
    if (success) {
      s.player.merit += 5;
      s.player.completedTasks++;
      s.player.trust = clamp(s.player.trust + 1);
    } else {
      s.player.discipline++;
      s.player.trust = clamp(s.player.trust - 2);
    }
  }
  log(s, "task", `${t.title}：${t.result}`);
  return s;
}
export function previewMonth(state: CareerState): MonthPreview {
  const wages = state.expansion ? artisanWages(state) : 0,
    a = state.expansion?.government.affairs;
  const salary = salaryFor(state),
    householdCost = Math.min(state.treasury.household + salary, 6);
  const inMinistry = !!state.expansion && levelOfOffice(state) >= 16;
  const countyIncome = inMinistry
      ? centralIncome
      : state.expansion?.government?.bureau
        ? economy(state).income
        : 120,
    allocated =
      state.budget.relief +
      state.budget.works +
      state.budget.security +
      state.budget.school;
  const capital = state.expansion?.government.officeLocationId === "capital";
  const nationalExpense = capital ? allocated : 0,
    countyExpense = capital ? 0 : allocated;
  if (nationalExpense > state.treasury.national)
    throw new Error("国库余额不足，不能结算");
  if (countyExpense > state.treasury.county + countyIncome)
    throw new Error("县库余额不足，不能结算");
  const overdueTaskIds = state.tasks
    .filter(
      (t) =>
        unresolved(t) && t.dueMonth <= state.month && t.status !== "overdue",
    )
    .map((t) => t.id);
  const effects: CountyIndicators = {
    livelihood: Math.floor(state.budget.relief / 20),
    security: Math.floor(state.budget.security / 20),
    waterworks: Math.floor(state.budget.works / 20),
    education: Math.floor(state.budget.school / 20),
  };
  for (const key of Object.keys(effects) as (keyof CountyIndicators)[])
    effects[key] = clamp(state.county[key] + effects[key]) - state.county[key];
  return {
    month: state.month,
    salary,
    householdCost,
    countyIncome,
    countyExpense,
    nationalExpense,
    ...(state.expansion
      ? {
          publicPaid:
            wages +
            (a?.month === state.month ? a.paid : 0) +
            (state.expansion.government.mandate?.receipts ?? [])
              .filter((r) => r.month === state.month)
              .reduce((n, r) => n + r.amount, 0) +
            (state.expansion.government.bureau?.ledger ?? [])
              .filter(
                (r) => r.month === state.month && r.account !== "military",
              )
              .reduce((n, r) => n + r.cost, 0) +
            state.expansion.government.records
              .filter((r) => r.month === state.month)
              .reduce((n, r) => n + r.cost, 0) +
            state.expansion.life.publicLedger
              .filter((r) => r.month === state.month)
              .reduce((n, r) => n + r.amount, 0),
          publicReceived:
            (a?.month === state.month ? a.received : 0) +
            (state.expansion.government.bureau?.ledger ?? [])
              .filter(
                (r) => r.month === state.month && r.account !== "military",
              )
              .reduce((n, r) => n + r.grant, 0),
        }
      : {}),
    delegationCost: 0,
    overdueTaskIds,
    countyEffects: effects,
    householdAfter: state.treasury.household + salary - householdCost,
    countyAfter:
      state.treasury.county +
      (inMinistry ? 0 : countyIncome) -
      countyExpense -
      (inMinistry || capital ? 0 : wages),
    warnings: overdueTaskIds.length
      ? [
          `${overdueTaskIds.length}件公务未办，月结后登记逾期并复查，不会立即终结生涯`,
        ]
      : [],
  };
}
export function advanceMonth(
  state: CareerState,
  expectedMonth: number,
): CareerState {
  if (state.expansion?.military.pending)
    throw new Error("战役尚未结算，外层月份锁定");
  if (state.expansion?.life.ending) throw new Error("生涯已结束");
  if (!Number.isSafeInteger(expectedMonth) || expectedMonth < 1)
    throw new Error("确认月份无效");
  if (expectedMonth <= state.lastSettledMonth) return state;
  if (expectedMonth !== state.month)
    throw new Error("月份预览已过期，请重新确认");
  const preview = previewMonth(state),
    s = clone(state);
  s.treasury.household = preview.householdAfter;
  s.treasury.county = preview.countyAfter;
  s.treasury.national -= preview.nationalExpense ?? 0;
  for (const key of Object.keys(s.county) as (keyof CountyIndicators)[])
    s.county[key] += preview.countyEffects[key];
  for (const id of preview.overdueTaskIds)
    s.tasks.find((t) => t.id === id)!.status = "overdue";
  if (preview.overdueTaskIds.length) {
    s.player.discipline++;
    s.player.trust = clamp(s.player.trust - 3);
    log(
      s,
      "discipline",
      `${preview.overdueTaskIds.length}件公务逾期，登记一次提醒处分，可复核申诉`,
    );
  }
  const {
    householdAfter: _h,
    countyAfter: _c,
    warnings: _w,
    ...ledger
  } = preview;
  s.monthlyLedger.push(ledger);
  log(
    s,
    "month",
    `月结：俸禄${preview.salary}两，家用${preview.householdCost}两；任所收入${preview.countyIncome}两、实支${preview.countyExpense + (preview.publicPaid ?? 0) + (preview.nationalExpense ?? 0)}两；民生${preview.countyEffects.livelihood}、治安${preview.countyEffects.security}、河工${preview.countyEffects.waterworks}、教育${preview.countyEffects.education}`,
  );
  s.lastSettledMonth = s.month;
  s.month++;
  for (const text of petitionEchoes(s)) log(s, "month", "民间回音 · " + text);
  s.ap = 4;
  s.ui.scene = "town";
  if (s.player.positionId) s.player.tenure++;
  s.player.stress = clamp(s.player.stress - 2);
  if ((s.month - 1 + (s.voyage?.elapsed ?? 0)) % 12 === 0) s.player.age++;
  s.budget = emptyBudget();
  s.ui.draft.budget = emptyBudget();
  s.ui.draft.taskId = "";
  s.ui.draft.answer = "";
  generateTasks(s);
  refreshAppointments(s);
  return s;
}
function eligible(
  state: CareerState,
  offer: AppointmentOffer,
  position: Position,
) {
  if (state.expansion) return eligibleForOffice(state, offer, position);
  const index = POSITIONS.findIndex((p) => p.id === state.player.positionId),
    target = POSITIONS.indexOf(position);
  if (
    offer.month > state.month ||
    offer.expiresMonth < state.month ||
    state.declinedOfferIds.includes(offer.id)
  )
    return false;
  if (offer.kind === "demotion")
    return index > target && state.player.discipline >= 3;
  if (state.player.discipline >= 3) return false;
  if (offer.kind === "transfer")
    return index === target && state.player.tenure >= 6;
  if (offer.kind === "reappointment")
    return (
      index === -1 &&
      target <= RANKS.findIndex((r) => r.id === state.player.rankId) &&
      state.player.trust >= 30
    );
  return (
    target === index + 1 &&
    state.player.tenure >= position.minTenure &&
    state.player.abilities.administration >= position.minAbility &&
    state.player.trust >= position.minTrust &&
    state.player.completedTasks >= position.minCompleted
  );
}
export function appointmentCandidates(state: CareerState): AppointmentOffer[] {
  if (state.expansion?.life.ending) return [];
  if (state.expansion?.military.office && !state.player.positionId) return [];
  const offers = state.appointments.filter(
    (o) => !state.expansion || o.kind !== "transfer",
  );
  const current = POSITIONS.findIndex((p) => p.id === state.player.positionId);
  const target = POSITIONS[nextCivil(current)];
  if (
    state.expansion &&
    current >= 5 &&
    target &&
    !offers.some(
      (o) =>
        o.kind === "promotion" &&
        o.positionId === target.id &&
        o.expiresMonth >= state.month,
    )
  ) {
    const start = state.month - ((state.month - 1) % 3);
    offers.push({
      id: "offer-" + start + "-" + target.id + "-promotion",
      positionId: target.id,
      rankId: target.rankId,
      month: start,
      expiresMonth: start + 2,
      kind: "promotion",
    });
  }
  return offers.filter((o) => {
    const p = POSITIONS.find((p) => p.id === o.positionId);
    return p && eligible(state, o, p);
  });
}
export function acceptAppointment(
  state: CareerState,
  offerId: string,
): CareerState {
  const offer = appointmentCandidates(state).find((o) => o.id === offerId);
  if (!offer) throw new Error("任命已失效或任期、能力、信任、履历不符");
  const s = clone(state),
    position = POSITIONS.find((p) => p.id === offer.positionId)!;
  s.player.positionId = position.id;
  const army = s.expansion?.military.office;
  if (army && POSITIONS.indexOf(position) < jointLevel)
    s.expansion!.military.office = null;
  s.player.rankId =
    s.expansion?.military.office && army!.level > POSITIONS.indexOf(position)
      ? RANKS[army!.level].id
      : position.rankId;
  s.player.tenure = 0;
  s.appointments = [];
  const samePosition = state.player.positionId === position.id;
  if (!samePosition) {
    s.budget = emptyBudget();
    s.ui.draft.budget = emptyBudget();
    for (const t of s.tasks.filter(unresolved)) {
      t.status = "reported";
      t.resolvedMonth = s.month;
      t.result = "调任交接，已上呈原主管";
    }
  }
  log(
    s,
    "appointment",
    `${offer.kind === "demotion" ? "降任" : offer.kind === "transfer" ? "续任调任" : "正式任用"}：${position.name}（${RANKS.find((r) => r.id === position.rankId)!.name}），月俸${position.salary}两`,
  );
  if (!samePosition) {
    generateTasks(s);
    if (s.expansion)
      s.tasks = s.tasks.filter(
        (t) => t.month !== s.month || t.status !== "pending" || t.urgent,
      );
  }
  return s.expansion ? onGovernmentAppointment(s) : s;
}
export function declineAppointment(
  state: CareerState,
  offerId: string,
): CareerState {
  if (state.declinedOfferIds.includes(offerId)) return state;
  const offer = appointmentCandidates(state).find((o) => o.id === offerId);
  if (!offer) throw new Error("任命不存在或已过期");
  const s = clone(state);
  s.declinedOfferIds.push(offerId);
  log(s, "appointment", "婉拒任命，保留现职与原授权");
  return s;
}
export function resign(state: CareerState): CareerState {
  if (!state.player.positionId) return state;
  if (state.expansion?.military.office) throw Error("请先交还兼领的军职再辞官");
  const s = clone(state);
  s.player.positionId = null;
  s.player.tenure = 0;
  s.budget = emptyBudget();
  s.ui.draft.budget = emptyBudget();
  s.appointments = [];
  for (const t of s.tasks.filter(unresolved)) {
    t.status = "reported";
    t.resolvedMonth = s.month;
    t.result = "辞官交接，上呈原主管";
  }
  log(s, "resign", "辞官归家：保留官品资格与履历，停止俸禄及职务授权");
  return s;
}
export function appeal(state: CareerState): CareerState {
  if (state.player.discipline === 0) throw new Error("没有待申诉处分");
  action(state);
  const s = clone(state);
  s.ap--;
  s.player.discipline--;
  s.player.trust = clamp(s.player.trust + 1);
  log(s, "appeal", "提交文书复核，撤销一项提醒处分；未抹去既有履历");
  return s;
}
export function setBudget(state: CareerState, budget: Budget): CareerState {
  // 此入口只用于载入扩展前的旧版规则，现行生涯在部门签批时直接扣银。
  if (state.expansion) throw new Error("本任所按实支结算，无需预编预算。");
  const position = currentPosition(state);
  if (!position || position.budgetLimit === 0)
    throw new Error("当前职位没有县库预算签批权限");
  const keys = Object.keys(emptyBudget()) as (keyof Budget)[];
  if (
    !budget ||
    Object.keys(budget).length !== 5 ||
    keys.some((k) => !Number.isSafeInteger(budget[k]) || budget[k] < 0)
  )
    throw new Error("预算必须为非负整数");
  const total = keys.reduce((n, k) => n + budget[k], 0);
  if (keys.some((k) => budget[k] > 0 && !position.budgetAreas.includes(k)))
    throw new Error("预算项目超出本任书授权范围");
  const funds = state.treasury.county;
  if (total > position.budgetLimit || total > funds)
    throw new Error(
      `预算超过批准额度${Math.min(position.budgetLimit, state.treasury.county)}两`,
    );
  const s = clone(state);
  clockIn(s);
  s.budget = { ...budget };
  return s;
}
export function interactPerson(
  state: CareerState,
  personId: string,
  interaction: "learn" | "work",
): CareerState {
  const person = state.people.find((p) => p.id === personId);
  if (
    !person ||
    person.location !== "临川县" ||
    person.availableMonth > state.month
  )
    throw new Error("此人当前无法会面");
  if (!["learn", "work"].includes(interaction)) throw new Error("互动选项无效");
  action(state);
  const s = clone(state),
    p = s.people.find((p) => p.id === personId)!;
  s.ap--;
  p.met = true;
  p.affection = clamp(p.affection + 3);
  p.trust = clamp(p.trust + 2);
  if (interaction === "learn") {
    const best = (Object.keys(p.abilities) as Ability[]).sort(
      (a, b) => p.abilities[b] - p.abilities[a],
    )[0];
    s.player.abilities[best] = clamp(
      s.player.abilities[best] +
        (p.abilities[best] > s.player.abilities[best] ? 3 : 1),
    );
    log(
      s,
      "interaction",
      `向${p.name}请教，${FOCUSES.find((f) => f.id === best)!.name}进益，交情渐深`,
    );
  } else {
    s.player.abilities.administration = clamp(
      s.player.abilities.administration + 1,
    );
    s.player.trust = clamp(s.player.trust + 1);
    log(
      s,
      "interaction",
      `与${p.name}共事，政务和信任增长；未授予私人幕僚身份`,
    );
  }
  return s;
}
