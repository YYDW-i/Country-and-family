import { it, expect } from "vitest";
import { createWorld } from "../src/core/world";
import { updateAI } from "../src/systems/ai";
import { checkVictory } from "../src/systems/campaign";
import { updateIntelligence } from "../src/systems/intelligence";
it("AI下达合法任务并记录有限日志，不读取隐藏位置", () => {
  const a = createWorld(),
    b = createWorld();
  b.armies[0].position = { x: 1, y: 90 };
  updateIntelligence(a);
  updateIntelligence(b);
  updateAI(a);
  updateAI(b);
  expect(a.aiLog.length).toBeGreaterThan(0);
  expect(
    a.armies.filter((x) => x.factionId === "shuo").map((x) => x.orders),
  ).toEqual(
    b.armies.filter((x) => x.factionId === "shuo").map((x) => x.orders),
  );
});
it("目标占领即可获胜，无需全歼敌军", () => {
  const w = createWorld(),
    city = w.map.facilities.find((f) => f.id === "city")!;
  w.armies[0].position = { ...city.position };
  w.armies
    .filter((a) => a.factionId === "shuo")
    .forEach((a) => (a.position = { x: 115, y: 110 }));
  for (let i = 0; i < 180; i++) {
    w.tick++;
    checkVictory(w);
  }
  expect(w.result?.winner).toBe("sheng");
  expect(w.phase).toBe("report");
});
it("超时防守战可完整结算且不会重复变更结果", () => {
  const w = createWorld("cangling");
  w.tick = 14400;
  checkVictory(w);
  expect(w.result?.winner).toBe("sheng");
  const result = structuredClone(w.result);
  w.tick++;
  checkVictory(w);
  expect(w.result).toEqual(result);
});
