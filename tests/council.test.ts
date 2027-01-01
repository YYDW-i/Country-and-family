import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { serializeCareer, deserializeCareer } from "../src/career/persistence";
import { createFullCareer, advanceFullMonth } from "../src/career/fullCareer";
import { startDuty, endDuty, restOfficial } from "../src/career/workday";
import { officialStory } from "../src/career/authority";
import { audience, streetStories } from "../src/career/visitors";
import { resolveLifeEvent } from "../src/career/life";
import {
  issueDirective,
  officeHost,
  districtOf,
  craftsCost,
  maxCrafts,
  departmentSpent,
} from "../src/career/departments";
import { POSITIONS } from "../src/career/catalog";
import { previewRoutine } from "./legacyRoutine";
import { timeOf } from "../src/career/journey";
const county = () =>
  deserializeCareer(
    readFileSync("tests/fixtures/magistrate-v313.save.json", "utf8"),
  );
const applicant = (seed: number) =>
  createFullCareer({
    name: "林川",
    gender: "male",
    background: "scholar",
    focus: "administration",
    seed,
  });
describe("城中见闻与清晨接见", () => {
  it("官务不出现在街头，接见名额固定，答复或读档不换人、不重抽", () => {
    const counts = new Set<number>();
    for (let seed = 1; seed <= 12; seed++) {
      const src = applicant(seed);
      expect(
        streetStories(src).every((e) => !officialStory(e.templateId)),
      ).toBe(true);
      expect(streetStories(src).map((e) => e.templateId)).toContain(
        "street-lights",
      );
      expect(streetStories(src).map((e) => e.templateId)).not.toContain(
        "xiao-he-0",
      );
      const s = startDuty(src),
        ids = audience(s).ids;
      counts.add(ids.length);
      expect(s.rng).toBe(src.rng);
      const first = s.expansion!.life.events.find((e) => e.id === ids[0])!;
      expect(first.templateId).toBe("public-ledger");
      const heard = resolveLifeEvent(s, first.id, "report");
      expect(heard.ap).toBe(4);
      const copy = deserializeCareer(serializeCareer(heard));
      expect(audience(copy).ids).toEqual(ids);
      expect(audience(startDuty(copy)).ids).toEqual(ids);
      const next = startDuty(advanceFullMonth(endDuty(copy), 1));
      expect(audience(next).month).toBe(2);
      expect(audience(next).ids).not.toContain(first.id);
    }
    expect(counts).toEqual(new Set([1, 2, 3, 4]));
  });
  it("接引称谓随官职变化，县丞和通判也不会遇见另一个自己", () => {
    const s = county();
    expect(officeHost(s)).toBe("县丞");
    for (const pos of POSITIONS) {
      s.player.positionId = pos.id;
      expect(officeHost(s)).not.toBe(pos.name);
    }
  });
  it("拟办不改旧卷，退堂只到晌午，深夜结束后同月只发一次俸禄", () => {
    const a = startDuty(applicant(42)),
      before = serializeCareer(a);
    const preview = previewRoutine(a, 0);
    expect(serializeCareer(a)).toEqual(before);
    expect(preview.receipts.length).toBeGreaterThan(0);
    let s = endDuty(preview.next);
    for (const label of ["晌午", "黄昏", "深夜"]) {
      expect(timeOf(s)).toBe(label);
      s = restOfficial(s);
    }
    const n = advanceFullMonth(s, s.month);
    expect(timeOf(n)).toBe("清晨");
    expect(n.monthlyLedger).toHaveLength(1);
    expect(advanceFullMonth(n, s.month)).toBe(n);
  });
});
it("按人数收工钱，奇数向上取整，工坊上限、裁减和公账一并校验", () => {
  const s = startDuty(advanceFullMonth(county(), 1));
  const initial = s.treasury.county;
  for (const count of [-1, 0, 1.5, 13, Number.NaN])
    expect(() => issueDirective(s, { kind: "招募工匠", count })).toThrow();
  expect(craftsCost(3)).toBe(23);
  expect(maxCrafts({ ...s, treasury: { ...s.treasury, county: 22 } })).toBe(2);
  const next = issueDirective(s, { kind: "招募工匠", count: 3 });
  expect(initial - next.treasury.county).toBe(23);
  expect(departmentSpent(next)).toBe(23);
  expect(() => issueDirective(next, { kind: "裁减工匠", count: 4 })).toThrow();
  const reduced = issueDirective(next, { kind: "裁减工匠", count: 2 });
  expect(districtOf(deserializeCareer(serializeCareer(reduced))).crafts).toBe(
    1,
  );
  expect(() => issueDirective(reduced, { kind: "水渠" })).toThrow(/工匠/);
});

it("礼司教化同时计入民生、教育与农业，各项按月限次、分别入账", () => {
  const s = startDuty(advanceFullMonth(county(), 1));
  const n = issueDirective(issueDirective(s, { kind: "乡饮敬老" }), {
    kind: "刊印农书",
  });
  expect(n.county.education).toBe(s.county.education + 3);
  expect(n.county.livelihood).toBe(s.county.livelihood + 3);
  expect(districtOf(n).farm).toBe(districtOf(s).farm + 3);
  expect(departmentSpent(n)).toBe(32);
  for (const kind of ["乡饮敬老", "刊印农书"] as const)
    expect(() => issueDirective(n, { kind })).toThrow(/本月/);
  expect(departmentSpent(issueDirective(n, { kind: "兴学教化" }))).toBe(52);
  expect(deserializeCareer(serializeCareer(n))).toEqual(n);
});
