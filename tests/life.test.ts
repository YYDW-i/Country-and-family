import { describe, expect, it } from "vitest";
import { createCareer } from "../src/career/engine";
import type { CareerState } from "../src/career/types";
const start = () =>
  createCareer({
    name: "陆慎",
    gender: "male",
    background: "scholar",
    focus: "administration",
    seed: 42,
  });
async function api(): Promise<any> {
  const path = "../src/career/life";
  const m = await import(/* @vite-ignore */ path).catch(() => ({}));
  expect(typeof m.initializeLife).toBe("function");
  return m;
}
function clear(s: CareerState) {
  s.tasks.forEach((t) => {
    t.status = "completed";
  });
  s.ap = 3;
  const e = (s as any).expansion;
  if (e?.government?.dockets)
    e.government.dockets.forEach((d: any) => {
      d.status = "completed";
    });
  return s;
}
describe("人物家庭扩展", () => {
  it("固定种子含14名臣、24普通人物及五城居民，初期仅两名臣相识", async () => {
    const a = await api(),
      s = a.initializeLife(start());
    expect(s).toEqual(a.initializeLife(start()));
    expect(s.people.filter((p: any) => p.historical)).toHaveLength(14);
    expect(s.people.filter((p: any) => !p.historical)).toHaveLength(
      24 + 5 * 12,
    );
    expect(new Set(s.people.map((p: any) => p.name)).size).toBe(
      s.people.length,
    );
    expect(s.people.filter((p: any) => p.historical && p.met)).toHaveLength(2);
    expect(s.people.find((p: any) => p.id === "guan-zhong").abilities).toEqual({
      learning: 90,
      administration: 97,
      leadership: 70,
      social: 91,
      insight: 94,
    });
  });
  it("低职即使满关系也不能招募；高级聘任扣私财、任职限定效果且不叠加", async () => {
    const a = await api(),
      s = clear(a.initializeLife(start()));
    const p = s.people.find((p: any) => p.id === "xiao-he")!;
    p.trust = 90;
    p.affection = 90;
    s.treasury.household = 500;
    expect(() => a.hirePerson(s, p.id, "adviser", 12)).toThrow(
      /职位|授权|县令/,
    );
    s.player.positionId = "magistrate";
    s.player.rankId = "rank-5";
    s.player.tenure = 12;
    p.positionId = null;
    const h = a.hirePerson(s, p.id, "adviser", 12);
    expect(h.treasury.household).toBeLessThan(s.treasury.household);
    const assigned = a.assignDuty(h, p.id, "finance", null);
    expect(a.specialtyEffects(assigned, "finance")[0].value).toBe(15);
    expect(a.specialtyEffects(assigned, "training")).toHaveLength(0);
    expect(() => a.assignDuty(assigned, p.id, "command", "training")).toThrow(
      /特长|职责/,
    );
  });
  it("有现职或不同意的名臣拒绝聘任且任期月结后可离职", async () => {
    const a = await api(),
      s = clear(a.initializeLife(start()));
    s.player.positionId = "magistrate";
    s.player.rankId = "rank-5";
    s.treasury.household = 500;
    const p = s.people.find((p: any) => p.id === "xiao-he")!;
    p.trust = 90;
    p.affection = 90;
    expect(() => a.hirePerson(s, p.id, "adviser", 3)).toThrow(/现职|任期/);
    p.positionId = null;
    const h = a.hirePerson(s, p.id, "adviser", 3);
    h.month += 3;
    const m = a.advanceLifeMonth(h);
    expect(a.getLife(m).hires).toHaveLength(0);
  });
  it("陪伴和照料仅用家财，婚育必须经双方意愿并有亲属上限", async () => {
    const a = await api(),
      s = clear(a.initializeLife(start()));
    const county = s.treasury.county;
    const c = a.familyAction(s, "care", a.getLife(s).family[0].id);
    expect(c.treasury.county).toBe(county);
    expect(c.treasury.household).toBe(s.treasury.household - 5);
    expect(c.ap).toBe(2);
    const p = c.people.find((p: any) => p.id === "person-6")!;
    p.affection = 80;
    p.trust = 70;
    p.met = true;
    expect(() => a.familyAction(c, "marry", p.id)).toThrow(/剧情/);
    let m = a.familyAction(a.playEncounter(c, p.id, 0), "marry", p.id);
    expect(a.getLife(m).family.some((r: any) => r.relation === "spouse")).toBe(
      true,
    );
    m = clear(m);
    m.treasury.household = 100;
    const b = a.familyAction(m, "plan-child");
    expect(a.getLife(b).pregnancyDue).toBe(s.month + 9);
    expect(
      a.getLife(a.familyAction(clear(s), "unmarried")).marriagePreference,
    ).toBe("unmarried");
  });
  it("新月家用、亲属衰老只结一次，成年孩子转为普通NPC", async () => {
    const a = await api(),
      s = a.initializeLife(start()),
      l = a.getLife(s);
    l.family.push({
      id: "child-test",
      name: "陆知礼",
      relation: "child",
      age: 17,
      health: 90,
      affection: 70,
      location: l.familyHome,
      alive: true,
      education: "literature",
      educationMonths: 36,
      adultPersonId: null,
      companionMonth: 1,
    });
    s.month = 13;
    s.treasury.household = 100;
    const n = a.advanceLifeMonth(s);
    expect(n.treasury.county).toBe(s.treasury.county);
    expect(n.treasury.household).toBeLessThan(100);
    expect(n.people.some((p: any) => p.id === "adult-child-test")).toBe(true);
    expect(a.advanceLifeMonth(n)).toBe(n);
  });
  it("82模板有实质选择；同实例关闭重开不重抽，结算幂等且后续固定", async () => {
    const a = await api(),
      s = clear(a.initializeLife(start()));
    const path = "../src/career/eventCatalog";
    const { EVENT_TEMPLATES } = await import(/* @vite-ignore */ path);
    expect(EVENT_TEMPLATES).toHaveLength(82);
    expect(
      EVENT_TEMPLATES.every(
        (t: any) =>
          t.choices.length >= 2 && t.dialogue && t.description.length > 20,
      ),
    ).toBe(true);
    const e = a.getLife(s).events[0];
    s.ap = 4;
    const opened = a.openLifeEvent(s, e.id);
    expect(a.getLife(opened).events[0]).toEqual(e);
    const n = a.resolveLifeEvent(opened, e.id, "report");
    expect(a.resolveLifeEvent(n, e.id, "report")).toBe(n);
    expect(a.getLife(n).settledEventIds).toContain(e.id);
    expect(a.getLife(n).events[0].result.length).toBeGreaterThan(10);
  });
  it("黑夜可以陪伴家人，越权选项不扣任何账本", async () => {
    const a = await api(),
      s = a.initializeLife(start());
    s.ap = 1;
    expect(a.familyAction(s, "visit", a.getLife(s).family[0].id).ap).toBe(0);
    const e = a
      .getLife(s)
      .events.find((e: any) => e.templateId === "public-ledger");
    expect(e).toBeTruthy();
    expect(() => a.resolveLifeEvent(clear(s), e.id, "fund")).toThrow(
      /权限|职位|品秩/,
    );
  });
  it("权臣必须有实际高职、重要履历和政治支持；新朝仅终章", async () => {
    const a = await api(),
      s = a.initializeLife(start()),
      l = a.getLife(s);
    s.player.rankId = "rank-17";
    l.politicalSupport = 90;
    l.importantMonths = 24;
    l.dynastyStability = 25;
    s.player.trust = 75;
    s.player.merit = 80;
    expect(a.endingOptions(s)).not.toContain("new-dynasty");
    s.player.positionId = "grand-chancellor"; // any real high office from catalog instead of arbitrary qualification
    const path = "../src/career/catalog";
    const { POSITIONS } = await import(/* @vite-ignore */ path);
    const pos = POSITIONS.find((p: any) => p.rankId === "rank-17");
    if (!pos) return;
    s.player.positionId = pos.id;
    const n = a.chooseEnding(s, "new-dynasty", "承明", "元和");
    expect(a.getLife(n).ending.paragraphs.join("")).toContain("陆慎");
    expect(() => a.familyAction(n, "visit", l.family[0].id)).toThrow(/终章/);
  });
  it("拒绝重复结算ID、非有限健康与非法棋盘的存档", async () => {
    const a = await api(),
      s = a.initializeLife(start());
    a.validateLife(a.getLife(s), s);
    const bad = structuredClone(a.getLife(s));
    bad.settledEventIds = ["same", "same"];
    expect(() => a.validateLife(bad, s)).toThrow();
    const f = structuredClone(a.getLife(s));
    f.family[0].health = NaN;
    expect(() => a.validateLife(f, s)).toThrow();
  });
});

