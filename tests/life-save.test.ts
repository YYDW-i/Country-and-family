import { petitionFor } from "../src/career/petitions";
import { playEncounter } from "../src/career/life";
import { describe, expect, it } from "vitest";
import { resolveTask } from "../src/career/engine";
import { createFullCareer, advanceFullMonth } from "../src/career/fullCareer";
import { deserializeCareer, serializeCareer } from "../src/career/persistence";
import {
  familyAction,
  getLife,
  interactLifePerson,
  resolveLifeEvent,
  chooseEnding,
} from "../src/career/life";
import {
  delegateMiniGame,
  finishMiniGame,
  pauseMiniGame,
  placeCargo,
  rotatePipe,
  setDocumentOrder,
  startMiniGame,
  toggleLedger,
} from "../src/career/minigames";
import type { CareerState } from "../src/career/types";
const start = () =>
  createFullCareer({
    name: "陆望",
    gender: "female",
    background: "scholar",
    focus: "social",
    seed: 42,
  });
function free(s: CareerState) {
  const t = s.tasks.find((t) =>
    ["pending", "review", "overdue"].includes(t.status),
  );
  return t
    ? petitionFor(t)
      ? resolveTask(s, t.id, "petition", 0)
      : resolveTask(s, t.id, "verify", t.ledger.recorded - t.ledger.received)
    : s;
}
const roundtrip = (s: CareerState) =>
  expect(deserializeCareer(serializeCareer(s))).toEqual(s);
describe("生活真实卷宗断点", () => {
  it.each(["ledger", "water", "warehouse", "documents"] as const)(
    "%s棋盘的进行/暂停/完成/事件结算均原样存读",
    (kind) => {
      let s = start();
      const id = getLife(s).events[0].id;
      s = startMiniGame(s, id, kind);
      const g = getLife(s).minigames[0];
      if (kind === "ledger") s = toggleLedger(s, g.id, g.ledger[1].id);
      if (kind === "water") s = rotatePipe(s, g.id, 0);
      if (kind === "warehouse") s = placeCargo(s, g.id, g.cargo[0].id, 0, 0);
      if (kind === "documents")
        s = setDocumentOrder(s, g.id, [...g.order].reverse());
      roundtrip(s);
      s = pauseMiniGame(s, g.id, true);
      roundtrip(s);
      s = pauseMiniGame(s, g.id, false);
      s = finishMiniGame(s, g.id);
      roundtrip(s);
      s = resolveLifeEvent(free(s), id, "report");
      roundtrip(s);
      expect(resolveLifeEvent(s, id, "report")).toBe(s);
    },
  );
  it("委托结果与完成分数不能在存档中伪造", () => {
    let s = start();
    s = startMiniGame(s, getLife(s).events[0].id, "ledger");
    s = delegateMiniGame(s, getLife(s).minigames[0].id, "person-0");
    roundtrip(s);
    const bad = structuredClone(s);
    getLife(bad).minigames[0].delegatedPersonId = "unknown";
    expect(() => serializeCareer(bad)).toThrow();
    let c = start();
    c = startMiniGame(c, getLife(c).events[0].id, "ledger");
    c = finishMiniGame(c, getLife(c).minigames[0].id);
    getLife(c).minigames[0].score = 100;
    expect(() => serializeCareer(c)).toThrow();
  });
  it("正常探访、成婚、养育、出生、教养可达且各月保持可读卷宗", () => {
    let s = playEncounter(start(), "person-6", 0);
    for (let i = 0; i < 6; i++) {
      s = free(s);
      s = interactLifePerson(s, "person-6", "visit");
      s = advanceFullMonth(free(s), s.month);
      roundtrip(s);
    }
    s = familyAction(free(s), "marry", "person-6");
    roundtrip(s);
    s = advanceFullMonth(s, s.month);
    s = familyAction(free(s), "plan-child");
    for (let i = 0; i < 9; i++) {
      s = advanceFullMonth(free(s), s.month);
      roundtrip(s);
    }
    const child = getLife(s).family.find((r) => r.relation === "child")!;
    expect(child).toBeTruthy();
    s = familyAction(free(s), "commerce", child.id);
    roundtrip(s);
    expect(getLife(s).family.find((r) => r.id === child.id)!.education).toBe(
      "commerce",
    );
  });
  it("退隐后完整终章可存读且新月拒绝继续", () => {
    const s = chooseEnding(start(), "retired");
    roundtrip(s);
    expect(() => advanceFullMonth(s, s.month)).toThrow(/终章/);
  });
});
