import {
  atlas,
  travelCities,
  seasonDate,
  oldCalendar,
  resumeJourney,
  voyageSchema,
} from "./journey";
import { enlist } from "./campLife";
import { patrol } from "./skirmish";
import { petitionFor } from "./petitions";
import { gameStorage } from "../persistence/player";
import { campName, ranks, rankOf } from "./frontier";
import type { CareerState, CareerUI } from "./types";
import { BACKGROUNDS, FOCUSES, POSITIONS, RANKS } from "./catalog";
import { localPopulation } from "./encounters";
import { fullOfficeName } from "./mandate";
import { validateGovernment } from "./government";
import { validateLife } from "./life";
import { validateMilitary } from "./military";
export const CAREER_STORAGE_PREFIX = "shanhe-free-career-v1:";
export type CareerStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;
export interface CareerSlot {
  id: string;
  kind: "manual" | "auto";
  empty: boolean;
  name: string;
  savedAt: string;
  month: number;
  playerName: string;
  scene: CareerUI["scene"];
  chapter?: string;
  journeyDate?: string;
  art?: string;
  recovered?: boolean;
  corrupt?: boolean;
}
function checksum(value: string) {
  let h = 2166136261;
  for (let i = 0; i < value.length; i++)
    h = Math.imul(h ^ value.charCodeAt(i), 16777619);
  return (h >>> 0).toString(16);
}
function ensure(value: unknown, message = "卷宗状态无效"): asserts value {
  if (!value) throw new Error(message);
}
const integer = (v: unknown, min = 0, max = 1_000_000_000) =>
  typeof v === "number" && Number.isSafeInteger(v) && v >= min && v <= max;
const string = (v: unknown, max = 2000) =>
  typeof v === "string" && v.length <= max;
