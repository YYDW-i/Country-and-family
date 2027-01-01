import { recover } from "../src/career/vitality";
import {
  endDuty as retireCourt,
  inSession as sitting,
} from "../src/career/workday";
import { describe, it, expect } from "vitest";
import { createFullCareer, advanceFullMonth } from "../src/career/fullCareer";
import { resolveTask } from "../src/career/engine";
import { POSITIONS } from "../src/career/catalog";
import { serializeCareer, deserializeCareer } from "../src/career/persistence";
import {
  getLife,
  familyAction,
  marriageCandidates,
  playEncounter,
  localEncounter,
  resolveLifeEvent,
} from "../src/career/life";
import {
  applyMilitaryOffice,
  releaseCommand,
  returnToCivilOffice,
  promotionMerit,
} from "../src/career/military";
import { startMiniGame } from "../src/career/minigames";
import {
  onGovernmentAppointment,
  submitDocket,
} from "../src/career/government";
import { panelInOffice, jointAppointment } from "../src/career/authority";
import { petitionFor, petitionEchoes } from "../src/career/petitions";
import { previewRoutine } from "./legacyRoutine";
import type { CareerState } from "../src/career/types";

const start = () =>
  createFullCareer({
    name: "沈行",
    gender: "male",
    background: "scholar",
    focus: "administration",
    seed: 39,
  });
