import { recover } from "../src/career/vitality";
import {
  appointmentCandidates,
  declineAppointment,
} from "../src/career/engine";
import { caseFor, hearCase } from "../src/career/hearings";
import { it, expect } from "vitest";
import { readFileSync } from "node:fs";
import {
  advanceFullMonth,
  createFullCareer,
  upgradeCareer,
} from "../src/career/fullCareer";
import { serializeCareer, deserializeCareer } from "../src/career/persistence";
import { POSITIONS, nextCivil } from "../src/career/catalog";
import { issueDirective, officeBudget } from "../src/career/departments";
import {
  onGovernmentAppointment,
  transferGovernmentOffice,
} from "../src/career/government";
import { startDuty, endDuty } from "../src/career/workday";
import { audience } from "../src/career/visitors";
import {
  districts,
  issueDecree,
  officeFunds,
  getMandate,
} from "../src/career/mandate";
import {
  allegiance,
  partyStats,
  foundParty,
  courtAction,
  courtPeople,
} from "../src/career/parties";
import { heroines } from "../src/career/encounters";
import { playEncounter, familyAction } from "../src/career/life";
import { dueFor, pregnancyMonth } from "../src/career/household";
import type { CareerState } from "../src/career/types";
const round = (s: CareerState) => deserializeCareer(serializeCareer(s));
const appointed = (n: number, seed = 315) => {
  let s = createFullCareer({
    name: "程远",
    gender: "male",
    background: "scholar",
    focus: "administration",
    seed,
  });
  s.player.positionId = POSITIONS[n].id;
  s.player.rankId = POSITIONS[n].rankId;
  return onGovernmentAppointment(s);
};
it("旧县令原件不变，未成家的剧情角色只校龄一次", () => {
  const raw = deserializeCareer(
    readFileSync("tests/fixtures/magistrate-v313.save.json", "utf8"),
  );
  const s = upgradeCareer(raw);
  expect(raw.people[6].age).toBe(41);
  expect(s.player).toEqual(raw.player);
  expect(s.treasury).toEqual(raw.treasury);
  for (const state of [s, appointed(5)])
    for (const h of heroines) {
      const p = state.people.find((p) => p.id === h.id)!;
      expect(p.age).toBeGreaterThanOrEqual(19);
      expect(p.age).toBeLessThanOrEqual(22);
    }
  s.people[6].age = 31;
  expect(upgradeCareer(round(s)).people[6].age).toBe(31);
});
it("花前月下没有礼金与好感、健康要求，两位伴侣分别待产，已有身孕仍可陪伴", () => {
  let s = appointed(5);
  for (const id of ["person-6", "person-1"]) {
    if (id === "person-1") s = advanceFullMonth(s, s.month);
    const p = s.people.find((p) => p.id === id)!;
    p.affection = p.trust = 90;
    s = familyAction(playEncounter(s, id, 0), "marry", id);
  }
  s = advanceFullMonth(s, s.month);
  s.treasury.household = 0;
  for (const r of s.expansion!.life.family.filter(
    (r) => r.relation === "spouse",
  )) {
    r.health = 35;
    r.affection = 10;
    s.rng = 900;
    s = round(familyAction(s, "plan-child", r.id));
    expect(dueFor(s, r.id)).toBe(12);
  }
  s = familyAction(s, "plan-child", "spouse-person-6");
  expect(s.treasury.household).toBe(0);
  for (let i = 0; i < 9; i++) s = advanceFullMonth(s, s.month);
  const children = round(s).expansion!.life.family.filter(
    (x) => x.relation === "child",
  );
  expect(children.map((c) => c.motherId).sort()).toEqual([
    "spouse-person-1",
    "spouse-person-6",
  ]);
  expect(s.expansion!.life.pregnancyDue).toBeNull();
});
it("只向本月接见者追责，退堂不自动办事，长期推进可抽到不同案卷和庭审", () => {
  let s = appointed(5);
  const types = new Set<string>();
  for (let i = 0; i < 25; i++) {
    s = startDuty(s);
    const ids = audience(s).ids;
    expect([1, 2, 3, 4]).toContain(ids.length);
    for (const id of ids) types.add(id.split("-")[0]);
    const next = endDuty(s);
    expect(next.player).toEqual(s.player);
    expect(next.treasury).toEqual(s.treasury);
    s = advanceFullMonth(recover(next, "睡一整天"), s.month);
    expect(
      s.monthlyLedger.at(-1)?.overdueTaskIds.every((id) => ids.includes(id)),
    ).toBe(true);
    expect(
      s
        .expansion!.government.dockets.filter(
          (d) => d.month === s.month - 1 && d.status === "overdue",
        )
        .every((d) => ids.includes(d.id)),
    ).toBe(true);
  }
  expect(types.has("hearing")).toBe(true);
  expect(types.has("docket")).toBe(true);
});
it("每项施政每月一次，月底只统计一次", () => {
  let s = startDuty(appointed(5)),
    initial = s.treasury.county;
  for (const kind of ["垦荒", "开市", "采矿", "兴学教化"] as const) {
    s = issueDirective(s, { kind });
    expect(() => issueDirective(s, { kind })).toThrow(/已经/);
  }
  expect(officeBudget(s).posted).toBe(95);
  expect(s.treasury.county).toBe(initial - 95);
  s = round(advanceFullMonth(endDuty(s), s.month));
  expect(s.monthlyLedger[0].publicPaid).toBe(95 + 50);
  expect(s.treasury.county).toBe(
    initial - 95 - 50 + s.monthlyLedger[0].countyIncome,
  );
});
it("知州两县与巡抚一省，支出和属县变化可存读，越界无效", () => {
  let s = startDuty(appointed(11));
  expect(districts(s)).toHaveLength(2);
  expect(() => issueDecree(s, { kind: "兴修", district: "yongan" })).toThrow();
  const old = districts(s)[1];
  s = round(issueDecree(s, { kind: "兴修", district: old.id }));
  expect(districts(s)[1].data.waterworks).toBe(old.data.waterworks + 5);
  let p = startDuty(appointed(13));
  expect(districts(p)).toHaveLength(4);
  const id = districts(p).at(-1)!.id;
  p = round(issueDecree(p, { kind: "兴修", district: id }));
  expect(districts(p).at(-1)!.data.waterworks).toBe(47);
  expect(() => issueDecree(p, { kind: "输送" })).toThrow();
  p = round(issueDecree(issueDecree(p, { kind: "练兵" }), { kind: "输送" }));
  expect(p.expansion!.military.stores).toEqual({ food: 1100, recruits: 250 });
  expect(getMandate(p).sentMen).toBe(50);
  expect(() => issueDecree(p, { kind: "输送" })).toThrow();
});
it("六职俸禄递增，月末自动升迁，平调不能越职", () => {
  const path = [5, 11, 13, 15, 16, 17];
  for (let i = 0; i < 5; i++) {
    const s = appointed(path[i]);
    expect(nextCivil(path[i])).toBe(path[i + 1]);
    expect(POSITIONS[path[i + 1]].salary).toBeGreaterThan(
      POSITIONS[path[i]].salary,
    );
    const g = s.expansion!.government;
    expect(() =>
      transferGovernmentOffice(
        s,
        g.vacancies.find((v) => v.positionId === POSITIONS[path[i + 1]].id)!.id,
      ),
    ).toThrow(/平调/);
  }
  let s = appointed(5);
  for (let i = 0; i < 12; i++) s = advanceFullMonth(s, s.month);
  s.player.trust = 99;
  s.player.completedTasks = 150;
  s.player.abilities.administration = 95;
  for (const r of s.expansion!.government.reports) r.grade = "良";
  s.appointments = [];
  for (let i = 6; i <= 10; i++) {
    expect(appointmentCandidates(s).some((a) => a.kind === "promotion")).toBe(
      false,
    );
    s = round(advanceFullMonth(s, s.month));
    expect(s.player.rankId).toBe("rank-" + i);
    expect(s.player.positionId).toBe("magistrate");
  }
  const offer = appointmentCandidates(s)[0];
  expect(offer.positionId).toBe("governor");
  const declined = round(declineAppointment(s, offer.id));
  expect(appointmentCandidates(declined).some((x) => x.id === offer.id)).toBe(
    false,
  );
  expect(declined.player.positionId).toBe("magistrate");
  s = round(advanceFullMonth(s, s.month));
  expect(s.player.positionId).toBe("governor");
  expect(s.player.tenure).toBe(0);
});
it("两省总督领军，尚书只能掌一部，宰相每季面圣一次", () => {
  const v = round(appointed(15));
  expect(districts(v)).toHaveLength(8);
  expect(v.expansion!.military.office?.role).toBe("command");
  const a = startDuty(appointed(16)),
    x = issueDecree(a, { kind: "领部", index: 5 });
  expect(() => issueDecree(x, { kind: "领部", index: 1 })).toThrow();
  expect(() => issueDecree(x, { kind: "颁行", index: 0 })).toThrow();
  const n = round(issueDecree(x, { kind: "颁行", index: 5 }));
  expect(officeFunds(n)).toBe(officeFunds(x) - 90);
  expect(
    districts(n).every(
      (d, i) => d.data.waterworks === districts(x)[i].data.waterworks + 5,
    ),
  ).toBe(true);
  expect(() => issueDecree(n, { kind: "颁行", index: 5 })).toThrow();
  const settled = round(advanceFullMonth(endDuty(n), n.month));
  expect(settled.monthlyLedger.at(-1)).toMatchObject({
    countyIncome: expect.any(Number),
    publicPaid: 90 + 493,
  });
  const collected = settled.monthlyLedger.at(-1)!.countyIncome;
  expect(collected).toBeGreaterThan(240);
  expect(officeFunds(settled)).toBe(officeFunds(x) - 90 - 493 + collected);
  expect(settled.treasury.county).toBe(x.treasury.county);
  let c = appointed(17);
  c = startDuty(advanceFullMonth(advanceFullMonth(c, 1), 2));
  const after = round(issueDecree(c, { kind: "面圣" }));
  expect(getMandate(after).nextReport).toBe(6);
  expect(() => issueDecree(after, { kind: "面圣" })).toThrow();
});
it("两派竞争、亲授入社、拜访拉拢、廷议、跨月存读", () => {
  expect(() => foundParty(appointed(11), "江社", "兴学")).toThrow();
  let s = startDuty(appointed(13));
  s = issueDirective(s, { kind: "请调官吏" });
  s = foundParty(s, "江社", "兴学");
  expect(partyStats(s).every((f) => f.list.length > 0)).toBe(true);
  expect(() => issueDirective(s, { kind: "请调官吏" })).toThrow(/已经/);
  s = startDuty(advanceFullMonth(endDuty(s), s.month));
  s = round(issueDirective(s, { kind: "请调官吏" }));
  expect(partyStats(s)[2].list).toHaveLength(2);
  const p = courtPeople(s).find((p) => allegiance(s, p) === 0)!;
  expect(() => courtAction(s, "拉拢", p.id)).toThrow();
  s = courtAction(courtAction(s, "拜访", p.id), "拜访", p.id);
  s = round(courtAction(s, "拉拢", p.id));
  expect(allegiance(s, p)).toBe(3);
  s = courtAction(s, "议政");
  expect(() => courtAction(s, "议政")).toThrow();
  s = round(advanceFullMonth(s, s.month));
  expect(s.expansion!.government.parties?.actions).toBe(0);
  expect(allegiance(s, p)).toBe(3);
});

