import { officeFunds } from "../src/career/mandate";
import { readFileSync } from "node:fs";
import { it, expect } from "vitest";
import { serializeCareer, deserializeCareer } from "../src/career/persistence";
import {
  atHome,
  moveCost,
  moveHome,
  playEncounter,
  familyAction,
  getLife,
  marriageCandidates,
  residence,
} from "../src/career/life";
import { startDuty, endDuty, inSession } from "../src/career/workday";
import { startPath, appoint } from "../src/career/origins";
import { answer } from "./studyPath";
import { ageLabel, marriageAge } from "../src/career/household";
import {
  issueDirective,
  bureau,
  boostFrom,
  economy,
  districtOf,
} from "../src/career/departments";
import { advanceFullMonth } from "../src/career/fullCareer";
import { idle, finishPhase } from "../src/career/journey";
import { onGovernmentAppointment } from "../src/career/government";
import {
  applyMilitaryOffice,
  requestMilitaryFunding,
  beginCareerBattle,
} from "../src/career/military";
import type { CareerState } from "../src/career/types";
import { strength } from "../src/core/world";

const county = () =>
  deserializeCareer(
    readFileSync("tests/fixtures/magistrate-v313.save.json", "utf8"),
  );
const roundTrip = (s: CareerState) => deserializeCareer(serializeCareer(s));
const options = {
  name: "方行",
  gender: "male",
  background: "scholar",
  focus: "administration",
  seed: 42,
} as const;
it("3.13 县令旧档保留履历、时辰、钱粮与亲属，续玩月结后照常上值", () => {
  const s = county(),
    copy = roundTrip(s);
  expect(copy).toEqual(s);
  expect(copy.player.positionId).toBe("magistrate");
  expect(copy.ap).toBe(2);
  expect(copy.dutyMonth).toBe(1);
  expect(copy.expansion!.government.bureau).toBeUndefined();
  expect(() => startDuty(copy)).toThrow(/下班/);
  const next = roundTrip(startDuty(advanceFullMonth(copy, 1)));
  expect(inSession(next)).toBe(true);
  expect(next.player.positionId).toBe("magistrate");
});
it("同月只在退堂推进时辰，守住任免权限，实拨与修渠各归其账", () => {
  let s = startDuty(advanceFullMonth(county(), 1));
  expect(() => issueDirective(s, { kind: "水渠" })).toThrow(/工匠/);
  expect(() => issueDirective(s, { kind: "征兵" })).toThrow(/授权/);
  const t = { ...s.treasury },
    income = economy(s).income;
  s = issueDirective(s, { kind: "请拨赈银" });
  expect(s.treasury.county - t.county).toBe(t.national - s.treasury.national);
  expect(() => issueDirective(s, { kind: "请拨赈银" })).toThrow(/已经/);
  for (const kind of ["招募工匠", "水渠", "请调官吏"] as const)
    s = roundTrip(issueDirective(s, { kind }));
  expect(districtOf(s).works).toEqual([]);
  expect(districtOf(s).projects?.水渠?.workers).toBe(2);
  expect(economy(s).income).toBe(income);
  const id = bureau(s).staff[0].id;
  expect(() => issueDirective(s, { kind: "任命", id, post: "通判" })).toThrow(
    /品级/,
  );
  s = roundTrip(issueDirective(s, { kind: "任命", id, post: "县丞" }));
  expect(boostFrom(s, "县丞")).toBeGreaterThan(0);
  expect(s.ap).toBe(4);
  const next = roundTrip(advanceFullMonth(endDuty(s), s.month));
  expect(next.monthlyLedger.at(-1)?.countyIncome).toBe(income);
  expect(bureau(next).ledger).toHaveLength(0);
  expect(bureau(next).staff).toEqual(bureau(s).staff);
  expect(() => issueDirective(endDuty(s), { kind: "汇报政绩" })).toThrow(
    /下班/,
  );
});
it("跨城搬家须付家财，本人仍在原地，受任后先前选定的宅邸不会悄悄搬走", () => {
  let s = startPath(options, "civil");
  const fee = moveCost(s),
    money = s.treasury.household;
  expect(atHome(s)).toBe(true);
  expect(() =>
    moveHome({ ...s, treasury: { ...s.treasury, household: 0 } }, "capital"),
  ).toThrow(/家财/);
  s = roundTrip(moveHome(s, "capital"));
  expect(atHome(s)).toBe(false);
  expect(s.treasury.household).toBe(money - fee);
  for (let n = 0; n < 11; n++) s = answer(s);
  expect(atHome(s)).toBe(true);
  s = roundTrip(appoint(s));
  expect(residence(s).id).toBe("capital");
  expect(atHome(s)).toBe(false);
});
it("年龄取自档案，年长或年龄差过大时剧情好感也无法绕过求亲条件", () => {
  const s = county();
  const p = s.people.find((x) => x.id === "person-6")!;
  expect(p.age).toBe(41);
  expect(ageLabel(54)).toBe("年长");
  expect(marriageAge(s, 17)).toBe(false);
  p.trust = p.affection = 99;
  for (const age of [41, 51]) {
    p.age = age;
    const other = playEncounter(s, p.id, 0);
    expect(marriageCandidates(other).some((v) => v.id === p.id)).toBe(false);
    expect(() => familyAction(other, "marry", p.id)).toThrow();
  }
});
it("有喜与未孕分支，游学期间九个月生产，和离保留孩子和生母记录", () => {
  let s = startPath(options, "civil");
  const p = s.people.find((x) => x.id === "person-6")!;
  p.affection = p.trust = 80;
  s = playEncounter(s, p.id, 0);
  finishPhase(s, true);
  s = familyAction(s, "marry", p.id);
  finishPhase(s, true);
  const id = "spouse-" + p.id;
  expect(
    getLife(familyAction({ ...s, rng: 1800 }, "plan-child", id)).pregnancyDue,
  ).toBeNull();
  s = familyAction({ ...s, rng: 42 }, "plan-child", id);
  finishPhase(s, true);
  expect(() => familyAction(s, "divorce", id)).toThrow(/待产/);
  for (let i = 0; i < 9; i++) s = roundTrip(idle(s, true));
  expect(s.history.map((h) => h.text).join("")).toMatch(/喜脉.*待产.*添丁/);
  const child = getLife(s).family.find((r) => r.relation === "child")!;
  expect(child.motherId).toBe(id);
  s = roundTrip(familyAction(s, "divorce", id));
  expect(getLife(s).family.some((r) => r.id === child.id)).toBe(true);
});
it("军费、兵额及整编可存读，不能越过军令调动别营", () => {
  let s = county();
  for (let i = 0; i < 6; i++) s = advanceFullMonth(s, s.month);
  s.player.trust = 80;
  s.player.discipline = 0;
  s.player.abilities.leadership = 80;
  s = onGovernmentAppointment(applyMilitaryOffice(s, "command"));
  s = startDuty(advanceFullMonth(s, s.month));
  const original = officeFunds(s);
  s = requestMilitaryFunding(s, 500);
  const m = s.expansion!.military,
    army = m.office!.authorizedArmyIds[0];
  const total = (state: CareerState) =>
    state.expansion!.military.stores.recruits +
    state.expansion!.military.armies.reduce((sum, a) => sum + strength(a), 0);
  const before = total(s);
  expect(() =>
    issueDirective(s, { kind: "组建军团", army: "不在名册" }),
  ).toThrow(/授权/);
  for (const kind of ["裁军", "征兵", "请调武官", "组建军团"] as const)
    s = roundTrip(issueDirective(s, { kind, army }));
  expect(total(s)).toBe(before);
  expect(officeFunds(s)).toBe(original + 330);
  expect(s.treasury.military).toBe(0);
  const raised = s.expansion!.military.armies.at(-1)!;
  expect(raised.name).toContain("新编");
  expect(raised.id).not.toBe(army);
  expect(strength(raised)).toBe(100);
  expect(s.expansion!.military.armies[0]).toEqual(m.armies[0]);
  const deployed = roundTrip(beginCareerBattle(s, [raised.id]));
  expect(deployed.expansion!.military.pending!.request.armyIds).toEqual([
    raised.id,
  ]);
  let next = advanceFullMonth(endDuty(s), s.month);
  next = startDuty(next);
  expect(() => issueDirective(next, { kind: "组建军团", army })).toThrow(
    /已满/,
  );
});
