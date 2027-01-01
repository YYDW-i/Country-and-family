import { completeTransfer } from "../src/career/government";
import { officeFunds } from "../src/career/mandate";
import { civilPath, previousCivil } from "../src/career/catalog";
import { startDuty } from "../src/career/workday";
import { describe, expect, it } from "vitest";
import { createCareer } from "../src/career/engine";
import { POSITIONS } from "../src/career/catalog";
import {
  assignDuty,
  hirePerson,
  initializeLife,
  resolveLifeEvent,
} from "../src/career/life";
import {
  initializeGovernment,
  generateDocket,
  submitDocket,
  settleGovernmentMonth,
  eligibleForOffice,
  saveDocketDraft,
  travelGovernment,
  transferGovernmentOffice,
  validateGovernment,
  governmentState,
  availableDocketKinds,
  onGovernmentAppointment,
} from "../src/career/government";
import type { CareerState } from "../src/career/types";
import type { DocketKind, DocketPayload } from "../src/career/governmentTypes";

function at(level = 0, month = 1) {
  let s = createCareer({
    name: "试官",
    gender: "female",
    background: "scholar",
    focus: "administration",
    seed: 914,
  });
  s.month = month;
  s.player.positionId = POSITIONS[level].id;
  s.player.rankId = `rank-${level}`;
  return generateDocket(initializeGovernment(s));
}
function docket(kind: DocketKind, level: number) {
  let s = at(level);
  for (let month = 1; month < 24; month++) {
    s.month = month;
    s = generateDocket(s);
    const d = governmentState(s).dockets.find(
      (x) => x.kind === kind && x.month === month,
    );
    if (d) return { s, d };
  }
  throw new Error(`没有生成${kind}`);
}
function submit(kind: DocketKind, level: number, payload: DocketPayload) {
  const { s, d } = docket(kind, level);
  return { before: s, after: submitDocket(s, d.id, payload), d };
}