const round = (s: CareerState) => deserializeCareer(serializeCareer(s));
function seasoned(level: number) {
  let s = start();
  s.player.positionId = POSITIONS[level].id;
  s.player.rankId = POSITIONS[level].rankId;
  s = onGovernmentAppointment(s);
  for (let i = 0; i < 6; i++) s = advanceFullMonth(s, s.month);
  s.player.abilities.leadership = 80;
  s.player.trust = 85;
  s.player.discipline = 0;
  return s;
}
describe("文武实职", () => {
  it("从三品仍须交接，旧公务、军令以外的政务事件和游艺均受限", () => {
    const s = seasoned(12);
    expect(panelInOffice(s, "military")).toBe(false);
    const d = s.expansion!.government.dockets.at(-1)!;
    const m = round(onGovernmentAppointment(applyMilitaryOffice(s, "command")));
    expect(m.player.positionId).toBeNull();
    expect(panelInOffice(m, "government")).toBe(false);
    expect(
      m.expansion!.government.dockets.find((x) => x.id === d.id)?.status,
    ).toBe("handed-over");
    expect(submitDocket(m, d.id, {})).toBe(m); // 已交接件按规则幂等
    const pending = structuredClone(m);
    pending.expansion!.government.dockets.find((x) => x.id === d.id)!.status =
      "pending";
    expect(() => submitDocket(pending, d.id, {})).toThrow(/权限/);
    const first = applyMilitaryOffice(start(), "supply");
    const e = getLife(first).events.find(
      (e) => e.templateId === "public-ledger",
    )!;
    expect(() => resolveLifeEvent(first, e.id, "report")).toThrow(/现职/);
    expect(() => startMiniGame(first, e.id, "ledger")).toThrow(/现职/);
    const forged = structuredClone(m);
    forged.player.positionId = POSITIONS[12].id;
    expect(() => serializeCareer(forged)).toThrow();
  });
  it("正三品可兼军需，月结和读档后可归还军令，不重置文职", () => {
    const s = seasoned(13);
    expect(jointAppointment(s)).toBe(true);
    expect(
      applyMilitaryOffice(s, "command").expansion!.military.office?.role,
    ).toBe("command");
    const m = round(applyMilitaryOffice(s, "supply"));
    expect(jointAppointment(m)).toBe(true);
    expect(m.tasks).toEqual(s.tasks);
    expect(m.player.tenure).toBe(s.player.tenure);
    const n = round(advanceFullMonth(m, m.month));
    expect(n.tasks.at(-1)?.month).toBe(n.month);
    expect(n.expansion!.military.office?.role).toBe("supply");
    const civil = round(releaseCommand(n));
    expect(civil.player.positionId).toBe(s.player.positionId);
    expect(civil.expansion?.military.office).toBeNull();
  });
  it("武官凭军功和真实空缺兼理文职，政务能力不够不能过关", () => {
    const s = seasoned(12);
    s.player.rankId = "rank-13";
    const army = onGovernmentAppointment(applyMilitaryOffice(s, "command"));
    const v = army.expansion!.government.vacancies.find(
      (v) => v.positionId === POSITIONS[13].id,
    )!;
    army.player.militaryMerit = promotionMerit(12);
    expect(() => returnToCivilOffice(army, v.id)).toThrow();
    army.player.abilities.administration = 75;
    const n = round(returnToCivilOffice(army, v.id));
    expect(jointAppointment(n)).toBe(true);
    expect(
      n.expansion!.government.vacancies.find((o) => o.id === v.id)?.filled,
    ).toBe(true);
  });
});
describe("婚育只认当地相逢", () => {
  it("高好感男性和未走剧情的女性不入候选，剧情只解锁一次", () => {
    const s = start();
    for (const p of s.people) {
      p.met = true;
      p.affection = 80;
      p.trust = 80;
    }
    expect(marriageCandidates(s)).toHaveLength(0);
    expect(() => familyAction(s, "marry", "person-0")).toThrow();
    expect(() => playEncounter(s, "person-0", 0)).toThrow();
    const t = round(playEncounter(s, "person-6", 1));
    expect(marriageCandidates(t).map((p) => p.name)).toEqual(["宋明仪"]);
    expect(t.ap).toBe(s.ap - 1);
    expect(localEncounter(t)).toBeUndefined();
    expect(() => playEncounter(t, "person-6", 1)).toThrow();
    expect(() => familyAction(t, "marry", "person-1")).toThrow();
    expect(localEncounter(advanceFullMonth(t, 1))?.name).toBe("顾清和");
  });
  it("旧卷宗的剧情配偶可补相逢，不会因缺少旧相逢标记而推迟生产", () => {
    const s = start();
    s.people[6].trust = s.people[6].affection = 90;
    const t = familyAction(
      playEncounter(s, "person-6", 0),
      "marry",
      "person-6",
    );
    t.history = t.history.filter((h) => !h.id.startsWith("encounter-"));
    getLife(t).pregnancyDue = 2;
    const n = advanceFullMonth(round(t), 1);
    expect(getLife(n).childSequence).toBe(1);
    expect(localEncounter(n)?.id).toBe("person-6");
    const v = advanceFullMonth(round(playEncounter(n, "person-6", 0)), 2);
    expect(getLife(v).childSequence).toBe(1);
    expect(getLife(v).pregnancyDue).toBeNull();
  });
  it("旧卷宗保留家人，男性配偶不能发起或完成遗留的生育计划", () => {
    const s = start(),
      p = s.people[6];
    p.trust = p.affection = 90;
    const t = familyAction(playEncounter(s, p.id, 0), "marry", p.id);
    const spouse = getLife(t).family.find((r) => r.relation === "spouse")!;
    spouse.adultPersonId = "person-0";
    spouse.name = t.people[0].name;
    expect(() => familyAction(t, "plan-child")).toThrow();
    getLife(t).pregnancyDue = 2;
    const n = advanceFullMonth(round(t), 1);
    expect(getLife(n).childSequence).toBe(0);
    expect(getLife(n).family).toContainEqual(
      expect.objectContaining({ name: spouse.name }),
    );
  });
});
it("十篇请托按月轮换，选择改变指标并回访，代办与旧账册可并存", () => {
  const seen = new Set<string>();
  let s = start();
  for (let i = 1; i <= 12; i++) {
    const t = s.tasks.at(-1)!;
    if (i === 1 || i === 7) expect(petitionFor(t)).toBeUndefined();
    else {
      expect(petitionFor(t)).toBeDefined();
      seen.add(t.title);
      const a = resolveTask(s, t.id, "petition", 0),
        b = resolveTask(s, t.id, "petition", 1);
      expect(resolveTask(a, t.id, "petition", 1)).toBe(a);
      if (i === 2) {
        expect(a.county.education).toBe(s.county.education + 3);
        expect(b.county.waterworks).toBe(s.county.waterworks + 3);
        expect(petitionEchoes(advanceFullMonth(round(a), i))[0]).toContain(
          "课本",
        );
        expect(petitionEchoes(advanceFullMonth(round(b), i))[0]).toContain(
          "北滩",
        );
        expect(() => resolveTask(s, t.id, "petition", 2)).toThrow();
      }
    }
    const auto = previewRoutine(s, 0).next;
    expect(auto.tasks.at(-1)?.status).toBe("completed");
    s = advanceFullMonth(recover(retireCourt(auto), "睡一整天"), i);
  }
  expect(seen.size).toBe(10);
  expect(round(s)).toEqual(s);
});
