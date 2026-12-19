import { expect, it } from "vitest";
import { Duel, viewFor, duelMission } from "../src/online/duel";
import { createTraining, type Victory } from "../src/systems/training";
import {
  headquarters,
  routePreview,
  CONVOY_INTERVAL,
} from "../src/systems/economy";
import { checkOutcome } from "../src/systems/campaign";
import { updateIntelligence, observe } from "../src/systems/intelligence";
import { template, placeSite } from "../src/systems/customMaps";
import { serialize } from "../src/persistence/save";
import { step } from "../src/core/engine";
function setup(victory: Victory = "capture") {
  const w = createTraining("linchuan", victory, 128);
  w.map.cells.fill("plain");
  const d = new Duel(w);
  d.prepare(1000);
  const a = w.armies[0],
    b = w.armies[6];
  const start = () => {
    d.start("sheng", 1200);
    d.start("shuo", 1500);
  };
  return { w, d, a, b, start };
}
it("一人点两次也不能开战，双方确认后速度固定为每秒20步", () => {
  const { w, d } = setup();
  d.start("sheng", 1050);
  d.start("sheng", 1100);
  expect(w.phase).toBe("deployment");
  expect(d.remaining(1100)).toBe(60);
  d.start("shuo", 1400);
  expect(w.phase).toBe("battle");
  d.pump(2400);
  expect(w.tick).toBe(20);
  d.start("shuo", 2600);
  d.pump(2900);
  expect(w.tick).toBe(30);
});
it("无人点开始，60秒自动开战，延迟到达的第一帧补上时间", () => {
  const { w, d } = setup();
  d.pump(60999);
  expect(w.tick).toBe(0);
  expect(w.phase).toBe("deployment");
  d.pump(61200);
  expect(w.phase).toBe("battle");
  expect(w.tick).toBe(4);
});
it("部署区左右互斥，准备锁定，客户端无权停时或操作对手", () => {
  const { d, a, b, w } = setup();
  const deploy = (id: string, x: number) => ({
    op: "order",
    kind: "move",
    ids: [id],
    point: { x, y: 76 },
  });
  expect(d.submit("sheng", deploy(a.id, 102)).ok).toBe(false);
  expect(d.submit("shuo", deploy(b.id, 25)).ok).toBe(false);
  expect(d.submit("shuo", deploy(a.id, 109)).ok).toBe(false);
  expect(d.submit("shuo", deploy(b.id, 110)).ok).toBe(true);
  expect(b.position.x).toBe(110);
  d.start("shuo", 1300);
  expect(d.submit("shuo", deploy(b.id, 117)).ok).toBe(false);
  expect(d.submit("sheng", deploy(a.id, 22)).ok).toBe(true);
  d.start("sheng", 1500);
  for (const action of [
    { op: "pause" },
    { op: "speed", speed: 4 },
    { op: "order", kind: "move", ids: [a.id], point: { x: 12, y: 60 } },
    { op: "skill", ids: [a.id] },
    { op: "supply", id: a.id },
    { op: "meet", ids: [a.id, b.id] },
    { op: "raise", site: "city", count: 100, type: "archers" },
    { op: "target", ids: [b.id], id: a.id, kind: "attack" },
    { op: "fort", point: { x: 2, y: 3 }, angle: Infinity },
  ])
    expect(d.submit("shuo", action).ok).toBe(false);
  expect(a.orders).toHaveLength(0);
  expect(w.economy!.accounts.shuo.money).toBe(1000);
  expect(() => serialize(w)).toThrow();
});
it("客方以东营为家，锁定敌营和撤退均使用正确世界坐标", () => {
  const { d, w, b, start } = setup();
  start();
  const west = headquarters(w, "sheng")!,
    east = headquarters(w, "shuo")!;
  expect(d.submit("shuo", { op: "site", id: "city", ids: [b.id] }).ok).toBe(
    true,
  );
  expect(b.orders[0].targetSiteId).toBe("west");
  const client = viewFor(w, "shuo");
  expect(client.armies[0].orders[0].targetSiteId).toBe("city");
  expect(headquarters(client, "sheng")!.position).toEqual(east.position);
  expect(routePreview(client, "sheng", b.id)[0]).toEqual(east.position);
  expect(client.map.facilities.find((f) => f.id === "city")?.position).toEqual(
    west.position,
  );
  expect(
    d.submit("shuo", {
      op: "order",
      kind: "retreat",
      ids: [b.id],
      point: { x: 2, y: 2 },
    }).ok,
  ).toBe(true);
  expect(b.orders[0].target).toEqual(east.position);
});
it("过滤敌军、敌营耐久、军费、工事、粮道、私报，失去视野后只保留旧报", () => {
  const { w, a, b, start } = setup();
  start();
  w.armies = [a, b];
  a.position = { x: 15, y: 14 };
  b.position = { x: 108, y: 88 };
  w.events.push({ tick: 1, text: "西军密令", factionId: "sheng" });
  w.economy!.routes[a.id] = [{ x: 33, y: 60 }];
  w.economy!.accounts.sheng.money = 92731;
  w.economy!.bases.sheng.hp = 13;
  w.economy!.forts.push({
    position: a.position,
    factionId: "sheng",
    angle: 0,
    progress: 42,
    hp: 311,
  });
  updateIntelligence(w);
  const east = viewFor(w, "shuo");
  expect(JSON.stringify(east)).not.toMatch(/玄甲军|西军密令|92731/);
  expect(east.economy!.forts).toHaveLength(0);
  expect(east.economy!.routes).toEqual({});
  expect(east.economy!.bases.shuo.hp).not.toBe(13);
  expect(east.intelligence.shuo).toEqual({});
  a.position = { x: 106, y: 87 };
  updateIntelligence(w);
  const seen = observe(viewFor(w, "shuo"), "sheng").contacts[0];
  expect(seen.current).toBe(true);
  expect(seen.factionId).toBe("shuo");
  a.position = { x: 15, y: 14 };
  updateIntelligence(w);
  const old = observe(viewFor(w, "shuo"), "sheng").contacts[0];
  expect(old.current).toBe(false);
  expect(old.position).toEqual(seen.position);
});
it("东军可招募、分离、合并，军费变动只归东军，AI不插手", () => {
  const { w, b, start, d } = setup();
  start();
  const result = d.submit("shuo", {
    op: "raise",
    site: "west",
    type: "archers",
    count: 500,
  });
  expect(result.ok).toBe(true);
  expect(w.armies.at(-1)?.factionId).toBe("shuo");
  expect(w.economy!.accounts.sheng.money).toBe(1000);
  expect(w.economy!.accounts.shuo.money).toBe(850);
  const options = {
    frontName: "右卫",
    rearName: "后卫",
    frontCounts: Object.fromEntries(b.cohorts.map((c) => [c.id, c.count / 2])),
    frontAttributes: {
      stamina: b.stamina,
      organization: b.organization,
      food: b.food,
      morale: b.morale,
      equipmentReserve: b.equipmentReserve,
    },
  };
  expect(d.submit("shuo", { op: "split", id: b.id, options }).ok).toBe(true);
  const rear = w.armies.at(-1)!;
  expect(rear.orders[0].target).toEqual(headquarters(w, "shuo")!.position);
  expect(
    d.submit("shuo", { op: "merge", ids: [b.id, rear.id], name: "重整北军" })
      .ok,
  ).toBe(true);
  w.tick = CONVOY_INTERVAL * 2 - 1;
  step(w);
  expect(w.aiLog).toHaveLength(0);
  expect(w.armies).toHaveLength(13);
  expect(w.armies.every((a) => !a.ai)).toBe(true);
});
it.each(["sheng", "shuo"] as const)(
  "攻占对方主营后 %s 赢，两方看到相反结算",
  (side) => {
    const { w, start } = setup();
    start();
    const enemy = side === "sheng" ? "shuo" : "sheng";
    headquarters(w, enemy)!.owner = side;
    checkOutcome(w);
    expect(viewFor(w, side).result?.winner).toBe("sheng");
    expect(viewFor(w, enemy).result?.winner).toBe("shuo");
  },
);
it("死守指向同一战场目标，全歼到时和局", () => {
  const { w, start } = setup("defend");
  start();
  const guest = viewFor(w, "shuo");
  expect(duelMission(guest, true).target).toBe("city");
  expect(duelMission(guest, true).description).toContain(
    headquarters(w, "sheng")!.name,
  );
  w.tick = w.training!.limit;
  checkOutcome(w);
  expect(w.result?.winner).toBe("sheng");
  const m = setup("annihilate");
  m.start();
  m.w.tick = m.w.training!.limit;
  checkOutcome(m.w);
  expect(m.w.result?.draw).toBe(true);
});
it("自绘图双方据点和中立关隘在两种视角位置一致", () => {
  const map = template();
  map.customName = "霜河";
  placeSite(map, "campB", { x: 86, y: 80 });
  placeSite(map, "gate", { x: 55, y: 48 });
  const w = createTraining("linchuan", "capture", 256, "normal", map);
  new Duel(w);
  const east = viewFor(w, "shuo");
  expect(east.map.cells).toEqual(w.map.cells);
  expect(east.map.facilities.find((f) => f.id === "site-1")).toMatchObject({
    owner: "sheng",
    origin: "sheng",
    name: "东军分营1",
  });
  expect(east.map.facilities.find((f) => f.id === "site-2")?.owner).toBeNull();
});
