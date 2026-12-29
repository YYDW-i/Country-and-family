import type { CareerState, CreateCareerOptions, MonthPreview } from "./types";
import type { FullCareer } from "./expansion";
import { createCareer, advanceMonth, previewMonth } from "./engine";
import {
  initializeGovernment,
  generateDocket,
  settleGovernmentMonth,
} from "./government";
import { initializeLife, advanceLifeMonth } from "./life";
import { initializeMilitary } from "./military";

function initialize(state: CareerState): CareerState {
  let s = structuredClone(state);
  s.expansion = {
    version: 1,
    government: {},
    life: {},
    military: {},
  } as FullCareer;
  // 国家初始账本是固定剧本资源；不作为官员的个人奖励或可重复拨款。
  if (s.treasury.national === 0) s.treasury.national = 120000;
  s = initializeGovernment(s);
  s = initializeLife(s);
  s = initializeMilitary(s);
  return s;
}
export function upgradeCareer(state: CareerState): CareerState {
  if (state.expansion) return state;
  const s = initialize(state);
  // 老卷宗当月沿用全部旧公务，次月才切换新案牍，既不重抽也不突然增加必办公务。
  s.expansion!.government.dockets = [];
  s.rng = state.rng;
  return s;
}
export function createFullCareer(options: CreateCareerOptions): CareerState {
  let s = initialize(createCareer(options));
  s.tasks = s.tasks.slice(0, 1);
  s = generateDocket(s);
  return s;
}
export function advanceFullMonth(
  state: CareerState,
  expectedMonth: number,
): CareerState {
  if (expectedMonth <= state.lastSettledMonth) return state;
  if (state.prologue) throw new Error("请先完成启程篇章");
  if (state.expansion?.military.pending)
    throw new Error("战役尚未交接，外层月份锁定；请先结算战役");
  if (state.expansion?.life.ending)
    throw new Error("生涯已经写成终章，可读取此前卷宗重走来路");
  let s = advanceMonth(state, expectedMonth);
  if (s === state) return state;
  if (!s.expansion) return s;
  const first = s.tasks.find((t) => t.month === s.month);
  s.tasks = s.tasks.filter((t) => t.month !== s.month || t === first);
  s = settleGovernmentMonth(s);
  if (s.voyage?.to) {
    const id = s.voyage.to as typeof s.expansion.government.locationId;
    s.expansion!.government.locationId = id;
    s.voyage.city = id;
    delete s.voyage.to;
    s.ui.scene = "town";
  }
  s = advanceLifeMonth(s);
  if (s.expansion?.military.office?.role === "command") {
    const stores = s.expansion.military.stores;
    stores.recruits = Math.min(300, stores.recruits + 100);
  }
  return s;
}
export function previewFullMonth(
  state: CareerState,
): MonthPreview & { familyCost: number; next: CareerState } {
  const base = previewMonth(state),
    next = advanceFullMonth(state, state.month);
  return {
    ...base,
    householdAfter: next.treasury.household,
    countyAfter: next.treasury.county,
    familyCost:
      next.expansion?.life.familyLedger
        .filter((l) => l.month === next.month)
        .reduce((n, l) => n + l.cost, 0) ?? 0,
    next,
  };
}
