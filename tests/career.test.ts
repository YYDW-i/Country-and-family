import { describe, expect, it } from "vitest";
import {
  createCareer,
  resolveTask,
  previewMonth,
  advanceMonth,
  appointmentCandidates,
  acceptAppointment,
  declineAppointment,
  resign,
  appeal,
  setBudget,
  interactPerson,
} from "../src/career/engine";
import { POSITIONS, RANKS } from "../src/career/catalog";

const start = () =>
  createCareer({
    name: "陆慎",
    gender: "male",
    background: "scholar",
    focus: "administration",
    seed: 42,
  });
describe("自由生涯内核", () => {
  it("同种子生成相同的独立事件与26名去重人物", () => {
    const a = start();
    expect(a).toEqual(start());
    expect(a.ap).toBe(4);
    expect(a.people).toHaveLength(26);
    expect(new Set(a.people.map((p) => p.name)).size).toBe(26);
    expect(a.people.filter((p) => p.historical)).toHaveLength(2);
    expect(a.tasks[0].id).not.toBe(
      createCareer({
        name: "陆慎",
        gender: "male",
        background: "scholar",
        focus: "administration",
        seed: 43,
      }).tasks[0].id,
    );
  });
  it("所有品秩有定义且首批六级职权分别配置", () => {
    expect(RANKS).toHaveLength(18);
    expect(POSITIONS).toHaveLength(18);
    expect(new Set(POSITIONS.map((p) => p.rankId)).size).toBe(18);
    expect(POSITIONS[0].budgetLimit).toBe(0);
    expect(POSITIONS[5].budgetLimit).toBe(320);
    expect(RANKS.slice(10).map((r) => r.description.split("：")[0])).toEqual([
      "州属参议／部司参议",
      "州牧／侍郎佐",
      "布政副使／侍郎",
      "布政使／尚书佐",
      "巡抚／尚书",
      "总督／都御史",
      "参知政事／副宰辅",
      "宰辅／大都督",
    ]);
  });
  it("正确核账、错误复查与重复提交只产生一次真实结果", () => {
    const original = start();
    const task = original.tasks[0];
    const wrong = resolveTask(original, task.id, "verify", 999);
    expect(wrong.tasks[0].status).toBe("review");
    expect(wrong.player.completedTasks).toBe(0);
    expect(wrong.ap).toBe(3);
    const correct = resolveTask(
      wrong,
      task.id,
      "verify",
      task.ledger.recorded - task.ledger.received,
    );
    expect(correct.tasks[0].status).toBe("completed");
    expect(correct.player.completedTasks).toBe(1);
    expect(resolveTask(correct, task.id, "verify", 999)).toBe(correct);
    expect(original.ap).toBe(4);
    expect(original.tasks[0].status).toBe("pending");
    expect(correct.treasury).toEqual(original.treasury);
  });
  it("保留最后行动处理紧急公务，处理后可以正常用尽四行动", () => {
    let state = start();
    const person = state.people[0];
    state = interactPerson(state, person.id, "learn");
    state = interactPerson(state, person.id, "work");
    state = interactPerson(state, person.id, "learn");
    expect(() => interactPerson(state, person.id, "learn")).toThrow(/紧急/);
    state = resolveTask(state, state.tasks[0].id, "delegate");
    expect(state.ap).toBe(0);
    expect(state.tasks[0].status).toBe("delegated");
    expect(() => interactPerson(state, person.id, "work")).toThrow(/行动/);
  });
  it("月结预览无副作用，原子结算工资生活费，过期确认不会重复发薪", () => {
    const state = start();
    const copy = structuredClone(state);
    const preview = previewMonth(state);
    expect(state).toEqual(copy);
    const next = advanceMonth(state, state.month);
    expect(next.month).toBe(2);
    expect(next.treasury.household).toBe(
      state.treasury.household + preview.salary - preview.householdCost,
    );
    expect(next.treasury.county).toBe(
      state.treasury.county + preview.countyIncome - preview.countyExpense,
    );
    expect(next.lastSettledMonth).toBe(1);
    expect(next.monthlyLedger).toHaveLength(1);
    expect(advanceMonth(next, state.month)).toBe(next);
    expect(() => advanceMonth(next, 99)).toThrow(/月份/);
  });
  it("逾期产生提醒与处分但不直接终结生涯", () => {
    const state = start();
    const next = advanceMonth(state, 1);
    expect(previewMonth(state).warnings.join()).toMatch(/逾期|未办/);
    expect(next.tasks.find((t) => t.id === state.tasks[0].id)?.status).toBe(
      "overdue",
    );
    expect(next.player.discipline).toBeGreaterThan(0);
    expect(next.player.positionId).toBe(state.player.positionId);
    expect(next.ap).toBe(4);
    expect(next.history.some((h) => h.kind === "discipline")).toBe(true);
  });
  it("官品不直接增加权限，低阶不得签预算", () => {
    const state = start();
    state.player.rankId = RANKS[5].id;
    expect(() =>
      setBudget(state, {
        relief: 100,
        works: 80,
        security: 50,
        school: 0,
        reserve: 90,
      }),
    ).toThrow(/权限|授权/);
    const original = start();
    expect(appointmentCandidates(original)).toEqual([]);
    expect(() => acceptAppointment(original, "invented")).toThrow(/任命/);
  });
  it("通过正常公务和季度任命到达六级，县库预算守恒且不得超额", () => {
    let state = start();
    const attained = new Set([state.player.positionId]);
    for (
      let i = 0;
      i < 70 && state.player.positionId !== POSITIONS[5].id;
      i++
    ) {
      for (const task of state.tasks
        .filter(
          (t) =>
            t.status === "pending" ||
            t.status === "review" ||
            t.status === "overdue",
        )
        .slice(0, 3))
        state = resolveTask(
          state,
          task.id,
          "verify",
          task.ledger.recorded - task.ledger.received,
        );
      state = advanceMonth(state, state.month);
      const offer = appointmentCandidates(state).find(
        (o) => o.kind === "promotion",
      );
      if (offer) {
        state = acceptAppointment(state, offer.id);
        attained.add(state.player.positionId);
      }
    }
    expect(attained.size).toBe(6);
    expect(state.player.positionId).toBe(POSITIONS[5].id);
    const allocated = setBudget(state, {
      relief: 100,
      works: 80,
      security: 50,
      school: 0,
      reserve: 90,
    });
    expect(allocated.treasury).toEqual(state.treasury);
    expect(previewMonth(allocated).countyExpense).toBe(230);
    const next = advanceMonth(allocated, allocated.month);
    expect(next.treasury.county).toBe(
      allocated.treasury.county + previewMonth(allocated).countyIncome - 230,
    );
    expect(() =>
      setBudget(state, {
        relief: 321,
        works: 0,
        security: 0,
        school: 0,
        reserve: 0,
      }),
    ).toThrow(/额度|预算/);
    expect(() =>
      setBudget(state, {
        relief: -1,
        works: 0,
        security: 0,
        school: 0,
        reserve: 0,
      }),
    ).toThrow();
  });
  it("拒任、辞官与重新起用不凭空保留原职权，申诉仅消除一项处分", () => {
    let state = start();
    for (let i = 0; i < 6; i++) {
      for (const t of state.tasks
        .filter((t) => t.status === "pending")
        .slice(0, 3))
        state = resolveTask(
          state,
          t.id,
          "verify",
          t.ledger.recorded - t.ledger.received,
        );
      state = advanceMonth(state, state.month);
    }
    const offer = appointmentCandidates(state).find(
      (o) => o.kind === "promotion",
    )!;
    expect(offer).toBeDefined();
    const declined = declineAppointment(state, offer.id);
    expect(appointmentCandidates(declined).some((o) => o.id === offer.id)).toBe(
      false,
    );
    expect(declined.player.positionId).toBe(state.player.positionId);
    state = resign(state);
    expect(state.player.positionId).toBeNull();
    expect(previewMonth(state).salary).toBe(0);
    expect(() =>
      setBudget(state, {
        relief: 1,
        works: 0,
        security: 0,
        school: 0,
        reserve: 0,
      }),
    ).toThrow();
    state.player.discipline = 2;
    const appealed = appeal(state);
    expect(appealed.player.discipline).toBe(1);
    expect(appealed.ap).toBe(state.ap - 1);
  });
  it("学习与共事提升实际能力关系，人物身份与职位ID独立", () => {
    const state = start();
    const person = state.people.find((p) => p.name === "萧何")!;
    const next = interactPerson(state, person.id, "learn");
    expect(next.player.abilities.administration).toBeGreaterThan(
      state.player.abilities.administration,
    );
    expect(
      next.people.find((p) => p.id === person.id)!.affection,
    ).toBeGreaterThan(person.affection);
    expect(next.people.find((p) => p.id === person.id)!.met).toBe(true);
    expect(person.id).not.toBe(person.positionId);
    expect(() =>
      createCareer({
        name: "",
        gender: "male",
        background: "scholar",
        focus: "learning",
        seed: 1,
      }),
    ).toThrow();
  });
  it("续任不重复生成同一实例，季度窗口外不新增空缺", () => {
    let state = start();
    for (let month = 0; month < 6; month++) {
      for (const task of state.tasks.filter((t) => t.status === "pending"))
        state = resolveTask(
          state,
          task.id,
          "verify",
          task.ledger.recorded - task.ledger.received,
        );
      state = advanceMonth(state, state.month);
    }
    const quarterOfferIds = state.appointments.map((o) => o.id);
    state = resolveTask(state, state.tasks.at(-3)!.id, "report");
    const transfer = appointmentCandidates(state).find(
      (o) => o.kind === "transfer",
    )!;
    state = acceptAppointment(state, transfer.id);
    expect(new Set(state.tasks.map((t) => t.id)).size).toBe(state.tasks.length);
    expect(quarterOfferIds.every((id) => id.startsWith("offer-7-"))).toBe(true);
  });
  it("小额授权也能产生治理改善，县预算效果有逐月记录", () => {
    let state = start();
    state.player.positionId = POSITIONS[2].id;
    state.player.rankId = RANKS[2].id;
    state = setBudget(state, {
      relief: 0,
      works: 20,
      security: 0,
      school: 0,
      reserve: 0,
    });
    expect(previewMonth(state).countyEffects.waterworks).toBeGreaterThan(0);
    const next = advanceMonth(state, state.month);
    expect(next.county.waterworks).toBeGreaterThan(state.county.waterworks);
    expect(next.monthlyLedger[0].countyEffects.waterworks).toBe(
      next.county.waterworks - state.county.waterworks,
    );
  });
  it("办理往月逾期任务占用实际办理月份的委派人力", () => {
    let state = start();
    const oldTaskId = state.tasks[0].id;
    state = advanceMonth(state, state.month);
    const currentTaskId = state.tasks.find(
      (t) => t.month === state.month && t.urgent,
    )!.id;
    state = resolveTask(state, oldTaskId, "delegate");
    expect(() => resolveTask(state, currentTaskId, "delegate")).toThrow(/人力/);
    expect(state.tasks.find((t) => t.id === oldTaskId)!.resolvedMonth).toBe(2);
    expect(resolveTask(state, oldTaskId, "delegate")).toBe(state);
  });
  it("同职续任保留未办公务与当前草稿，不能免费消去月末责任", () => {
    let state = start();
    for (let i = 0; i < 6; i++) {
      for (const t of state.tasks.filter((t) => t.status === "pending"))
        state = resolveTask(
          state,
          t.id,
          "verify",
          t.ledger.recorded - t.ledger.received,
        );
      state = advanceMonth(state, state.month);
    }
    state.ui.draft.taskId = state.tasks.at(-1)!.id;
    state.ui.draft.answer = "尚未算完";
    const transfer = appointmentCandidates(state).find(
      (o) => o.kind === "transfer",
    )!;
    const next = acceptAppointment(state, transfer.id);
    expect(next.tasks).toEqual(state.tasks);
    expect(next.ui.draft).toEqual(state.ui.draft);
    expect(previewMonth(next).overdueTaskIds).toEqual(
      previewMonth(state).overdueTaskIds,
    );
    expect(next.ap).toBe(state.ap);
  });
  it("复查中相同错误答案重复提交幂等，改答影响考评且占用时段", () => {
    const state = start(),
      id = state.tasks[0].id;
    const wrong = resolveTask(state, id, "verify", 999);
    expect(resolveTask(wrong, id, "verify", 999)).toBe(wrong);
    const revised = resolveTask(wrong, id, "verify", 998);
    expect(revised.ap).toBe(wrong.ap - 1);
    expect(revised.player.trust).toBe(wrong.player.trust - 2);
    expect(revised.tasks[0].attempts).toBe(wrong.tasks[0].attempts + 1);
    const correct = resolveTask(
      revised,
      id,
      "verify",
      state.tasks[0].ledger.recorded - state.tasks[0].ledger.received,
    );
    expect(correct.tasks[0].status).toBe("completed");
  });
  it.each([
    [2, "relief"],
    [2, "security"],
    [2, "school"],
    [3, "relief"],
    [3, "works"],
    [3, "school"],
    [4, "security"],
    [4, "school"],
  ] as const)("第%d级即使未超总额度也拒绝范围外%s项目", (level, area) => {
    const state = start();
    state.player.positionId = POSITIONS[level].id;
    state.player.rankId = RANKS[level].id;
    expect(() =>
      setBudget(state, {
        relief: 0,
        works: 0,
        security: 0,
        school: 0,
        reserve: 0,
        [area]: 1,
      }),
    ).toThrow(/范围|项目|授权/);
  });
  it("职位配置明确区分可支配项目，县令才可配置全部项目", () => {
    expect(POSITIONS.slice(0, 6).map((p) => p.budgetAreas)).toEqual([
      [],
      [],
      ["works", "reserve"],
      ["security", "reserve"],
      ["relief", "works", "reserve"],
      ["relief", "works", "security", "school", "reserve"],
    ]);
  });
});