function exact(value: unknown, keys: string): Record<string, unknown> {
  ensure(value && typeof value === "object" && !Array.isArray(value));
  const proto = Object.getPrototypeOf(value);
  ensure(proto === Object.prototype || proto === null, "卷宗对象原型无效");
  const record = value as Record<string, unknown>,
    expected = keys.split(" ");
  ensure(
    Object.keys(record).length === expected.length &&
      expected.every((k) => Object.hasOwn(record, k)),
    "卷宗字段缺失或未知",
  );
  return record;
}
function safeTree(value: unknown, depth = 0) {
  ensure(depth < 20, "卷宗嵌套过深");
  if (value === null || typeof value === "boolean") return;
  if (typeof value === "number") {
    ensure(Number.isFinite(value), "卷宗数值无效");
    return;
  }
  if (typeof value === "string") {
    ensure(value.length <= 8_000_000, "卷宗文字过长");
    return;
  }
  ensure(value && typeof value === "object", "卷宗不是可序列化数据");
  ensure(
    Array.isArray(value) ||
      Object.getPrototypeOf(value) === Object.prototype ||
      Object.getPrototypeOf(value) === null,
    "卷宗对象原型无效",
  );
  for (const [key, item] of Object.entries(value)) {
    ensure(!["__proto__", "constructor"].includes(key), "卷宗含危险字段");
    safeTree(item, depth + 1);
  }
}
function validateAbilities(value: unknown) {
  const a = exact(value, "learning administration leadership social insight");
  ensure(
    Object.values(a).every((v) => integer(v, 0, 100)),
    "能力数值无效",
  );
}
function validateBudget(value: unknown) {
  const b = exact(value, "relief works security school reserve");
  ensure(
    Object.values(b).every((v) => integer(v, 0, 1_000_000)),
    "预算数值无效",
  );
}
function validateIndicators(value: unknown) {
  const c = exact(value, "livelihood security waterworks education");
  ensure(
    Object.values(c).every((v) => integer(v, 0, 100)),
    "地方指标无效",
  );
}
function unique(values: string[]) {
  return new Set(values).size === values.length;
}
import { EXAMS, validateOrigin } from "./origins";
import { packMap, unpackMap } from "../persistence/mapCodec";
function validateCareer(value: unknown): asserts value is CareerState {
  safeTree(value);
  const expanded =
    typeof value === "object" &&
    value !== null &&
    Object.hasOwn(value, "expansion");
  exact(
    value,
    "mode schemaVersion seed rng month ap player treasury county budget tasks people appointments declinedOfferIds history monthlyLedger lastSettledMonth ui" +
      (expanded ? " expansion" : "") +
      (Object.hasOwn(value as object, "voyage") ? " voyage" : "") +
      (Object.hasOwn(value as object, "prologue") ? " prologue" : "") +
      (Object.hasOwn(value as object, "dutyMonth") ? " dutyMonth" : ""),
  );
  const s = value as CareerState;
  if (s.voyage !== undefined) {
    const v = voyageSchema.parse(s.voyage);
    if (s.prologue)
      ensure(
        atlas.some((a) => a.id === v.city) &&
          v.to !== v.city &&
          s.ap > 0 &&
          (s.prologue.path === "civil" || v.admitted === undefined),
        "当前城市或时段无效",
      );
    else
      ensure(
        v.admitted === undefined && travelCities.some((a) => a.id === v.city),
        "任所行程无效",
      );
    if (v.to !== undefined)
      ensure(
        (s.prologue ? atlas : travelCities).some((a) => a.id === v.to),
        "目的地无效",
      );
  }
  if (Object.hasOwn(s, "prologue")) {
    ensure(!!s.voyage, "无行程记录");
    validateOrigin(s);
  }
  ensure(s.mode === "free" && s.schemaVersion === 1, "存档模式或版本无效");
  ensure(
    integer(s.seed, 0, 4294967295) && integer(s.rng, 0, 4294967295),
    "随机状态无效",
  );
  ensure(
    integer(s.month, 1, 2400) &&
      integer(s.ap, 0, 4) &&
      (s.dutyMonth === undefined ||
        (integer(s.dutyMonth, 1, s.month) &&
          (s.dutyMonth !== s.month || !s.prologue))) &&
      integer(s.lastSettledMonth, 0, 2399) &&
      s.lastSettledMonth === s.month - 1,
    "月份、行动或结算标记无效",
  );
  const p = s.player;
  exact(
    p,
    "id name gender background focus age abilities rankId positionId tenure merit trust completedTasks discipline health stress militaryMerit",
  );
  ensure(
    p.id === "player" &&
      string(p.name, 24) &&
      p.name.trim().length > 0 &&
      ["male", "female"].includes(p.gender),
    "角色身份无效",
  );
  ensure(
    BACKGROUNDS.some((b) => b.id === p.background) &&
      FOCUSES.some((f) => f.id === p.focus),
    "角色倾向无效",
  );
  validateAbilities(p.abilities);
  const rank = RANKS.findIndex((r) => r.id === p.rankId),
    position = POSITIONS.find((pos) => pos.id === p.positionId);
  ensure(
    rank >= 0 &&
      (p.positionId === null || position) &&
      (!position || rank >= RANKS.findIndex((r) => r.id === position.rankId)),
    "官品或职务无效",
  );
  ensure(
    integer(p.age, 18, 250) &&
      integer(p.tenure, 0, s.month - 1) &&
      integer(p.merit) &&
      integer(p.completedTasks) &&
      integer(p.discipline) &&
      integer(p.militaryMerit),
    "人物履历数值无效",
  );
  ensure(
    [p.trust, p.health, p.stress].every((v) => integer(v, 0, 100)),
    "人物状况无效",
  );
  const treasury = exact(s.treasury, "household county national military");
  ensure(
    Object.values(treasury).every((v) => integer(v)),
    "账本金额无效",
  );
  validateIndicators(s.county);
  validateBudget(s.budget);
  ensure(
    (Object.keys(s.budget) as (keyof CareerState["budget"])[]).every(
      (k) => s.budget[k] === 0 || position?.budgetAreas.includes(k),
    ),
    "预算项目超出职位授权范围",
  );
  const total = Object.values(s.budget).reduce((sum, n) => sum + n, 0);
  ensure(
    total <= (position?.budgetLimit ?? 0) &&
      total <=
        (s.expansion?.government.officeLocationId === "capital"
          ? s.treasury.national
          : s.treasury.county),
    "预算超出职位授权或县库余额",
  );
  ensure(
    Array.isArray(s.people) &&
      (expanded
        ? s.people.length >= 38 &&
          s.people.length <=
            38 +
              localPopulation +
              (s.expansion?.life.family.filter(
                (r) => r.relation === "child" && r.adultPersonId,
              ).length ?? 0) +
              8
        : s.people.length === 26),
    "人物池无效",
  );
  for (const person of s.people) {
    exact(
      person,
      "id name age historical prototype abilities trust affection personality stance positionId location availableMonth met specialty",
    );
    ensure(
      string(person.id, 80) &&
        person.id.length > 0 &&
        person.id !== "player" &&
        string(person.name, 24) &&
        person.name.length > 0 &&
        integer(person.age, expanded ? 0 : 18, 250),
      "人物身份无效",
    );
    ensure(
      typeof person.historical === "boolean" &&
        typeof person.met === "boolean" &&
        integer(person.availableMonth, 1, expanded ? 2147483647 : 2400),
      "人物状态无效",
    );
    ensure(
      [
        person.prototype,
        person.personality,
        person.stance,
        person.location,
        person.specialty,
      ].every((v) => string(v)),
      "人物资料无效",
    );
    ensure(
      person.positionId === null ||
        (string(person.positionId, 80) && person.positionId !== person.id),
      "人物与职位不能混用",
    );
    validateAbilities(person.abilities);
    ensure(
      integer(person.trust, 0, 100) && integer(person.affection, 0, 100),
      "人物关系无效",
    );
  }
  ensure(
    unique(s.people.map((p) => p.id)) && unique(s.people.map((p) => p.name)),
    "人物ID或姓名重复",
  );
  ensure(
    s.people.filter((p) => p.historical).length === (expanded ? 14 : 2) &&
      s.people.some(
        (p) => p.id === "xiao-he" && p.name === "萧何" && p.historical,
      ) &&
      s.people.some(
        (p) => p.id === "zhuge-liang" && p.name === "诸葛亮" && p.historical,
      ),
    "先期名臣池无效",
  );
  const peopleIds = new Set(s.people.map((p) => p.id));
  ensure(Array.isArray(s.tasks) && s.tasks.length <= 20000, "公务列表无效");
  for (const task of s.tasks) {
    exact(
      task,
      "id templateId title description kind month dueMonth urgent status ledger answer result assignedPersonId attempts resolvedMonth",
    );
    ensure(
      [
        task.id,
        task.templateId,
        task.title,
        task.description,
        task.result,
      ].every((v) => string(v)) && task.id.length > 0,
      "公务文字无效",
    );
    ensure(
      [
        "ledger",
        "documents",
        "warehouse",
        "patrol",
        "works",
        "governance",
      ].includes(task.kind) &&
        [
          "pending",
          "completed",
          "reported",
          "delegated",
          "review",
          "overdue",
        ].includes(task.status),
      "公务类型或结果无效",
    );
    ensure(
      integer(task.month, 1, s.month) &&
        integer(task.dueMonth, task.month, 2400) &&
        typeof task.urgent === "boolean" &&
        integer(task.attempts, 0, 100000),
      "公务时限无效",
    );
    ensure(
      task.resolvedMonth === null ||
        integer(task.resolvedMonth, task.month, s.month),
      "公务办理月份无效",
    );
    ensure(
      (task.attempts === 0 && task.status !== "delegated") ||
        task.resolvedMonth !== null,
      "公务办理月份缺失",
    );
    ensure(
      task.answer === null || integer(task.answer, -1_000_000, 1_000_000),
      "公务答案无效",
    );
    ensure(
      task.assignedPersonId === null || peopleIds.has(task.assignedPersonId),
      "公务委托人物无效",
    );
    exact(task.ledger, "recorded received vouchers");
    ensure(
      integer(task.ledger.recorded, 0, 1_000_000) &&
        integer(task.ledger.received, 0, 1_000_000) &&
        Array.isArray(task.ledger.vouchers) &&
        task.ledger.vouchers.length === 3 &&
        task.ledger.vouchers.every((v) => integer(v, 0, 1_000_000)) &&
        task.ledger.vouchers.reduce((n, v) => n + v, 0) ===
          task.ledger.received,
      "公务凭证不守恒",
    );
    if (task.status === "completed")
      ensure(
        (petitionFor(task)
          ? task.answer === 0 || task.answer === 1
          : task.answer === task.ledger.recorded - task.ledger.received) &&
          task.attempts > 0,
        "已核验公务结果不符",
      );
  }
  ensure(unique(s.tasks.map((t) => t.id)), "公务实例重复");
  const taskIds = new Set(s.tasks.map((t) => t.id));
  ensure(
    Array.isArray(s.appointments) && s.appointments.length <= 6,
    "任命列表无效",
  );
  for (const offer of s.appointments) {
    exact(offer, "id positionId rankId month expiresMonth kind");
    const pos = POSITIONS.find((p) => p.id === offer.positionId);
    ensure(
      string(offer.id, 100) &&
        offer.id.length > 0 &&
        pos &&
        pos.rankId === offer.rankId &&
        integer(offer.month, 1, s.month) &&
        integer(offer.expiresMonth, offer.month, 2402) &&
        offer.expiresMonth === offer.month + 2 &&
        (offer.month - 1) % 3 === 0 &&
        ["promotion", "transfer", "reappointment", "demotion"].includes(
          offer.kind,
        ),
      "任命信息无效",
    );
  }
  ensure(
    unique(s.appointments.map((o) => o.id)) &&
      Array.isArray(s.declinedOfferIds) &&
      s.declinedOfferIds.length <= 10000 &&
      s.declinedOfferIds.every((v) => string(v, 100)) &&
      unique(s.declinedOfferIds),
    "拒任记录无效",
  );
  ensure(
    Array.isArray(s.history) && s.history.length <= 100000,
    "履历列表无效",
  );
  for (const h of s.history) {
    exact(h, "id month kind text");
    ensure(
      string(h.id, 100) &&
        integer(h.month, 1, s.month) &&
        string(h.text) &&
        [
          "task",
          "month",
          "appointment",
          "discipline",
          "interaction",
          "resign",
          "appeal",
        ].includes(h.kind),
      "履历无效",
    );
  }
  ensure(unique(s.history.map((h) => h.id)), "履历实例重复");
  ensure(
    Array.isArray(s.monthlyLedger) &&
      s.monthlyLedger.length === s.lastSettledMonth,
    "月结账目与月份不符",
  );
  s.monthlyLedger.forEach((entry, index) => {
    exact(
      entry,
      "month salary householdCost countyIncome countyExpense delegationCost overdueTaskIds countyEffects" +
        (Object.hasOwn(entry, "nationalExpense") ? " nationalExpense" : "") +
        (Object.hasOwn(entry, "publicPaid")
          ? " publicPaid publicReceived"
          : ""),
    );
    ensure(
      entry.month === index + 1 &&
        [
          entry.salary,
          entry.householdCost,
          entry.countyIncome,
          entry.countyExpense,
          entry.delegationCost,
        ].every((v) => integer(v)),
      "月结金额无效",
    );
    if (Object.hasOwn(entry, "publicPaid"))
      ensure(
        integer(entry.publicPaid) && integer(entry.publicReceived),
        "实付收支无效",
      );
    if (entry.nationalExpense !== undefined)
      ensure(integer(entry.nationalExpense), "国库月结无效");
    validateIndicators(entry.countyEffects);
    ensure(
      Array.isArray(entry.overdueTaskIds) &&
        entry.overdueTaskIds.every((id) => taskIds.has(id)) &&
        unique(entry.overdueTaskIds),
      "逾期记录无效",
    );
  });
  const ui = s.ui;
  const uiIds = new Set([
    ...taskIds,
    ...(s.expansion?.government.dockets.map((d) => d.id) ?? []),
    ...(s.expansion?.life.events.map((e) => e.id) ?? []),
    ...(s.expansion?.life.minigames.map((g) => g.id) ?? []),
  ]);
  exact(ui, "scene panel selectedPersonId draft");
  ensure(
    ["office", "town", "people", "home", "river"].includes(ui.scene) &&
      string(ui.panel, 80) &&
      (ui.selectedPersonId === "" || peopleIds.has(ui.selectedPersonId)),
    "界面状态无效",
  );
  exact(ui.draft, "taskId answer budget saveName");
  ensure(
    (ui.draft.taskId === "" || uiIds.has(ui.draft.taskId)) &&
      string(ui.draft.answer, 100) &&
      string(ui.draft.saveName, 40),
    "界面草稿无效",
  );
  validateBudget(ui.draft.budget);
  if (expanded) {
    const full = exact(s.expansion, "version government life military");
    ensure(full.version === 1, "生涯扩展版本无效");
    validateGovernment(full.government, s);
    validateLife(full.life, s);
    validateMilitary(full.military, s);
  }
}
export function serializeCareer(state: CareerState): string {
  validateCareer(state);
  const map = state.expansion?.military.pending?.world.map;
  const payload =
    map && map.size > 128
      ? JSON.stringify(state, (_, v) => (v === map ? packMap(map) : v))
      : JSON.stringify(state);
  const text = JSON.stringify({
    format: "shanhe-career-save",
    mode: "free",
    version: 1,
    checksum: checksum(payload),
    payload,
  });
  ensure(text.length <= 8_000_000, "存档过大");
  return text;
}
export function deserializeCareer(text: string): CareerState {
  if (text.length > 8_000_000) throw new Error("存档过大");
  try {
    const e = exact(JSON.parse(text), "format mode version checksum payload");
    ensure(e.mode === "free", "存档模式不匹配");
    ensure(
      e.format === "shanhe-career-save" &&
        e.version === 1 &&
        typeof e.payload === "string",
      "存档版本无效",
    );
    ensure(e.checksum === checksum(e.payload), "存档校验失败");
    const state: unknown = JSON.parse(e.payload);
    const world = (state as CareerState)?.expansion?.military?.pending?.world;
    if (world?.map) world.map = unpackMap(world.map);
    const career = state as CareerState;
    const p = career?.prologue;
    // 3.2 used a single lane and promoted on each of three wins.
    if (p?.path === "martial" && p.version === undefined) {
      exact(p, "path stage attempts feedback battle");
      ensure(
        integer(p.stage, 0, 3) &&
          [0, 2, 5, 9][p.stage] === career.player.militaryMerit,
        "旧哨战战功不符",
      );
      const stage = [0, 3, 6, 12][p.stage];
      career.prologue = {
        ...p,
        stage,
        camp: enlist(),
        version: 2,
        drills: [0, 0, 0, 0],
        choices: Array(stage / 3).fill(0),
        kills: career.player.militaryMerit,
        hard: false,
        traces: [],
        battle: null,
        feedback:
          "旧卷续篇 · 保留军衔与战功，已过章节按首项选择结算。" +
          (p.battle ? "旧战场已改建，回营重新出战。" : ""),
      };
    }
    if (p?.path === "civil" && p.calendar === undefined)
      p.calendar = oldCalendar(p.marks.length);
    if (p?.path === "martial" && p.version === 2 && p.camp === undefined) {
      p.camp = enlist();
      p.camp.day += p.stage;
      if (p.battle) {
        const b = p.battle;
        const fresh = patrol(
          b.stage,
          p.attempts,
          p.drills,
          p.choices,
          p.hard,
          p.camp,
        );
        b.party = fresh.party;
        b.speed = fresh.speed;
        b.assists = 0;
        b.order = "随行";
      }
    }
    if (career?.prologue && !career.voyage) resumeJourney(career);
    validateCareer(state);
    return state;
  } catch (error) {
    throw new Error(
      `无法读取自由模式存档：${error instanceof Error ? error.message : "数据损坏"}`,
    );
  }
}
const SLOT_IDS = [
  ...Array.from({ length: 10 }, (_, i) => `manual-${i + 1}`),
  ...Array.from({ length: 3 }, (_, i) => `auto-${i + 1}`),
];
function storageOrDefault(storage?: CareerStorage): CareerStorage {
  if (storage) return storage;
  if (typeof localStorage === "undefined")
    throw new Error("当前存储不可用，请导出卷宗");
  return gameStorage();
}
function slotKey(id: string) {
  ensure(SLOT_IDS.includes(id), "存档槽无效");
  return `${CAREER_STORAGE_PREFIX}${id}`;
}
interface SlotRecord {
  format: "shanhe-career-slot";
  id: string;
  name: string;
  savedAt: string;
  data: string;
}
function readRecord(
  text: string,
  id: string,
): { record: SlotRecord; state: CareerState } {
  ensure(text.length <= 8_100_000, "卷宗过大");
  const raw = exact(JSON.parse(text), "format id name savedAt data");
  ensure(
    raw.format === "shanhe-career-slot" &&
      raw.id === id &&
      string(raw.name, 40) &&
      typeof raw.savedAt === "string" &&
      /^\d{4}-\d\d-\d\dT/.test(raw.savedAt) &&
      Number.isFinite(Date.parse(raw.savedAt)) &&
      typeof raw.data === "string",
    "卷宗目录信息无效",
  );
  const state = deserializeCareer(raw.data);
  return { record: raw as unknown as SlotRecord, state };
}
function readSlot(storage: CareerStorage, id: string) {
  const key = slotKey(id),
    main = storage.getItem(key),
    backup = storage.getItem(`${key}.bak`);
  if (main !== null) {
    try {
      return { ...readRecord(main, id), recovered: false };
    } catch {
      /* 旧备份独立校验。 */
    }
  }
  if (backup !== null) {
    try {
      return { ...readRecord(backup, id), recovered: true };
    } catch {
      /* 双份损坏交给调用者显示。 */
    }
  }
  if (main === null && backup === null) return null;
  throw new Error("卷宗与备份损坏，无法恢复");
}
export function archiveChapter(s: CareerState) {
  const p = s.prologue,
    m = s.expansion?.military;
  if (p?.path === "civil")
    return {
      journeyDate: seasonDate(s),
      chapter: EXAMS[p.marks.length]?.[0] ?? "金榜题名",
      art:
        p.marks.length === EXAMS.length
          ? "golden-procession"
          : "imperial-court",
    };
  if (p?.path === "martial")
    return {
      journeyDate: seasonDate(s),
      chapter:
        ranks[rankOf(p.stage)] +
        " · " +
        campName(p.stage) +
        (p.battle ? " · 阵中" : ""),
      art: "watchfire",
    };
  if (m?.pending)
    return {
      chapter: "领军在外 · " + (m.office?.title ?? "出征"),
      art: "military-camp",
    };
  const role = fullOfficeName(s);
  return {
    chapter:
      (RANKS.find((v) => v.id === s.player.rankId)?.name ?? "") + " " + role,
    art: m?.office ? "military-camp" : undefined,
  };
}
export function listCareerSlots(storage?: CareerStorage): CareerSlot[] {
  const store = storageOrDefault(storage);
  return SLOT_IDS.map((id) => {
    const base: CareerSlot = {
      id,
      kind: id.startsWith("manual") ? "manual" : "auto",
      empty: true,
      name: "",
      savedAt: "",
      month: 0,
      playerName: "",
      scene: "office",
    };
    try {
      const found = readSlot(store, id);
      if (!found) return base;
      return {
        ...base,
        empty: false,
        name: found.record.name,
        savedAt: found.record.savedAt,
        month: found.state.month + (found.state.voyage?.elapsed ?? 0),
        playerName: found.state.player.name,
        scene: found.state.ui.scene,
        ...archiveChapter(found.state),
        ...(found.recovered ? { recovered: true } : {}),
      };
    } catch {
      return { ...base, empty: false, name: "损坏卷宗", corrupt: true };
    }
  });
}
export function saveCareerSlot(
  state: CareerState,
  id: string,
  name = "生涯卷宗",
  storage?: CareerStorage,
): CareerSlot[] {
  const key = slotKey(id),
    data = serializeCareer(state);
  ensure(string(name, 40), "卷宗名称过长");
  const record: SlotRecord = {
    format: "shanhe-career-slot",
    id,
    name: name.trim() || "生涯卷宗",
    savedAt: new Date().toISOString(),
    data,
  };
  const text = JSON.stringify(record),
    store = storageOrDefault(storage),
    temporary = `${key}.tmp`;
  try {
    // localStorage 单键写入为原子替换。临时校验、备份都先于提交主键。
    store.setItem(temporary, text);
    const verified = store.getItem(temporary);
    ensure(verified === text, "临时卷宗写入不完整");
    readRecord(verified, id);
    const previous = store.getItem(key);
    if (previous !== null) {
      let validPrevious = false;
      try {
        readRecord(previous, id);
        validPrevious = true;
      } catch {
        /* 不用坏主档覆盖健康备份。 */
      }
      if (validPrevious) store.setItem(`${key}.bak`, previous);
    }
    store.setItem(key, text);
  } catch (error) {
    try {
      store.removeItem(temporary);
    } catch {}
    throw new Error(
      `保存卷宗失败：${error instanceof Error ? error.message : "存储不可用"}`,
    );
  }
  // 清理失败不影响已提交的主键，也不会将旧tmp误作恢复依据。
  try {
    store.removeItem(temporary);
  } catch {}
  return listCareerSlots(store);
}
export function loadCareerSlot(
  id: string,
  storage?: CareerStorage,
): CareerState {
  const found = readSlot(storageOrDefault(storage), id);
  if (!found) throw new Error("此存档槽为空");
  return found.state;
}
export function deleteCareerSlot(
  id: string,
  storage?: CareerStorage,
): CareerSlot[] {
  const key = slotKey(id),
    store = storageOrDefault(storage);
  store.removeItem(`${key}.tmp`);
  store.removeItem(`${key}.bak`);
  store.removeItem(key);
  return listCareerSlots(store);
}
