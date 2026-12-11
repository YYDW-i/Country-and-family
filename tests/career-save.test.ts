import { describe, expect, it } from "vitest";
import {
  createCareer,
  resolveTask,
  advanceMonth,
  appointmentCandidates,
  acceptAppointment,
} from "../src/career/engine";
import {
  CAREER_STORAGE_PREFIX,
  serializeCareer,
  deserializeCareer,
  listCareerSlots,
  saveCareerSlot,
  loadCareerSlot,
  deleteCareerSlot,
} from "../src/career/persistence";

class MemoryStorage {
  data = new Map<string, string>();
  failKey = "";
  getItem(key: string) {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    if (key === this.failKey) throw new Error("QuotaExceededError");
    this.data.set(key, value);
  }
  removeItem(key: string) {
    this.data.delete(key);
  }
}
const start = () =>
  createCareer({
    name: "林慎",
    gender: "female",
    background: "farmer",
    focus: "insight",
    seed: 7,
  });
// 重算封装校验后仍应拒绝不合法的业务状态，不能只验证checksum。
function tamper(text: string, mutate: (s: any) => void) {
  const e = JSON.parse(text),
    s = JSON.parse(e.payload);
  mutate(s);
  e.payload = JSON.stringify(s);
  let h = 2166136261;
  for (let i = 0; i < e.payload.length; i++)
    h = Math.imul(h ^ e.payload.charCodeAt(i), 16777619);
  e.checksum = (h >>> 0).toString(16);
  return JSON.stringify(e);
}
describe("自由卷宗隔离与恢复", () => {
  it("往返保存全部UI草稿、事件实例、随机状态和结算标记", () => {
    let s = start();
    s = resolveTask(s, s.tasks[0].id, "delegate");
    s.ui.scene = "people";
    s.ui.panel = "tasks";
    s.ui.selectedPersonId = "zhuge-liang";
    s.ui.draft = {
      taskId: s.tasks[1].id,
      answer: "12",
      budget: { relief: 10, works: 0, security: 0, school: 0, reserve: 0 },
      saveName: "断点",
    };
    const text = serializeCareer(s);
    expect(JSON.parse(text).mode).toBe("free");
    const restored = deserializeCareer(text);
    expect(restored).toEqual(s);
    expect(advanceMonth(restored, restored.month)).toEqual(
      advanceMonth(s, s.month),
    );
  });
  it("拒绝损坏、跨模式、版本错与超大输入", () => {
    const text = serializeCareer(start()),
      e = JSON.parse(text);
    expect(() => deserializeCareer(text.slice(0, -3))).toThrow(/存档|卷宗/);
    expect(() =>
      deserializeCareer(JSON.stringify({ ...e, payload: e.payload + " " })),
    ).toThrow(/校验/);
    expect(() =>
      deserializeCareer(JSON.stringify({ ...e, mode: "training" })),
    ).toThrow(/模式/);
    expect(() =>
      deserializeCareer(JSON.stringify({ ...e, version: 999 })),
    ).toThrow();
    expect(() =>
      deserializeCareer(
        JSON.stringify({
          format: "shanhe-save",
          version: 1,
          payload: e.payload,
          checksum: e.checksum,
        }),
      ),
    ).toThrow();
    expect(() => deserializeCareer(" ".repeat(8_000_001))).toThrow(/过大/);
  });
  it.each([
    ["负家财", (s: any) => (s.treasury.household = -1)],
    ["无穷数值", (s: any) => (s.player.merit = 1e300)],
    ["越权县库预算", (s: any) => (s.budget.relief = 1)],
    ["非法职务", (s: any) => (s.player.positionId = "emperor")],
    ["未来结算", (s: any) => (s.lastSettledMonth = s.month)],
    ["重复人物ID", (s: any) => (s.people[1].id = s.people[0].id)],
    ["重复人物名", (s: any) => (s.people[1].name = s.people[0].name)],
    ["损坏凭证", (s: any) => (s.tasks[0].ledger.vouchers[0] = 999)],
    ["坏场景", (s: any) => (s.ui.scene = "training")],
    ["未知字段", (s: any) => (s.malicious = "unknown")],
    ["原型字段", (s: any) => (s.ui.constructor = { polluted: true })],
    ["错误关系", (s: any) => (s.ui.selectedPersonId = "missing")],
  ])("即使校验匹配也拒绝%s", (_, mutate) => {
    const valid = serializeCareer(start());
    const changed = tamper(valid, mutate);
    expect(() => deserializeCareer(changed)).toThrow();
  });
  it("序列化本身拒绝NaN，不能被JSON静默转成null", () => {
    const s = start();
    s.player.health = NaN;
    expect(() => serializeCareer(s)).toThrow();
  });
  it("10个手动3个自动槽在独立命名空间，不污染训练存档", () => {
    const storage = new MemoryStorage();
    storage.setItem("shanhe-save-slots", "training-data");
    const slots = listCareerSlots(storage);
    expect(slots).toHaveLength(13);
    expect(slots.filter((s) => s.kind === "manual")).toHaveLength(10);
    expect(slots.filter((s) => s.kind === "auto")).toHaveLength(3);
    const saved = saveCareerSlot(start(), "manual-1", "初任", storage);
    expect(saved.find((s) => s.id === "manual-1")).toMatchObject({
      empty: false,
      name: "初任",
      month: 1,
      playerName: "林慎",
    });
    expect(loadCareerSlot("manual-1", storage)).toEqual(start());
    expect(storage.getItem("shanhe-save-slots")).toBe("training-data");
    expect(
      [...storage.data.keys()]
        .filter((k) => k !== "shanhe-save-slots")
        .every((k) => k.startsWith(CAREER_STORAGE_PREFIX)),
    ).toBe(true);
    expect(() => saveCareerSlot(start(), "manual-11", "错误", storage)).toThrow(
      /槽/,
    );
    expect(() => loadCareerSlot("auto-0", storage)).toThrow(/槽/);
  });
  it("覆盖前保留备份，损坏主卷宗恢复上一次状态", () => {
    const storage = new MemoryStorage(),
      first = start();
    saveCareerSlot(first, "manual-1", "第一份", storage);
    saveCareerSlot(advanceMonth(first, 1), "manual-1", "第二份", storage);
    const main = [...storage.data.keys()].find((k) => k.endsWith("manual-1"))!;
    storage.setItem(main, "{损坏");
    expect(loadCareerSlot("manual-1", storage)).toEqual(first);
    expect(
      listCareerSlots(storage).find((s) => s.id === "manual-1"),
    ).toMatchObject({ name: "第一份", recovered: true });
    deleteCareerSlot("manual-1", storage);
    expect(
      listCareerSlots(storage).find((s) => s.id === "manual-1")?.empty,
    ).toBe(true);
    expect(() => loadCareerSlot("manual-1", storage)).toThrow();
  });
  it("临时或最终写入失败均保留已有主档，重新读取不会采用半成品", () => {
    for (const where of ["main", "temporary", "backup"]) {
      const storage = new MemoryStorage(),
        first = start();
      saveCareerSlot(first, "manual-1", "旧档", storage);
      const main = [...storage.data.keys()].find((k) =>
        k.endsWith("manual-1"),
      )!;
      storage.failKey =
        where === "main"
          ? main
          : where === "temporary"
            ? `${main}.tmp`
            : `${main}.bak`;
      expect(() =>
        saveCareerSlot(advanceMonth(first, 1), "manual-1", "新档", storage),
      ).toThrow(/保存|写入/);
      expect(loadCareerSlot("manual-1", storage)).toEqual(first);
    }
  });
  it("无效新状态在写入前被拒绝，不破坏现有卷宗", () => {
    const storage = new MemoryStorage(),
      first = start();
    saveCareerSlot(first, "manual-1", "旧档", storage);
    const bad = start();
    bad.ap = 9;
    const before = new Map(storage.data);
    expect(() => saveCareerSlot(bad, "manual-1", "坏档", storage)).toThrow();
    expect(storage.data).toEqual(before);
  });
  it("自动槽独立轮换替换，损坏槽可列出并删除", () => {
    const storage = new MemoryStorage();
    let s = start();
    for (let i = 0; i < 5; i++) {
      saveCareerSlot(s, `auto-${(i % 3) + 1}`, "月初", storage);
      s = advanceMonth(s, s.month);
    }
    expect(
      listCareerSlots(storage)
        .filter((s) => s.kind === "auto" && !s.empty)
        .map((s) => s.month),
    ).toEqual([4, 5, 3]);
    storage.setItem(`${CAREER_STORAGE_PREFIX}manual-2`, "broken");
    expect(
      listCareerSlots(storage).find((s) => s.id === "manual-2"),
    ).toMatchObject({ empty: false, corrupt: true });
    expect(() => loadCareerSlot("manual-2", storage)).toThrow();
    expect(
      deleteCareerSlot("manual-2", storage).find((s) => s.id === "manual-2")
        ?.empty,
    ).toBe(true);
  });
  it("正常逐级任用的每个月均可保存恢复，不重抽任务或改变任命", () => {
    let state = start();
    for (let i = 0; i < 40; i++) {
      for (const task of state.tasks
        .filter((t) => ["pending", "review", "overdue"].includes(t.status))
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
      if (offer) state = acceptAppointment(state, offer.id);
      expect(deserializeCareer(serializeCareer(state))).toEqual(state);
    }
    expect(state.player.positionId).toBe("magistrate");
  });
  it("从坏主档重试写入失败仍可恢复健康备份，孤立临时卷宗不会自动成为主档", () => {
    const storage = new MemoryStorage(),
      first = start();
    saveCareerSlot(first, "manual-1", "旧档", storage);
    saveCareerSlot(advanceMonth(first, 1), "manual-1", "新档", storage);
    const main = `${CAREER_STORAGE_PREFIX}manual-1`;
    storage.setItem(main, "bad");
    storage.failKey = main;
    expect(() =>
      saveCareerSlot(advanceMonth(first, 1), "manual-1", "重试", storage),
    ).toThrow();
    expect(loadCareerSlot("manual-1", storage)).toEqual(first);
    const pending = storage.getItem(`${main}.bak`)!;
    storage.failKey = "";
    storage.setItem(`${CAREER_STORAGE_PREFIX}manual-2.tmp`, pending);
    expect(
      listCareerSlots(storage).find((s) => s.id === "manual-2")!.empty,
    ).toBe(true);
    expect(() => loadCareerSlot("manual-2", storage)).toThrow(/空/);
  });
  it("往月委派实际办理月经存档恢复后继续限制当月人力", () => {
    let state = start();
    const id = state.tasks[0].id;
    state = resolveTask(advanceMonth(state, 1), id, "delegate");
    const restored = deserializeCareer(serializeCareer(state));
    expect(() =>
      resolveTask(
        restored,
        restored.tasks.find((t) => t.month === 2 && t.urgent)!.id,
        "delegate",
      ),
    ).toThrow(/人力/);
    expect(restored.tasks.find((t) => t.id === id)!.resolvedMonth).toBe(2);
  });
  it("拒绝未来或缺失的办理月份，即使卷宗校验匹配", () => {
    let state = start();
    state = resolveTask(state, state.tasks[0].id, "delegate");
    const valid = serializeCareer(state);
    expect(() =>
      deserializeCareer(tamper(valid, (s) => (s.tasks[0].resolvedMonth = 2))),
    ).toThrow();
    expect(() =>
      deserializeCareer(
        tamper(valid, (s) => (s.tasks[0].resolvedMonth = null)),
      ),
    ).toThrow();
  });
  it("反序列化拒绝总额合法但项目越权的已签预算", () => {
    const state = start();
    state.player.positionId = "warehouse-assistant";
    state.player.rankId = "rank-2";
    const valid = serializeCareer(state);
    expect(() =>
      deserializeCareer(tamper(valid, (s) => (s.budget.relief = 1))),
    ).toThrow(/授权|项目|范围/);
  });
});
