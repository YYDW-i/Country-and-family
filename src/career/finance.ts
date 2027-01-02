import type { CareerState } from "./types";
import { POSITIONS } from "./catalog";
import { salaryFor } from "./grades";
import { bureau, districtOf } from "./departments";
import { officeJobs, jobBonus } from "./officePosts";
import {
  builtLevel,
  payroll,
  plans,
  buildingEffect,
  allocated,
} from "./publicWorks";
import {
  districts,
  debit,
  getMandate,
  fundOffice,
  officeFunds,
  scope,
  storedGrain,
  localFunds,
} from "./mandate";
import { canCampaign, headCount } from "./militaryCampaign";
import { provincialArmy, enemyTier } from "./campaign";
import { checkDuty, inSession } from "./workday";
import { strength } from "../core/world";

export const taxOptions = [
  { rate: 2, name: "免税", mood: 4 },
  { rate: 10, name: "减税", mood: 2 },
  { rate: 15, name: "正常", mood: 0 },
  { rate: 25, name: "多征", mood: -3 },
  { rate: 40, name: "重税", mood: -7 },
] as const;
function taxKey(s: CareerState) {
  const d = districts(s);
  return d.length === 2 ? d[0].stateName : scope(s);
}
export function changeTax(state: CareerState, rate: number) {
  checkDuty(state);
  if (!state.player.positionId || !inSession(state))
    throw Error("须在本署上值时定税。");
  const choice = taxOptions.find((x) => x.rate === rate);
  if (!choice) throw Error("税档无效。");
  const s = structuredClone(state),
    g = s.expansion!.government;
  ((g.mandate ??= getMandate(s)).taxation ??= {})[taxKey(s)] = choice.rate;
  s.history.push({
    kind: "task",
    month: s.month,
    id: "tax-" + s.history.length,
    text:
      scope(s) +
      "改行" +
      choice.name +
      "，税率 " +
      rate +
      "%，本月起按月核征。",
  });
  return s;
}

