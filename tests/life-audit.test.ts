import { officeFunds } from "../src/career/mandate";
import { playEncounter } from "../src/career/life";
import { describe, expect, it } from "vitest";
import { createFullCareer } from "../src/career/fullCareer";
import { onGovernmentAppointment } from "../src/career/government";
import {
  familyAction,
  getLife,
  previewLifeChoice,
  relocateFamily,
  resolveLifeEvent,
} from "../src/career/life";
import type { CareerState } from "../src/career/types";

const start = () =>
  createFullCareer({
    name: "陆慎",
    gender: "female",
    background: "scholar",
    focus: "administration",
    seed: 42,
  });
function appointed(positionId: string, rankId: string) {
  const s = start();
  s.player.positionId = positionId;
  s.player.rankId = rankId;
  return onGovernmentAppointment(s);
}
const eventId = (s: CareerState) =>
  getLife(s).events.find((e) => e.templateId === "public-ledger")!.id;

describe("生活专项审查回归", () => {
  it("京城事件预览与实际同取衙署库，预览不改变状态", () => {
    const s = appointed("deputy-commissioner", "rank-12");
    s.treasury.county = 0;
    const before = structuredClone(s),
      id = eventId(s);
    const p = previewLifeChoice(s, id, "fund");
    expect(p.canAfford).toBe(true);
    expect(p.publicAfter).toBe(officeFunds(s) - 12);
    expect(s).toEqual(before);
    expect(officeFunds(resolveLifeEvent(s, id, "fund"))).toBe(p.publicAfter);
  });

  it.each(["库银", "任所", "实职", "上班点数"] as const)(
    "预览与实际都拒绝%s不足的选项",
    (kind) => {
      const s = appointed("warehouse-assistant", "rank-2");
      if (kind === "库银") s.treasury.county = 11;
      if (kind === "任所") s.expansion!.government.locationId = "capital";
      if (kind === "实职") s.player.positionId = "clerk";
      if (kind === "上班点数") s.ap = 0;
      const id = eventId(s);
      expect(previewLifeChoice(s, id, "fund").canAfford).toBe(false);
      expect(() => resolveLifeEvent(s, id, "fund")).toThrow();
    },
  );

  it("合法携家迁居同步配偶与成年子女的人物名录地点", () => {
    let s = playEncounter(start(), "person-6", 0);
    const p = s.people.find((p) => p.id === "person-6")!;
    p.met = true;
    p.trust = 70;
    p.affection = 80;
    s = familyAction(s, "marry", p.id);
    const childId = "adult-audit-child";
    s.people.push({
      ...s.people[0],
      id: childId,
      name: "陆知微",
      positionId: null,
    });
    getLife(s).family.push({
      id: "audit-child",
      name: "陆知微",
      relation: "child",
      age: 18,
      health: 95,
      affection: 70,
      location: "临川县",
      alive: true,
      education: null,
      educationMonths: 0,
      adultPersonId: childId,
      companionMonth: s.month,
    });
    s.expansion!.government.locationId = "capital";
    s = relocateFamily(s, "together");
    for (const id of [p.id, childId]) {
      expect(
        getLife(s).family.find((r) => r.adultPersonId === id)?.location,
      ).toBe("京城");
      expect(s.people.find((p) => p.id === id)?.location).toBe("京城");
    }
  });

  it("低阶事件结算保留基础奖励，无权后续等待适级授权", () => {
    const s = start(),
      id = eventId(s),
      n = resolveLifeEvent(s, id, "report");
    expect(n.player.merit).toBe(s.player.merit + 5);
    expect(
      getLife(n).events.some((e) => e.templateId === "public-boundary"),
    ).toBe(false);
    expect(getLife(n).events.find((e) => e.id === id)?.result).toMatch(
      /后续.*(?:权限|授权|条件|资格)/,
    );
  });

  it("无军职不能由民政后续直接生成军职专属事件", () => {
    const s = appointed("deputy-magistrate", "rank-4"),
      id = eventId(s);
    getLife(s).events.find((e) => e.id === id)!.templateId = "public-dyke";
    const n = resolveLifeEvent(s, id, "fund");
    expect(n.player.merit).toBe(s.player.merit + 10);
    expect(getLife(n).events.some((e) => e.templateId === "public-camp")).toBe(
      false,
    );
    expect(getLife(n).events.find((e) => e.id === id)?.result).toMatch(
      /后续.*(?:权限|授权|条件|资格)/,
    );
  });
});
