import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { POSITIONS } from "../src/career/catalog";
import {
  boostFrom,
  bureau,
  doneThisMonth,
  eligibleRecruit,
  issueDirective,
  recommendations,
  staffLimit,
} from "../src/career/departments";
import { advanceFullMonth, createFullCareer } from "../src/career/fullCareer";
import { onGovernmentAppointment } from "../src/career/government";
import { officeFunds } from "../src/career/mandate";
import { deserializeCareer, serializeCareer } from "../src/career/persistence";
import type { CareerState } from "../src/career/types";
import { endDuty, startDuty } from "../src/career/workday";

const round = (s: CareerState) => deserializeCareer(serializeCareer(s));
const open = (s: CareerState) => issueDirective(s, { kind: "查阅荐册" });
const recruit = (s: CareerState, id: string) =>
  issueDirective(s, { kind: "请调官吏", candidateId: id });
function official(level = 5, seed = 24) {
  const s = createFullCareer({
    name: "沈晏",
    gender: "male",
    background: "scholar",
    focus: "administration",
    seed,
  });
  s.player.positionId = POSITIONS[level].id;
  s.player.rankId = POSITIONS[level].rankId;
  return startDuty(onGovernmentAppointment(s));
}

it("重开、存读或改变其他事件的随机数均不重抽，选定后才支银一次", () => {
  const s = official();
  const a = round(open(s));
  const ids = bureau(a).recommendations!.ids;
  expect(ids).toHaveLength(5);
  expect(new Set(ids).size).toBe(5);
  expect(bureau(open(round({ ...s, rng: 23 }))).recommendations!.ids).toEqual(
    ids,
  );
  expect(bureau(open(a)).recommendations!.ids).toEqual(ids);
  expect(a.rng).toBe(s.rng);
  expect(a.treasury).toEqual(s.treasury);
  expect(bureau(a).staff).toHaveLength(0);
  expect(bureau(a).ledger).toHaveLength(0);
  const outside = a.people.find(
    (p) => eligibleRecruit(a, p) && !ids.includes(p.id),
  )!;
  expect(() => recruit(a, outside.id)).toThrow(/名册/);
  expect(() => issueDirective(a, { kind: "请调官吏" })).toThrow(/名册/);
  const chosen = round(recruit(a, ids[3]));
  expect(officeFunds(chosen)).toBe(officeFunds(a) - 10);
  expect(bureau(chosen).staff).toEqual([
    { id: ids[3], job: "", martial: false },
  ]);
  expect(bureau(chosen).ledger).toHaveLength(1);
  expect(doneThisMonth(chosen, "请调武官")).toBe(true);
  expect(() => recruit(chosen, ids[0])).toThrow(/已经/);
  expect(() => open(chosen)).toThrow(/已经/);
  const next = round(
    open(startDuty(advanceFullMonth(endDuty(chosen), chosen.month))),
  );
  expect(bureau(next).recommendations!.ids).not.toEqual(ids);
  expect(bureau(next).recommendations!.ids).not.toContain(ids[3]);
});

it("有机会遇到已登场的名臣，保留其专长和真实能力", () => {
  const s = official();
  let found = 0;
  for (let seed = 1; seed <= 120; seed++) {
    const list = recommendations({ ...s, seed });
    expect(list).toHaveLength(5);
    const notable = list.filter((p) => p.historical);
    expect(notable.length).toBeLessThanOrEqual(1);
    for (const p of notable) {
      expect(s.expansion!.life.activeHistoricalIds).toContain(p.id);
      found++;
    }
  }
  expect(found).toBeGreaterThan(0);
  expect(found).toBeLessThan(120);
  const a = open(s);
  const famous = recommendations(a).find((p) => p.historical)!;
  const n = round(recruit(a, famous.id));
  expect(n.people.find((p) => p.id === famous.id)).toMatchObject({
    name: famous.name,
    historical: true,
    specialty: famous.specialty,
    abilities: famous.abilities,
    met: true,
  });
});

it("旧文武候调册可互调，任命后按岗位结算，不越过任书权限", () => {
  const s = official(13);
  const [a, b] = s.people;
  bureau(s).staff.push(
    { id: a.id, job: "", martial: true },
    { id: b.id, job: "", martial: false },
  );
  const n = round(
    issueDirective(round(s), { kind: "任命", id: a.id, post: "参议" }),
  );
  expect(boostFrom(n, "参议")).toBe(Math.floor(a.abilities.insight / 20));
  expect(bureau(n).staff[0].martial).toBe(false);
  const m = round(issueDirective(n, { kind: "任命", id: b.id, post: "监军" }));
  expect(bureau(m).staff[1].martial).toBe(true);
  expect(boostFrom(m, "监军")).toBe(Math.floor(b.abilities.leadership / 20));
  const swapped = round(
    issueDirective(issueDirective(m, { kind: "免职", id: a.id }), {
      kind: "任命",
      id: a.id,
      post: "监军",
    }),
  );
  expect(bureau(swapped).staff.map((r) => r.job)).toEqual(["监军", ""]);
  expect(bureau(swapped).appointed).toEqual({ [a.id]: swapped.month });
  expect(() =>
    issueDirective(swapped, { kind: "任命", id: b.id, post: "内阁首辅" }),
  ).toThrow(/品级/);
});

it("不可重复招募、伪造名册或超额招人，剩余不足五人时不塞入重复人物", () => {
  const s = open(official());
  const id = recommendations(s)[0].id;
  bureau(s).staff.push({ id, job: "", martial: true });
  expect(() => recruit(s, id)).toThrow(/重复/);
  expect(bureau(open(s)).recommendations!.ids[0]).toBe(id);
  for (const ids of [[id, id], ["无此人"]]) {
    const bad = structuredClone(s);
    bureau(bad).recommendations!.ids = ids;
    expect(() => serializeCareer(bad)).toThrow(/举荐名册/);
  }
  const full = official();
  bureau(full).staff = full.people.slice(0, staffLimit(full)).map((p) => ({
    id: p.id,
    job: "",
    martial: false,
  }));
  expect(() => open(full)).toThrow(/名册已满/);
  const sparse = official();
  for (const p of sparse.people.slice(2)) p.availableMonth = sparse.month + 1;
  expect(new Set(recommendations(sparse).map((p) => p.id))).toEqual(
    new Set(sparse.people.slice(0, 2).map((p) => p.id)),
  );
  expect(() => open(official(0))).toThrow(/任免权/);
});

it("3.13 旧卷没有荐册也能继续，旧版请调武官回执占用同月名额", () => {
  const old = deserializeCareer(
    readFileSync("tests/fixtures/magistrate-v313.save.json", "utf8"),
  );
  const s = startDuty(advanceFullMonth(old, old.month));
  expect(bureau(round(open(s))).recommendations!.ids).toHaveLength(5);
  bureau(s).ledger.push({
    office: "mil-office-1-command-2",
    account: "military",
    action: "请调武官",
    month: s.month,
    cost: 10,
    grant: 0,
  });
  expect(() => open(round(s))).toThrow(/已经/);
});
