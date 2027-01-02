import { registerTown } from "./encounters";
import { here } from "./journey";
import { closeRelief } from "./aid";
import { advanceGrade } from "./grades";
import {
  provincialArmy,
  reconcileGroups,
  settleCampaign,
  triggerCampaign,
} from "./campaign";
import { closeAudience } from "./workday";
import { settleParties } from "./parties";
import {
  fundOffice,
  officeFunds,
  installMandate,
  levelOfOffice,
} from "./mandate";
import {
  acceptAppointment,
  appointmentCandidates,
  emptyBudget,
} from "./engine";
import { civilPath, POSITIONS } from "./catalog";
import { restoreAges } from "./household";
import type { CareerState, CreateCareerOptions, MonthPreview } from "./types";
import type { FullCareer } from "./expansion";
import { createCareer, advanceMonth, previewMonth } from "./engine";
import {
  initializeGovernment,
  generateDocket,
  settleGovernmentMonth,
  completeTransfer,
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
  if (state.expansion) {
    if (
      !state.treasury.military &&
      state.expansion.life.agesRevised &&
      state.expansion.life.townsReady &&
      levelOfOffice(state) < 11 &&
      !Object.values(state.budget).some(Boolean) &&
      !state.expansion.government.vacancies.some(
        (v) =>
          !civilPath.includes(
            POSITIONS.findIndex((p) => p.id === v.positionId),
          ),
      )
    )
      return state;
    const s = structuredClone(state);
    restoreAges(s);
    if (s.treasury.military) {
      fundOffice(s, s.treasury.military);
      s.history.push({
        month: s.month,
        id: "funds-migrated-" + s.history.length,
        kind: "month",
        text: "旧军费 " + s.treasury.military + " 两转入任所府库。",
      });
      s.treasury.military = 0;
    }
    const g = s.expansion!.government;
    const level = levelOfOffice(s);
    // 旧存档保留原职至下次升迁，修复旧驻地，避免州县在京城上值。
    if ([13, 15].includes(level) && g.officeLocationId === "capital") {
      if (g.locationId === "capital") g.locationId = g.activeCountyId;
      g.officeLocationId = g.activeCountyId;
    }
    if (s.budget.reserve || Object.values(s.budget).some(Boolean)) {
      s.budget = emptyBudget();
      s.ui.draft.budget = emptyBudget();
      s.history.push({
        id: "budget-converted-" + s.history.length,
        kind: "month",
        month: s.month,
        text: "旧卷预留款已解除，本月按实付入账。",
      });
    }
    g.vacancies = g.vacancies.filter((v) =>
      civilPath.includes(POSITIONS.findIndex((p) => p.id === v.positionId)),
    );
    if (
      g.vacancies.some(
        (v) =>
          ["commissioner", "censor-general"].includes(v.positionId) &&
          v.locationId === "capital",
      )
    ) {
      g.vacancies = g.vacancies.filter(
        (v) => !["commissioner", "censor-general"].includes(v.positionId),
      );
      const first = s.month - ((s.month - 1) % 3);
      for (const id of ["commissioner", "censor-general"])
        for (const place of id === "commissioner"
          ? (["linchuan", "yongan"] as const)
          : (["linchuan"] as const))
          if (id !== s.player.positionId || place !== g.officeLocationId)
            g.vacancies.push({
              id: "vacancy-" + first + "-" + id + "-" + place,
              positionId: id,
              locationId: place,
              month: first,
              expiresMonth: first + 2,
              filled: false,
            });
    }
    installMandate(s);
    reconcileGroups(s);
    return s;
  }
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
  const ready = structuredClone(state);
  if (ready.expansion && [13, 15, 17].includes(levelOfOffice(ready)))
    ready.expansion.military.campaign ??= provincialArmy(ready);
  closeAudience(ready);
  closeRelief(ready);
  let s = advanceMonth(ready, expectedMonth);
  if (s === state) return state;
  if (!s.expansion) return s;
  const first = s.tasks.find((t) => t.month === s.month);
  s.tasks = s.tasks.filter((t) => t.month !== s.month || t === first);
  s = settleGovernmentMonth(s);
  settleCampaign(s);
  if (s.voyage?.to) {
    const id = s.voyage.to as typeof s.expansion.government.locationId;
    s.expansion!.government.locationId = id;
    s.voyage.city = id;
    delete s.voyage.to;
    registerTown(s, here(s));
    s.ui.scene = "town";
  }
  s = advanceLifeMonth(s);
  settleParties(s);
  if (s.expansion!.life.ending) return s;
  if (s.expansion!.government.affairs?.transfer) s = completeTransfer(s);
  else if (
    state.expansion?.government.affairs?.praised !== state.month &&
    levelOfOffice(s) >= 5 &&
    !s.voyage?.to &&
    !state.voyage?.to &&
    s.expansion!.government.locationId ===
      s.expansion!.government.officeLocationId
  ) {
    const offer = appointmentCandidates(s).find((o) => o.kind === "promotion");
    if (offer) s = acceptAppointment(s, offer.id);
    else s = advanceGrade(s);
  }
  if (s.expansion?.military.office?.role === "command") {
    const stores = s.expansion.military.stores;
    stores.recruits = Math.min(300, stores.recruits + 100);
  }
  return s;
}
export function finishDay(state: CareerState) {
  const n = triggerCampaign(state);
  return n.expansion?.military.pending ? n : advanceFullMonth(n, n.month);
}
export function previewFullMonth(
  state: CareerState,
): MonthPreview & { familyCost: number; next: CareerState } {
  const ready = structuredClone(state);
  closeAudience(ready);
  const base = previewMonth(ready),
    next = advanceFullMonth(state, state.month);
  return {
    ...base,
    householdAfter: next.treasury.household,
    countyAfter: officeFunds(next),
    familyCost:
      next.expansion?.life.familyLedger
        .filter((l) => l.month === next.month)
        .reduce((n, l) => n + l.cost, 0) ?? 0,
    next,
  };
}
