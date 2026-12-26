import { expect, it } from "vitest";
import { issueOrder } from "../src/core/commands";
import { createWorld, strength } from "../src/core/world";
import {
  marchOutcome,
  nextLongMarch,
  prepareMarch,
} from "../src/history/campaign";
import { longMarchStages, marchScenarioId } from "../src/history/catalog";
import { deserialize, serialize } from "../src/persistence/save";
import {
  configureOpening,
  regroup,
  returneeCount,
} from "../src/systems/economy";
import { updateRally } from "../src/systems/rally";
import { trainingMission } from "../src/systems/training";
import { fundsDraft } from "../src/ui/TrainingFunds";

function chapter(id: string) {
  const w = createWorld("lm-" + id);
  configureOpening(
    w,
    {
      sheng: { money: 2000, income: 20 },
      shuo: { money: 1200, income: 7 },
    },
    { capacity: 6, load: 1.5, price: 12 },
    "routed",
  );
  prepareMarch(w, 12);
  return w;
}

it("全十三章的部署区跟随本章集结地，不能越过山河部署到对岸或任务目标", () => {
  for (const stage of longMarchStages) {
    const w = chapter(stage.id),
      a = w.armies[0];
    expect(w.phase).toBe("deployment");
    expect(w.scenarioId).toBe(marchScenarioId(stage));
    expect(issueOrder(w, "sheng", [a.id], "move", a.position).ok).toBe(true);
    expect(
      issueOrder(w, "sheng", [a.id], "move", w.map.battlefield!.arrival).ok,
    ).toBe(false);
    expect(trainingMission(w).limit).toBe(12 * 1440);
    const n = deserialize(serialize(w));
    expect(n.longMarch?.limit).toBe(12 * 1440);
    n.phase = "battle";
    n.tick = 12 * 1440 - 1;
    expect(marchOutcome(n)).toBeNull();
    n.tick++;
    expect(marchOutcome(n)?.winner).toBe("shuo");
  }
}, 30000);

it("金沙江独立牵制部队不能跨区瞬移，集结地不可隔山或越桥部署", () => {
  const w = chapter("jinsha");
  const red9 = w.armies.find((a) => a.id === "lm-red9")!;
  expect(issueOrder(w, "sheng", [red9.id], "move", red9.position).ok).toBe(
    true,
  );
  expect(
    issueOrder(w, "sheng", [red9.id], "move", w.map.battlefield!.entry).ok,
  ).toBe(false);
  const { x, y } = w.map.battlefield!.entry;
  w.map.cells.fill("plain");
  for (let row = 0; row < w.map.size; row++)
    w.map.cells[row * w.map.size + Math.floor(x + 2)] =
      row === Math.floor(y) ? "bridge" : "river";
  expect(
    issueOrder(w, "sheng", [w.armies[0].id], "move", { x: x + 6, y }).ok,
  ).toBe(false);
});

it("护送章溃散的纵队可在大营按原建制归队，换章继承兵员、粮制、时限和军费规则", () => {
  const w = chapter("ruijin"),
    a = w.armies.find((b) => b.id === "lm-column1")!;
  w.phase = "battle";
  a.morale = 1;
  a.status = "routed";
  updateRally(w);
  expect(returneeCount(a)).toBe(400);
  expect(marchOutcome(w)).toBeNull();
  expect(regroup(w, "sheng", a.id, 400).ok).toBe(true);
  expect(strength(a)).toBe(400);
  expect(a.cohorts[0].origin).toBe("column1");
  const n = deserialize(serialize(nextLongMarch(w)));
  expect(n.phase).toBe("deployment");
  expect(n.longMarch?.limit).toBe(12 * 1440);
  expect(n.economy!.accounts.sheng).toEqual({ money: 1400, income: 20 });
  expect(n.economy!.recruitment).toBe("routed");
  expect(n.economy!.rations).toEqual(w.economy!.rations);
  expect(strength(n.armies.find((b) => b.id === a.id)!)).toBe(400);
  expect(fundsDraft(w).sheng).toEqual({ money: "2000", income: "20" });
});

it("长征时限须为1–365整日，旧卷宗保持30天与原行军状态", () => {
  const w = createWorld("lm-ruijin");
  expect(trainingMission(w).limit).toBe(43200);
  expect(nextLongMarch(w).phase).toBe("battle");
  for (const days of [0, 1.5, 366])
    expect(() => prepareMarch(w, days)).toThrow();
  w.longMarch!.limit = 20;
  expect(() => deserialize(serialize(w))).toThrow();
});
