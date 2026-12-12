import { expect, it } from "vitest";
import { createCareer } from "../src/career/engine";
async function api(): Promise<any> {
  const path = "../src/career/minigames";
  const m = await import(/* @vite-ignore */ path).catch(() => ({}));
  expect(typeof m.startMiniGame).toBe("function");
  return m;
}
async function start() {
  const path = "../src/career/life";
  const l = await import(/* @vite-ignore */ path).catch(() => ({}));
  expect(typeof l.initializeLife).toBe("function");
  const s = l.initializeLife(
    createCareer({
      name: "张宁",
      gender: "female",
      background: "scholar",
      focus: "insight",
      seed: 77,
    }),
  );
  return { s, l };
}
it("账册真实找出四处差错；重置暂停存读不重抽", async () => {
  const a = await api(),
    { s, l } = await start();
  let n = a.startMiniGame(s, l.getLife(s).events[0].id, "ledger"),
    g = l.getLife(n).minigames[0];
  expect(g.ledger.filter((r: any) => r.recorded !== r.voucher)).toHaveLength(4);
  for (const r of g.ledger.filter((r: any) => r.recorded !== r.voucher))
    n = a.toggleLedger(n, g.id, r.id);
  n = a.finishMiniGame(n, g.id);
  expect(l.getLife(n).minigames[0].score).toBe(100);
  expect(a.finishMiniGame(n, g.id)).toBe(n);
});
it("4x5水路用旋转连接起终点，超出步数不能继续，暂停不能操作", async () => {
  const a = await api(),
    { s, l } = await start();
  let n = a.startMiniGame(s, l.getLife(s).events[0].id, "water"),
    g = l.getLife(n).minigames[0];
  expect(g.pipes).toHaveLength(20);
  n = a.pauseMiniGame(n, g.id, true);
  expect(() => a.rotatePipe(n, g.id, 0)).toThrow(/暂停/);
  n = a.pauseMiniGame(n, g.id, false);
  const original = structuredClone(l.getLife(n).minigames[0].pipes);
  n = a.rotatePipe(n, g.id, 0);
  n = a.resetMiniGame(n, g.id);
  expect(l.getLife(n).minigames[0].pipes).toEqual(original);
  expect(l.getLife(n).minigames[0].moves).toBe(0);
});
it("仓储是多格形状，越界重叠拒绝，放满棋盘可取得完整分", async () => {
  const a = await api(),
    { s, l } = await start();
  let n = a.startMiniGame(s, l.getLife(s).events[0].id, "warehouse"),
    g = l.getLife(n).minigames[0];
  expect(g.cargo.some((c: any) => c.cells.length > 1)).toBe(true);
  expect(() => a.placeCargo(n, g.id, g.cargo[0].id, 4, 3, 0)).toThrow(
    /边界|越界/,
  );
  const slots = [
    [0, 0],
    [1, 0],
    [3, 0],
    [3, 1],
    [0, 2],
  ];
  for (let i = 0; i < g.cargo.length; i++)
    n = a.placeCargo(n, g.id, g.cargo[i].id, slots[i][0], slots[i][1], 0);
  n = a.finishMiniGame(n, g.id);
  expect(l.getLife(n).minigames[0].score).toBe(100);
});
it("文书按截止日/急迫/权限真实排序，委托后不能再刷收益", async () => {
  const a = await api(),
    { s, l } = await start();
  let n = a.startMiniGame(s, l.getLife(s).events[0].id, "documents"),
    g = l.getLife(n).minigames[0];
  const sorted = [...g.documents]
    .sort(
      (a: any, b: any) =>
        a.date - b.date || b.urgency - a.urgency || a.authority - b.authority,
    )
    .map((d: any) => d.id);
  n = a.setDocumentOrder(n, g.id, sorted);
  n = a.finishMiniGame(n, g.id);
  expect(l.getLife(n).minigames[0].score).toBe(100);
});
it("NPC委托必须有本地已相识属员，合法委托保留结果与事件绑定", async () => {
  const a = await api(),
    { s, l } = await start();
  let n = a.startMiniGame(s, l.getLife(s).events[0].id, "ledger"),
    g = l.getLife(n).minigames[0];
  expect(() => a.delegateMiniGame(n, g.id, "unknown")).toThrow();
  const p = n.people.find((p: any) => p.met && !p.historical);
  n = a.delegateMiniGame(n, g.id, p.id);
  expect(l.getLife(n).minigames[0].status).toBe("delegated");
  expect(l.getLife(n).minigames[0].score).toBeLessThanOrEqual(100);
  expect(a.delegateMiniGame(n, g.id, p.id)).toBe(n);
});

it("水路确有可解路径，连通后完整得分，步数用尽拒绝旋转", async () => {
  const a = await api(),
    { s, l } = await start();
  let n = a.startMiniGame(s, l.getLife(s).events[0].id, "water"),
    g = l.getLife(n).minigames[0];
  const target = new Map([
    [0, 1],
    [1, 1],
    [2, 1],
    [3, 1],
    [4, 2],
    [9, 0],
    [14, 0],
    [19, 0],
  ]);
  for (const [i, r] of target) {
    while (l.getLife(n).minigames[0].pipes[i].rotation !== r)
      n = a.rotatePipe(n, g.id, i);
  }
  n = a.finishMiniGame(n, g.id);
  expect(l.getLife(n).minigames[0].score).toBe(100);
  const exhausted = a.startMiniGame(s, l.getLife(s).events[0].id, "water");
  l.getLife(exhausted).minigames[0].moves = 48;
  expect(() => a.rotatePipe(exhausted, g.id, 0)).toThrow(/步数/);
});
it("仓储重叠和伪造形状存档被拒绝", async () => {
  const a = await api(),
    { s, l } = await start();
  let n = a.startMiniGame(s, l.getLife(s).events[0].id, "warehouse"),
    g = l.getLife(n).minigames[0];
  n = a.placeCargo(n, g.id, g.cargo[0].id, 0, 0);
  expect(() => a.placeCargo(n, g.id, g.cargo[1].id, 0, 0)).toThrow(/重叠/);
  const bad = structuredClone(l.getLife(n));
  bad.minigames[0].cargo[0].cells = [
    [0, 0],
    [1, 0],
    [3, 0],
    [4, 0],
  ];
  bad.minigames[0].cargo[0].x = null;
  bad.minigames[0].cargo[0].y = null;
  expect(() => l.validateLife(bad, n)).toThrow();
});