describe("十八品实权与多样案牍", () => {
  it("十八级各有实职，六组工作台，低阶无法处理高阶议程", () => {
    expect(POSITIONS).toHaveLength(18);
    for (let n = 0; n < 18; n++) expect(POSITIONS[n].rankId).toBe(`rank-${n}`);
    expect(
      new Set(
        Array.from(
          { length: 18 },
          (_, i) => governmentState(at(i)).dockets.at(-1)?.group,
        ),
      ).size,
    ).toBe(6);
    expect(availableDocketKinds(at(0))).toEqual(["priority", "evidence"]);
    expect(governmentState(at(0)).dockets).toHaveLength(2);
    expect(availableDocketKinds(at(17))).toHaveLength(9);
    const { s, d } = docket("council", 17);
    s.player.positionId = "clerk";
    s.player.rankId = "rank-0";
    expect(() =>
      submitDocket(s, d.id, {
        decision: "approve",
        department: "户部",
        reviewMonth: s.month + 1,
      }),
    ).toThrow(/权限|任书/);
  });
  it("排序按截止与签批权，不是账册差额；草稿可原样恢复", () => {
    const { s, d } = docket("priority", 0);
    const draft = {
      order: ["flood", "register", "grant"],
      assignments: { grant: "superior" },
    };
    const saved = saveDocketDraft(s, d.id, draft);
    expect(
      governmentState(JSON.parse(JSON.stringify(saved))).dockets.find(
        (x) => x.id === d.id,
      )?.draft,
    ).toEqual(draft);
    const good = submitDocket(saved, d.id, draft);
    const bad = submitDocket(s, d.id, {
      order: ["grant", "register", "flood"],
      assignments: { grant: "self" },
    });
    expect(governmentState(good).records.at(-1)!.score).toBeGreaterThan(
      governmentState(bad).records.at(-1)!.score,
    );
    expect(good.ap).toBe(s.ap);
    expect(s.ap).toBe(4);
    expect(submitDocket(good, d.id, draft)).toBe(good);
  });
  it("文契必须听证和选证物，巡查必须有限人手分两处", () => {
    const legal = submit("evidence", 3, {
      selected: ["seal", "witness"],
      decision: "rehear",
    });
    const wrong = submit("evidence", 3, {
      selected: ["copy"],
      decision: "convict",
    });
    expect(governmentState(legal.after).records.at(-1)!.score).toBeGreaterThan(
      governmentState(wrong.after).records.at(-1)!.score,
    );
    const { s, d } = docket("patrol", 3);
    expect(() =>
      submitDocket(s, d.id, { assignments: { market: "3", river: "2" } }),
    ).toThrow(/人手/);
    const covered = submitDocket(s, d.id, {
      assignments: { market: "2", river: "1" },
    });
    expect(governmentState(covered).followups.at(-1)?.kind).toBe("patrol");
    expect(covered.treasury.household).toBe(s.treasury.household);
    const clerk = docket("evidence", 0);
    const presented = submitDocket(clerk.s, clerk.d.id, {
      selected: ["seal", "witness"],
      decision: "rehear",
    });
    expect(
      governmentState(presented).dockets.find((x) => x.id === clerk.d.id)
        ?.result,
    ).toContain("上呈");
    expect(() =>
      submitDocket(clerk.s, clerk.d.id, {
        selected: ["seal"],
        decision: "convict",
      }),
    ).toThrow(/权限|任书/);
  });
  it("工程方案在风险、工期、县库间取舍，按余额签批重修", () => {
    const { s, d } = docket("engineering", 2);
    expect(submitDocket(s, d.id, { plan: "rebuild" }).treasury.county).toBe(
      s.treasury.county - 160,
    );
    expect(() =>
      submitDocket({ ...s, treasury: { ...s.treasury, county: 159 } }, d.id, {
        plan: "rebuild",
      }),
    ).toThrow(/库银/);
    const repair = submitDocket(s, d.id, { plan: "patch" });
    expect(repair.treasury.county).toBe(s.treasury.county - 20);
    expect(governmentState(repair).followups.at(-1)?.dueMonth).toBe(
      s.month + 1,
    );
    expect(governmentState(repair).followups.at(-1)?.waterworks).toBe(2);
  });
  it("三县调粮原子守恒、防同一库存重复拨付，不动家财国库", () => {
    const { s, d } = docket("grain", 7);
    const before = Object.values(governmentState(s).counties).reduce(
      (n, c) => n + c.grain,
      0,
    );
    expect(() =>
      submitDocket(s, d.id, {
        transfers: [
          { from: "linchuan", to: "linjiang", amount: 400 },
          { from: "linchuan", to: "yongan", amount: 400 },
        ],
      }),
    ).toThrow(/库存|余粮/);
    const a = submitDocket(s, d.id, {
      transfers: [{ from: "linchuan", to: "linjiang", amount: 120 }],
    });
    expect(
      Object.values(governmentState(a).counties).reduce(
        (n, c) => n + c.grain,
        0,
      ),
    ).toBe(before);
    expect(governmentState(a).counties.linchuan.grain).toBe(380);
    expect(a.treasury.household).toBe(s.treasury.household);
    expect(a.treasury.national).toBe(s.treasury.national);
    expect(submitDocket(a, d.id, { transfers: [] })).toBe(a);
  });
  it("考评引用实际办件，不允许凭空授优", () => {
    const { s, d } = docket("evaluation", 6);
    const a = submitDocket(s, d.id, {
      personId: "person-1",
      recommendation: "commend",
      selected: [],
    });
    expect(governmentState(a).evaluations.at(-1)?.accurate).toBe(false);
    expect(governmentState(a).records.at(-1)!.score).toBeLessThan(60);
  });
  it("政策扣任所银并产生下月民生效果，复议仅登记不重复拨款", () => {
    const { s, d } = docket("policy", 12);
    s.treasury.national = 1000;
    const a = submitDocket(s, d.id, { plan: "relief" });
    expect(officeFunds(a)).toBe(officeFunds(s) - 120);
    expect(a.treasury.national).toBe(1000);
    expect(a.treasury.county).toBe(s.treasury.county);
    const b = settleGovernmentMonth({ ...a, month: a.month + 1 });
    expect(
      governmentState(b).counties.linchuan.indicators.livelihood,
    ).toBeGreaterThan(
      governmentState(a).counties.linchuan.indicators.livelihood,
    );
    expect(settleGovernmentMonth(b)).toBe(b);
    const council = docket("council", 17);
    council.s.treasury.national = 2000;
    const review = submitDocket(council.s, council.d.id, {
      decision: "reconsider",
      department: "户部",
      reviewMonth: council.s.month + 1,
    });
    expect(review.treasury.national).toBe(2000);
    expect(governmentState(review).followups.at(-1)?.kind).toBe("council");
  });
  it("协调需明确责任人和复查月；办案限清晨，黑夜仍可出行", () => {
    const { s, d } = docket("coordination", 9);
    expect(() =>
      submitDocket(s, d.id, { personId: "nobody", reviewMonth: s.month + 1 }),
    ).toThrow(/责任|官员/);
    const a = submitDocket(s, d.id, {
      personId: "person-1",
      reviewMonth: s.month + 2,
    });
    expect(governmentState(a).followups.at(-1)?.personId).toBe("person-1");
    const zero = { ...s, ap: 0 };
    expect(() => submitDocket(zero, d.id, {})).toThrow(/下班/);
    const last = { ...s, ap: 1 };
    expect(travelGovernment(last, "capital").ap).toBe(0);
  });
  it("五地差旅花家财和时段；季度空缺才能真实跨县平调、保留各县粮库", () => {
    const s = at(5);
    s.player.tenure = 12;
    s.treasury.household = 100;
    const moved = travelGovernment(s, "yongan");
    expect(governmentState(moved).locationId).toBe("linchuan");
    expect(moved.voyage?.to).toBe("yongan");
    expect(() => travelGovernment(moved, "capital")).toThrow();
    expect(moved.ap).toBe(3);
    expect(moved.treasury.household).toBe(94);
    const vacancy = governmentState(s).vacancies.find(
      (v) => v.positionId === s.player.positionId && v.locationId === "yongan",
    )!;
    expect(vacancy).toBeDefined();
    const pending = transferGovernmentOffice(s, vacancy.id);
    expect(pending.expansion!.government.activeCountyId).toBe("linchuan");
    expect(completeTransfer(pending)).toBe(pending);
    const t = completeTransfer({ ...pending, month: pending.month + 1 });
    expect(governmentState(t).activeCountyId).toBe("yongan");
    expect(t.treasury.county).toBe(governmentState(s).counties.yongan.treasury);
    expect(t.player.tenure).toBe(0);
    expect(governmentState(t).reports.some((r) => r.kind === "term")).toBe(
      true,
    );
    expect(() => transferGovernmentOffice(t, vacancy.id)).toThrow(/空缺|任期/);
    expect(
      t.tasks.filter(
        (task) =>
          task.urgent && ["pending", "review", "overdue"].includes(task.status),
      ),
    ).toHaveLength(0);
    let afterTransfer = { ...t, month: t.month + 1, ap: 4 };
    for (const d of governmentState(t).dockets.filter(
      (d) => d.status === "pending",
    )) {
      afterTransfer = submitDocket(
        afterTransfer,
        d.id,
        d.kind === "engineering"
          ? { plan: "patch" }
          : d.kind === "patrol"
            ? { assignments: { market: "2", river: "1" } }
            : d.kind === "priority"
              ? {
                  order: ["flood", "register", "grant"],
                  assignments: { grant: "superior" },
                }
              : { selected: ["seal", "witness"], decision: "rehear" },
      );
    }
    expect(afterTransfer.ap).toBe(4);
  });
  it("每年只记一次考绩；按玩家文职表验证各实职门槛", () => {
    let s = at(0);
    s.treasury.national = 1000;
    s = settleGovernmentMonth({ ...s, month: 13 });
    expect(
      governmentState(s).reports.filter((r) => r.kind === "annual"),
    ).toHaveLength(1);
    expect(settleGovernmentMonth(s)).toBe(s);
    for (const level of civilPath.slice(1)) {
      s.player.positionId = POSITIONS[previousCivil(level)].id;
      s.player.rankId = `rank-${level - 1}`;
      s.player.tenure = 36;
      s.player.completedTasks = 200;
      s.player.trust = 100;
      s.player.discipline = 0;
      for (const k of Object.keys(
        s.player.abilities,
      ) as (keyof CareerState["player"]["abilities"])[])
        s.player.abilities[k] = 100;
      governmentState(s).reports.push({
        id: `term-${level}`,
        kind: "term",
        fromMonth: 1,
        toMonth: 12,
        officeId: POSITIONS[previousCivil(level)].id,
        completed: 18,
        overdue: 0,
        average: 90,
        expenditure: 30,
        grade: "优",
        text: "完整任期审计合格",
      });
      governmentState(s).reports[0].grade = "良";
      const offer = {
        id: `offer-${level}`,
        positionId: POSITIONS[level].id,
        rankId: `rank-${level}`,
        month: 13,
        expiresMonth: 15,
        kind: "promotion" as const,
      };
      s.appointments = [offer];
      expect(
        eligibleForOffice(s, offer, POSITIONS[level]),
        `第${level}级应可达`,
      ).toBe(true);
    }
  });
  it("嵌套验证拒绝NaN、重复结算ID和伪造超权案卷", () => {
    const s = at(0);
    const g = structuredClone(governmentState(s));
    g.counties.linchuan.grain = NaN;
    expect(() => validateGovernment(g, s)).toThrow();
    const b = structuredClone(governmentState(s));
    b.settledDocketIds = ["a", "a"];
    expect(() => validateGovernment(b, s)).toThrow();
    const c = structuredClone(governmentState(s));
    c.dockets[0].minLevel = -1;
    expect(() => validateGovernment(c, s)).toThrow();
    const complete = submitDocket(s, g.dockets[0].id, {
      order: ["flood", "register", "grant"],
      assignments: { grant: "superior" },
    });
    const duplicate = structuredClone(governmentState(complete));
    duplicate.records.push({ ...duplicate.records[0], id: "duplicate-reward" });
    expect(() => validateGovernment(duplicate, complete)).toThrow();
    const wrongIndicators = structuredClone(governmentState(s));
    wrongIndicators.counties.linchuan.indicators = {
      livelihood: 20,
      security: 20,
      waterworks: 20,
      arbitrary: 20,
    } as unknown as CareerState["county"];
    expect(() => validateGovernment(wrongIndicators, s)).toThrow();
  });
  it("升任必须有当季未占空缺，任书生效消耗空缺；续任保留未结草稿", () => {
    const s = at(0);
    s.player.tenure = 9;
    s.player.completedTasks = 10;
    s.player.trust = 90;
    s.player.abilities.administration = 90;
    const p = POSITIONS[1];
    const offer = {
      id: "real-vacancy",
      positionId: p.id,
      rankId: p.rankId,
      kind: "promotion" as const,
      month: s.month,
      expiresMonth: s.month + 2,
    };
    expect(eligibleForOffice(s, offer, p)).toBe(true);
    const noVacancy = structuredClone(s);
    governmentState(noVacancy).vacancies = [];
    expect(eligibleForOffice(noVacancy, offer, p)).toBe(false);
    const expired = structuredClone(s);
    governmentState(expired).vacancies.forEach((v) => (v.expiresMonth = 0));
    expect(eligibleForOffice(expired, offer, p)).toBe(false);
    const changed = structuredClone(s);
    changed.player.positionId = p.id;
    changed.player.rankId = p.rankId;
    const a = onGovernmentAppointment(changed);
    expect(
      governmentState(a).vacancies.some(
        (v) => v.positionId === p.id && v.filled,
      ),
    ).toBe(true);
    const stable = saveDocketDraft(
      a,
      governmentState(a).dockets.find((d) => d.status === "pending")!.id,
      { selected: ["seal"] },
    );
    expect(onGovernmentAppointment(stable)).toBe(stable);
    expect(
      governmentState(stable)
        .vacancies.filter((v) => v.positionId === "chancellor")
        .every((v) => v.locationId === "capital"),
    ).toBe(true);
  });
  it("终章和进行中的战役锁定政务与差旅", () => {
    const { s, d } = docket("priority", 0);
    const ending = structuredClone(s);
    (ending.expansion! as unknown as { life: { ending: unknown } }).life = {
      ending: { kind: "retired" },
    };
    expect(() =>
      submitDocket(ending, d.id, {
        order: ["flood", "register", "grant"],
        assignments: { grant: "superior" },
      }),
    ).toThrow(/终章|结束/);
    expect(() => travelGovernment(ending, "frontier")).toThrow(/终章|结束/);
    const battle = structuredClone(s);
    (
      battle.expansion! as unknown as { military: { pending: unknown } }
    ).military = { pending: { id: "battle" } };
    expect(() => travelGovernment(battle, "capital")).toThrow(/战役/);
  });
  it("事件与公务按实支合计，超过旧月额度仍能依法支用", () => {
    const { s: original, d } = docket("patrol", 2);
    const s = initializeLife(original);
    s.expansion!.life.events.push({
      id: "school-budget",
      templateId: "public-school",
      month: s.month,
      deadline: s.month + 3,
      seed: 17,
      location: "临川县",
      personId: null,
      status: "open",
      choiceId: null,
      result: "",
      followupOf: null,
    });
    const funded = resolveLifeEvent(s, "school-budget", "fund");
    expect(funded.treasury.county).toBe(s.treasury.county - 20);
    expect(
      submitDocket(funded, d.id, { assignments: { market: "2", river: "1" } })
        .treasury.county,
    ).toBeLessThan(funded.treasury.county);
    expect(funded.treasury.household).toBe(s.treasury.household);
  });
  it("名臣受聘实际民生职责只改善已拨款项目后效，不创造钱粮政绩", () => {
    let s = at(8, 20);
    s = initializeLife(s);
    const fan = s.people.find((p) => p.id === "fan-zhongyan")!;
    fan.location = "临川县";
    fan.availableMonth = 8;
    fan.met = true;
    fan.trust = 70;
    fan.affection = 70;
    s.expansion!.life.activeHistoricalIds.push(fan.id);
    const d = governmentState(s).dockets.find(
      (d) => d.kind === "policy" && d.month === 20,
    )!;
    const plain = submitDocket(s, d.id, { plan: "relief" });
    const hired = assignDuty(
      hirePerson(startDuty(s), fan.id, "adviser"),
      fan.id,
      "livelihood",
    );
    const improved = submitDocket(hired, d.id, { plan: "relief" });
    expect(governmentState(improved).followups.at(-1)!.livelihood).toBe(7);
    expect(governmentState(plain).followups.at(-1)!.livelihood).toBe(6);
    expect(improved.treasury.national).toBe(plain.treasury.national);
    expect(improved.player.merit).toBe(plain.player.merit);
    expect(
      governmentState(improved).dockets.find((x) => x.id === d.id)!.result,
    ).toContain("范仲淹");
  });
  it("狄仁杰只改善证据齐备的复核准确性，不替玩家补齐缺证", () => {
    const { s: original, d } = docket("evidence", 6);
    let s = initializeLife(original);
    s.month = 20;
    const di = s.people.find((p) => p.id === "di-renjie")!;
    di.location = "临川县";
    di.availableMonth = 8;
    di.met = true;
    di.trust = 70;
    di.affection = 70;
    s.expansion!.life.activeHistoricalIds.push(di.id);
    s = assignDuty(
      hirePerson(startDuty(s), di.id, "adviser"),
      di.id,
      "justice",
    );
    const valid = submitDocket(s, d.id, {
      selected: ["seal", "witness"],
      decision: "rehear",
    });
    const invalid = submitDocket(s, d.id, {
      selected: ["copy"],
      decision: "convict",
    });
    expect(governmentState(valid).records.at(-1)!.score).toBe(96);
    expect(governmentState(valid).records.at(-1)!.feedback).toContain("狄仁杰");
    expect(governmentState(invalid).records.at(-1)!.score).toBe(25);
  });
  it("张居正只折减有真实问题办件且已采证的复查费用", () => {
    const { s: original, d } = docket("evaluation", 6);
    let s = initializeLife(original);
    s.month = 20;
    const priority = governmentState(s).dockets.find(
      (x) => x.kind === "priority",
    )!;
    s = submitDocket(s, priority.id, {
      order: ["grant", "register", "flood"],
      assignments: { grant: "superior" },
    });
    const evidence = governmentState(s).records.at(-1)!;
    const plain = submitDocket(s, d.id, {
      personId: "person-2",
      selected: [evidence.id],
      recommendation: "review",
    });
    const zhang = s.people.find((p) => p.id === "zhang-juzheng")!;
    zhang.location = "临川县";
    zhang.availableMonth = 8;
    zhang.met = true;
    zhang.trust = 70;
    zhang.affection = 70;
    s.expansion!.life.activeHistoricalIds.push(zhang.id);
    s = assignDuty(hirePerson(s, zhang.id, "adviser"), zhang.id, "supervision");
    const discounted = submitDocket(s, d.id, {
      personId: "person-2",
      selected: [evidence.id],
      recommendation: "review",
    });
    expect(governmentState(plain).records.at(-1)!.cost).toBe(20);
    expect(governmentState(discounted).records.at(-1)!.cost).toBe(17);
    expect(governmentState(discounted).followups.at(-1)!.text).toContain(
      "复查",
    );
    expect(governmentState(discounted).records.at(-1)!.feedback).toContain(
      "张居正",
    );
    expect(() =>
      submitDocket(s, d.id, {
        personId: "person-2",
        selected: ["fabricated"],
        recommendation: "review",
      }),
    ).toThrow(/记录/);
  });
});