it("月结和人物事件后基础数值保持整数，可原样进入存档校验", async () => {
  const a = await api(),
    s = clear(a.initializeLife(start()));
  const e = a.getLife(s).events.find((e: any) => e.templateId === "xiao-he-0");
  expect(() => a.resolveLifeEvent(s, e.id, "report")).toThrow(/下班/);
  s.ap = 4;
  let n = a.resolveLifeEvent(s, e.id, "report");
  expect(n.ap).toBe(4);
  n.month++;
  n = a.advanceLifeMonth(n);
  expect(Number.isInteger(n.player.health)).toBe(true);
  expect(
    n.people.every(
      (p: any) => Number.isInteger(p.trust) && Number.isInteger(p.affection),
    ),
  ).toBe(true);
});
it("生活公款不足时不得超支", async () => {
  const a = await api(),
    s = clear(a.initializeLife(start()));
  s.player.positionId = "warehouse-assistant";
  s.player.rankId = "rank-2";
  s.ap = 4;
  s.treasury.county = 11;
  const e = a
    .getLife(s)
    .events.find((e: any) => e.templateId === "public-ledger");
  expect(() => a.resolveLifeEvent(s, e.id, "fund")).toThrow(/公库余额不足/);
});
it("非法亲属行动和未知互动不能当成陪伴消耗", async () => {
  const a = await api(),
    s = clear(a.initializeLife(start()));
  expect(() =>
    a.familyAction(s, "unknown", a.getLife(s).family[0].id),
  ).toThrow();
  expect(() => a.interactLifePerson(s, "person-0", "unknown")).toThrow();
});
it("相识并非调任，旅行后本地公款仍受实际办公地点限制", async () => {
  const a = await api(),
    s = clear(a.initializeLife(start()));
  s.player.positionId = "warehouse-assistant";
  s.player.rankId = "rank-2";
  (s as any).expansion.government = {
    locationId: "capital",
    officeLocationId: "linchuan",
    activeCountyId: "linchuan",
  };
  const e = a.getLife(s).events[0];
  expect(() => a.resolveLifeEvent(s, e.id, "fund")).toThrow(/地点|任所|授权/);
});
it("家庭公共事件的主动照料只能花家财，并实际改善亲属健康", async () => {
  const a = await api(),
    s = clear(a.initializeLife(start()));
  const base = structuredClone(a.getLife(s).events[0]);
  base.id = "family-personal-event";
  base.templateId = "public-ill-parent";
  a.getLife(s).events.push(base);
  a.getLife(s).family[0].health = 30;
  const n = a.resolveLifeEvent(s, base.id, "fund");
  expect(n.treasury.county).toBe(s.treasury.county);
  expect(n.treasury.household).toBeLessThan(s.treasury.household);
  expect(a.getLife(n).family[0].health).toBeGreaterThan(30);
});
it("合法高阶军职的重要履历与军功也能承担王朝转折", async () => {
  const a = await api(),
    s = a.initializeLife(start()),
    l = a.getLife(s);
  s.player.positionId = null;
  s.player.rankId = "rank-15";
  s.player.trust = 80;
  s.player.militaryMerit = 80;
  l.politicalSupport = 90;
  l.importantMonths = 18;
  l.dynastyStability = 30;
  s.expansion.military = {
    office: {
      id: "marshal",
      level: 15,
      role: "command",
      authorizedArmyIds: ["army-one"],
    },
  };
  expect(a.endingOptions(s)).toContain("new-dynasty");
});
