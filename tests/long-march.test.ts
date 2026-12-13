import { it, expect } from "vitest";
import { createWorld, strength } from "../src/core/world";
import { passable, findPath } from "../src/systems/map";
import { checkVictory } from "../src/systems/campaign";
import { nextCampaign } from "../src/systems/growth";
import { serialize, deserialize } from "../src/persistence/save";
import { applyArmySetup } from "../src/systems/setup";
const ids = [
  "ruijin",
  "xiangjiang",
  "zunyi",
  "chishui1",
  "chishui2",
  "chishui3",
  "chishui4",
  "jinsha",
  "dadu",
  "luding",
  "snow",
  "lazikou",
  "wuqi",
];
it("长征13章节是384格可行军地图，近代建制不用弓箭和古代骑兵", () => {
  for (const id of ids) {
    const w = createWorld(`lm-${id}`);
    expect(w.map.size).toBe(384);
    expect(w.longMarch?.stage).toBe(ids.indexOf(id));
    for (const a of w.armies) expect(passable(w.map, a.position)).toBe(true);
    const a = w.armies.find((a) => a.factionId === "sheng")!;
    expect(
      findPath(
        w.map,
        a.position,
        w.map.facilities.find((f) => f.id === "city")!.position,
      ).length,
    ).toBeGreaterThan(0);
    expect(
      w.armies.every((a) =>
        a.cohorts.every((c) =>
          [
            "rifleInfantry",
            "machineGunners",
            "engineers",
            "mountedRifles",
          ].includes(c.troopType),
        ),
      ),
    ).toBe(true);
    expect(deserialize(serialize(w)).scenarioId).toBe(w.scenarioId);
  }
});
it("出发保留五军团和两纵队；湘江后不再出现独立红八军团", () => {
  const w = createWorld("lm-ruijin");
  expect(w.armies.filter((a) => a.factionId === "sheng")).toHaveLength(7);
  expect(w.armies.some((a) => a.name === "红八军团")).toBe(true);
  expect(
    createWorld("lm-zunyi").armies.some((a) => a.name === "红八军团"),
  ).toBe(false);
});
it("护送目标不是占城替代，纵队未脱离不得胜利", () => {
  const w = createWorld("lm-ruijin");
  w.map.facilities.find((f) => f.id === "city")!.owner = "sheng";
  checkVictory(w);
  expect(w.result).toBeNull();
  for (const a of w.armies.filter((a) => a.factionId === "sheng"))
    a.position = { ...w.map.battlefield!.arrival };
  checkVictory(w);
  expect(w.result?.winner).toBe("sheng");
});
it("关键纵队覆灭即失败，不会等到占点胜利", () => {
  const w = createWorld("lm-xiangjiang"),
    a = w.armies.find((a) => a.id === "lm-column1")!;
  a.cohorts.forEach((c) => (c.count = 0));
  checkVictory(w);
  expect(w.result?.winner).toBe("shuo");
});
it("连续推进保留损失经验补给，不刷回编制人数", () => {
  const w = createWorld("lm-ruijin"),
    a = w.armies[0];
  a.cohorts[0].count -= 111;
  a.cohorts[0].experience = 77;
  a.food = 44;
  w.result = { winner: "sheng", reason: "演练", tick: 100 };
  w.phase = "report";
  const next = nextCampaign(w),
    b = next.armies.find((b) => b.id === a.id)!;
  expect(strength(b)).toBe(strength(a));
  expect(b.cohorts[0].experience).toBe(77);
  expect(b.food).toBeLessThanOrEqual(44);
  expect(next.scenarioId).toBe("lm-xiangjiang");
  expect(next.longMarch?.completed).toContain("lm-ruijin");
});
it("红八余部并五守恒，红五红九离队北上时不算战亡", () => {
  const w = createWorld("lm-xiangjiang");
  const before = w.armies
    .filter((a) => a.factionId === "sheng")
    .reduce((s, a) => s + strength(a), 0);
  w.result = { winner: "sheng", reason: "演练", tick: 100 };
  w.phase = "report";
  const n = nextCampaign(w);
  expect(n.armies.some((a) => a.name === "红八军团")).toBe(false);
  expect(
    n.armies
      .filter((a) => a.factionId === "sheng")
      .reduce((s, a) => s + strength(a), 0),
  ).toBe(before);
  const snow = createWorld("lm-snow");
  snow.result = { winner: "sheng", reason: "演练", tick: 100 };
  snow.phase = "report";
  const late = nextCampaign(snow);
  expect(late.longMarch!.detachedStrength).toBeGreaterThan(0);
  expect(
    late.armies
      .filter((a) => a.factionId === "sheng")
      .every((a) => !a.name.includes("红五") && !a.name.includes("红九")),
  ).toBe(true);
});
it("损坏长征阶段/进度会拒绝读取，最终吴起不串进架空三战役", () => {
  const w = createWorld("lm-wuqi");
  w.result = { winner: "sheng", reason: "演练", tick: 100 };
  w.phase = "report";
  expect(() => nextCampaign(w)).toThrow();
  w.longMarch!.stage = 99;
  expect(() => deserialize(serialize(w))).toThrow();
});
it("长征战报不可用免费军营复活部队或篡改历史建制", () => {
  const w = createWorld("lm-ruijin");
  w.phase = "report";
  const a = w.armies[0];
  expect(
    applyArmySetup(w, [
      {
        armyId: a.id,
        troopType: "heavyCavalry",
        count: 99999,
        veteranPercent: 100,
        training: 100,
      },
    ]).ok,
  ).toBe(false);
});
it("纵队即使混编在其他军团中，全损失也会护送失败", () => {
  const w = createWorld("lm-ruijin"),
    column = w.armies.find((a) => a.id === "lm-column1")!;
  column.cohorts.forEach((c) => (c.count = 0));
  column.cohorts.push({
    ...w.armies[0].cohorts[0],
    id: "extra-rifle",
    count: 1000,
  });
  checkVictory(w);
  expect(w.result?.winner).toBe("shuo");
});
it("安顺场和泸定桥分别仅有一处渡河设施，未伪造第二座桥", () => {
  for (const id of ["dadu", "luding"]) {
    const w = createWorld(`lm-${id}`);
    expect(w.map.facilities.filter((f) => f.type === "bridge")).toHaveLength(1);
  }
});
it("十三章连续进度每章可保存恢复，累计人数含离队守恒且结尾不越界", () => {
  let w = createWorld("lm-ruijin");
  const initial = w.longMarch!.initialStrength;
  for (let i = 0; i < 13; i++) {
    w = deserialize(serialize(w));
    expect(w.longMarch!.stage).toBe(i);
    expect(
      w.armies
        .filter((a) => a.factionId === "sheng")
        .reduce((n, a) => n + strength(a), 0) + w.longMarch!.detachedStrength,
    ).toBe(initial);
    w.result = { winner: "sheng", reason: "章节衔接规则演练", tick: 100 };
    w.phase = "report";
    if (i < 12) w = nextCampaign(w);
    else expect(() => nextCampaign(w)).toThrow();
  }
});