it("同一旧县令卷逐任升到宰相，结社、军权和中枢任书随转任存读", () => {
  let s = upgradeCareer(
    deserializeCareer(
      readFileSync("tests/fixtures/magistrate-v313.save.json", "utf8"),
    ),
  );
  // 预置累计办结数与政务。月度任期、朝堂资源和考绩均由实际结算产生。
  s.player.completedTasks = 105;
  s.player.trust = 90;
  s.player.abilities.administration = 90;
  const posts = [s.player.positionId];
  for (let i = 0; i < 85 && s.player.positionId !== "chancellor"; i++) {
    const before = s.player.positionId;
    if (s.ap === 4 && (s.month % 12 === 2 || !s.player.tenure)) {
      s = startDuty(s);
      s.expansion!.government.bureau!.audience = {
        month: s.month,
        ids: ["hearing"],
      };
      const c = caseFor(s.month);
      for (const index of c.proof) {
        s = hearCase(s, { type: "ask", index });
        s = hearCase(s, { type: "pin", index });
      }
      s = hearCase(hearCase(s, { type: "find", index: c.answer }), {
        type: "file",
      });
      if (before === "commissioner" && !s.expansion!.government.parties)
        s = foundParty(s, "清议社", "兴学");
      if (before === "vice-chancellor" && getMandate(s).portfolio === -1)
        s = issueDecree(s, { kind: "领部", index: 2 });
      s = recover(endDuty(s), "睡一整天");
    }
    s = advanceFullMonth(s, s.month);
    if (before !== s.player.positionId) {
      s = upgradeCareer(round(s));
      posts.push(s.player.positionId);
      expect(s.player.tenure).toBe(0);
      if (s.player.positionId === "vice-chancellor")
        expect(s.expansion!.military.office).toBeNull();
      if (
        s.player.positionId === "censor-general" ||
        s.player.positionId === "chancellor"
      )
        expect(s.expansion!.military.office?.role).toBe("command");
    }
  }
  expect(posts).toEqual([
    "magistrate",
    "governor",
    "commissioner",
    "censor-general",
    "vice-chancellor",
    "chancellor",
  ]);
  expect(s.expansion!.government.parties?.name).toBe("清议社");
  expect(s.expansion!.government.officeLocationId).toBe("capital");
}, 20000);