// 各县分别按生产总值计征并向下取整。预览、征收、月末支付只使用这一份明细。
export function fiscalStatement(s: CareerState, proposed?: number) {
  const { government: g, military: m } = s.expansion!,
    key = taxKey(s),
    a = g.mandate;
  const tax =
    taxOptions.find((t) => t.rate === (proposed ?? a?.taxation?.[key])) ??
    taxOptions[2];
  const staff = bureau(s).staff,
    jobs = staff.length ? officeJobs(s) : [];
  const bonus = (key: "income" | "school") =>
    jobs.filter((j) => j.bonus === key).reduce((n, j) => n + jobBonus(s, j), 0);
  const campaign = canCampaign(s) ? provincialArmy(s) : m?.campaign;
  const rows = districts(s).map((r, i) => {
    const d = districtOf(s, r.id);
    const population =
      d.population ??
      12000 + 80 * r.data.livelihood + 30 * d.farm + 20 * d.market;
    const workIncome = d.works.reduce(
      (n, name) => n + buildingEffect(name, builtLevel(d, name)).income,
      0,
    );
    const base = Math.max(
      60,
      30 + d.farm + d.market + d.mine + (i ? 0 : bonus("income")) + workIncome,
    );
    // 每四名在籍人口贡献一两产值，三业、营造与任职在常税下仍各按原增益折算。
    const production =
        Math.ceil((base * 100) / 15) + Math.floor(population / 4),
      assessed = Math.floor((production * tax.rate) / 100);
    const enemy = campaign?.enemies.find((e) => e.county === r.id);
    const loss =
      enemy?.kind === "叛军"
        ? assessed
        : enemy
          ? Math.ceil((assessed * (5 + enemyTier(enemy) * 5)) / 100)
          : 0;
    const populationGain = Math.min(
      100000000 - population,
      Math.max(1, Math.floor(population / 1000)) +
        Math.floor((r.data.livelihood + r.data.security + d.farm) / 10) +
        buildingEffect("民居", builtLevel(d, "民居")).gain,
    );
    const growth = {
      farm: 1,
      market: 1,
      mine: 1,
      school: 1 + (i ? 0 : bonus("school")),
    };
    for (const name of d.works) {
      const k = plans[name].industry;
      if (k) growth[k] += buildingEffect(name, builtLevel(d, name)).growth;
    }
    return {
      ...r,
      population,
      populationGain,
      farm: d.farm,
      market: d.market,
      mine: d.mine,
      school: d.school ?? r.data.education,
      grain: storedGrain(s, r.id),
      crafts: d.crafts,
      working: allocated(d),
      balance: localFunds(s, r.id),
      workIncome,
      growth,
      production,
      receipts: assessed - loss,
      loss,
      wages: payroll(d),
      enemy: enemy?.kind,
    };
  });
  const sum = (
    k:
      | "population"
      | "populationGain"
      | "production"
      | "receipts"
      | "farm"
      | "market"
      | "mine"
      | "school"
      | "grain"
      | "wages"
      | "workIncome"
      | "loss"
      | "crafts"
      | "working",
  ) => rows.reduce((n, r) => n + r[k], 0);
  const avg = (k: keyof CareerState["county"]) =>
    Math.round(rows.reduce((n, r) => n + r.data[k], 0) / rows.length);
  const field =
    campaign?.groups.reduce((n, t) => n + headCount(t.divisions), 0) ?? 0;
  const reserve = campaign?.reserve ?? 0;
  const regular = m?.office
    ? m.stores.recruits +
      m.armies
        .filter((x) => m.office!.authorizedArmyIds.includes(x.id))
        .reduce((n, x) => n + strength(x), 0)
    : 0;
  const army = Math.ceil((field + reserve + regular) / 50);
  const officerPay =
    salaryFor(s) +
    jobs.reduce(
      (n, j) =>
        n +
        (staff.some((p) => p.job === j.name) ? POSITIONS[j.rank].salary : 0),
      0,
    );
  const income = sum("receipts"),
    wages = sum("wages"),
    fixed = wages + officerPay + army;
  const arrears = a?.arrears?.[key] ?? 0;
  const bank = officeFunds(s),
    budget =
      s.budget.works + s.budget.relief + s.budget.school + s.budget.security;
  const paid = Math.min(fixed + arrears, Math.max(0, bank + income - budget));
  return {
    key,
    rows,
    tax,
    rate: tax.rate,
    bank,
    field,
    regular,
    reserve,
    army,
    officerPay,
    arrears,
    unpaid: fixed + arrears - paid,
    paid,
    income,
    wages,
    fixed,
    net: income - paid,
    loss: sum("loss"),
    production: sum("production"),
    farm: sum("farm"),
    market: sum("market"),
    mine: sum("mine"),
    school: sum("school"),
    population: sum("population"),
    populationGain: sum("populationGain"),
    workIncome: sum("workIncome"),
    growth: rows[0].growth,
    grain: sum("grain"),
    crafts: sum("crafts"),
    working: sum("working"),
    livelihood: avg("livelihood"),
    security: avg("security"),
    education: avg("education"),
    waterworks: avg("waterworks"),
  };
}

export function settleTreasury(s: CareerState, expense: number) {
  const f = fiscalStatement(s);
  for (const r of f.rows) fundOffice(s, r.receipts, r.id);
  debit(s, f.paid);
  if (expense) {
    s.budget = {
      reserve: s.budget.reserve,
      relief: 0,
      works: 0,
      security: 0,
      school: 0,
    };
    debit(s, expense);
  }
  if (f.unpaid || f.arrears) {
    const g = s.expansion!.government;
    ((g.mandate ??= getMandate(s)).arrears ??= {})[f.key] = f.unpaid;
    if (f.unpaid)
      s.history.push({
        month: s.month,
        id: "arrears-" + s.history.length,
        kind: "month",
        text: scope(s) + "库银不足，欠支 " + f.unpaid + " 两，留待后月补付。",
      });
  }
}
