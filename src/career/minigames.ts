import { eventInOffice } from "./authority";
import type { CareerState } from "./types";
import type { Cargo, MiniGame, MiniKind } from "./lifeTypes";
import { getLife, lifeLocation } from "./life";
const clone = (s: CareerState) => structuredClone(s);
function rng(seed: number) {
  let n = seed >>> 0;
  return () => {
    n = (Math.imul(n, 1664525) + 1013904223) >>> 0;
    return n / 4294967296;
  };
}
function build(
  eventInstanceId: string,
  kind: MiniKind,
  seed: number,
): MiniGame {
  const random = rng(seed),
    ledger = Array.from({ length: 9 }, (_, i) => {
      const n = 40 + Math.floor(random() * 160);
      return {
        id: `entry-${i}`,
        label: [
          "北村正粮",
          "南村耗粮",
          "东仓入库",
          "西仓转运",
          "官学用粮",
          "桥工领粮",
          "义仓回补",
          "军粮交接",
          "月底余粮",
        ][i],
        recorded: n + (i % 2 === 1 ? 2 + Math.floor(random() * 7) : 0),
        voucher: n,
      };
    });
  const pipes = Array.from({ length: 20 }, (_, i) => ({
    shape: ([4, 19].includes(i)
      ? "elbow"
      : i % 3 === 0 && i > 4 && ![9, 14].includes(i)
        ? "tee"
        : "straight") as "straight" | "elbow" | "tee",
    rotation: Math.floor(random() * 4),
  }));
  const cargo: Cargo[] = [
    {
      id: "grain",
      label: "粮袋",
      cells: [
        [0, 0],
        [0, 1],
        [0, 2],
        [1, 2],
      ],
      x: null,
      y: null,
      rotation: 0,
    },
    {
      id: "cloth",
      label: "布包",
      cells: [
        [0, 0],
        [1, 0],
        [0, 1],
        [1, 1],
      ],
      x: null,
      y: null,
      rotation: 0,
    },
    {
      id: "timber",
      label: "长材",
      cells: [
        [0, 0],
        [1, 0],
        [0, 1],
        [0, 2],
      ],
      x: null,
      y: null,
      rotation: 0,
    },
    {
      id: "tools",
      label: "器材",
      cells: [
        [1, 0],
        [1, 1],
        [1, 2],
        [0, 2],
      ],
      x: null,
      y: null,
      rotation: 0,
    },
    {
      id: "medicines",
      label: "药箱",
      cells: [
        [2, 0],
        [0, 1],
        [1, 1],
        [2, 1],
      ],
      x: null,
      y: null,
      rotation: 0,
    },
  ];
  const documents = Array.from({ length: 6 }, (_, i) => ({
    id: `doc-${i}`,
    title: [
      "春汛预警",
      "县学请款",
      "急粮调拨",
      "工匠核销",
      "上级急札",
      "寻常月报",
    ][i],
    date: [5, 12, 5, 9, 5, 12][i],
    urgency: [3, 1, 2, 1, 2, 0][i],
    authority: [1, 2, 2, 1, 0, 1][i],
  }));
  const order = documents.map((d) => d.id);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return {
    id: `mini-${eventInstanceId}`,
    eventInstanceId,
    kind,
    seed,
    status: "playing",
    moves: 0,
    ...(kind === "lantern" || kind === "pairs" ? { taps: [] } : {}),
    maxMoves: kind === "water" ? 48 : 100,
    score: 0,
    ledger,
    marked: [],
    pipes,
    cargo,
    documents,
    order,
    selectedCargo: cargo[0].id,
    resetCount: 0,
    delegatedPersonId: null,
  };
}
export function startMiniGame(
  state: CareerState,
  eventInstanceId: string,
  kind: MiniKind,
): CareerState {
  if (
    !["ledger", "water", "warehouse", "documents", "lantern", "pairs"].includes(
      kind,
    )
  )
    throw new Error("小游戏类别无效");
  const l = getLife(state),
    e = l.events.find((e) => e.id === eventInstanceId);
  if (l.ending) throw new Error("生涯已进入终章");
  if (e && !eventInOffice(state, e.templateId)) throw Error("此事不属现职权限");
  if (!e || e.status !== "open" || e.deadline < state.month)
    throw new Error("需要尚在期限内的事件实例");
  const existing = l.minigames.find(
    (g) => g.eventInstanceId === eventInstanceId,
  );
  const s = clone(state);
  if (!existing)
    getLife(s).minigames.push(
      build(eventInstanceId, kind, (e.seed ^ 0x9e3779b9) >>> 0),
    );
  s.ui.panel = "minigames";
  s.ui.draft.taskId = `mini-${eventInstanceId}`;
  return s;
}
function game(s: CareerState, id: string, kind?: MiniKind, active = true) {
  const l = getLife(s),
    g = l.minigames.find((g) => g.id === id);
  if (!g || (kind && g.kind !== kind))
    throw new Error("小游戏实例或操作类别无效");
  if (l.ending) throw new Error("生涯已进入终章");
  const e = l.events.find((e) => e.id === g.eventInstanceId);
  if (e && !eventInOffice(s, e.templateId)) throw Error("此事不属现职权限");
  if (active && (!e || e.status !== "open" || e.deadline < s.month))
    throw new Error("关联事件已经截止或结算");
  if (active && g.status !== "playing")
    throw new Error(
      g.status === "paused"
        ? "小游戏已暂停，请先继续"
        : "小游戏已结算，不能重复操作",
    );
  if (active && g.moves >= g.maxMoves)
    throw new Error("步数已用尽，请提交或重置");
  return g;
}
export function toggleLedger(state: CareerState, id: string, rowId: string) {
  const s = clone(state),
    g = game(s, id, "ledger");
  if (!g.ledger.some((r) => r.id === rowId)) throw new Error("账目条目不存在");
  g.marked = g.marked.includes(rowId)
    ? g.marked.filter((x) => x !== rowId)
    : [...g.marked, rowId];
  g.moves++;
  return s;
}
export const pipePorts = (p: MiniGame["pipes"][number]) =>
  ({ straight: [0, 2], elbow: [0, 1], tee: [0, 1, 3] })[p.shape].map(
    (n) => (n + p.rotation) % 4,
  );
export function rotatePipe(state: CareerState, id: string, index: number) {
  const s = clone(state),
    g = game(s, id, "water");
  if (!Number.isSafeInteger(index) || index < 0 || index >= 20)
    throw new Error("水路格子无效");
  g.pipes[index].rotation = (g.pipes[index].rotation + 1) % 4;
  g.moves++;
  return s;
}
export function waterFlow(g: MiniGame) {
  if (!pipePorts(g.pipes[0]).includes(3)) return [];
  const seen = new Set<number>([0]),
    queue = [0],
    delta = [-5, 1, 5, -1];
  while (queue.length) {
    const i = queue.shift()!;
    for (const d of pipePorts(g.pipes[i])) {
      const j = i + delta[d];
      if (
        j < 0 ||
        j >= 20 ||
        (d === 1 && i % 5 === 4) ||
        (d === 3 && i % 5 === 0)
      )
        continue;
      if (!seen.has(j) && pipePorts(g.pipes[j]).includes((d + 2) % 4)) {
        seen.add(j);
        queue.push(j);
      }
    }
  }
  return [...seen];
}
export function cargoCells(
  c: Cargo,
  rotation = c.rotation,
): [number, number][] {
  let cells = c.cells.map(([x, y]) => [x, y] as [number, number]);
  for (let i = 0; i < rotation; i++) cells = cells.map(([x, y]) => [-y, x]);
  const minX = Math.min(...cells.map((c) => c[0])),
    minY = Math.min(...cells.map((c) => c[1]));
  return cells.map(([x, y]) => [x - minX, y - minY]);
}
export function placeCargo(
  state: CareerState,
  id: string,
  cargoId: string,
  x: number,
  y: number,
  rotation = 0,
) {
  const s = clone(state),
    g = game(s, id, "warehouse"),
    c = g.cargo.find((c) => c.id === cargoId);
  if (
    !c ||
    !Number.isSafeInteger(x) ||
    !Number.isSafeInteger(y) ||
    !Number.isSafeInteger(rotation) ||
    rotation < 0 ||
    rotation > 3
  )
    throw new Error("仓位或形状参数无效");
  const cells = cargoCells(c, rotation).map(([dx, dy]) => [x + dx, y + dy]);
  if (cells.some(([cx, cy]) => cx < 0 || cx >= 5 || cy < 0 || cy >= 4))
    throw new Error("货物形状越界，须完整置于仓位边界内");
  const occupied = new Set(
    g.cargo
      .filter((o) => o.id !== c.id && o.x !== null && o.y !== null)
      .flatMap((o) =>
        cargoCells(o).map(([dx, dy]) => `${o.x! + dx},${o.y! + dy}`),
      ),
  );
  if (cells.some(([cx, cy]) => occupied.has(`${cx},${cy}`)))
    throw new Error("仓位发生重叠，请先移动已有货物");
  c.x = x;
  c.y = y;
  c.rotation = rotation;
  g.selectedCargo = c.id;
  g.moves++;
  return s;
}
export function removeCargo(state: CareerState, id: string, cargoId: string) {
  const s = clone(state),
    g = game(s, id, "warehouse"),
    c = g.cargo.find((c) => c.id === cargoId);
  if (!c) throw new Error("货物不存在");
  c.x = null;
  c.y = null;
  g.moves++;
  return s;
}
export function setDocumentOrder(
  state: CareerState,
  id: string,
  order: string[],
) {
  const s = clone(state),
    g = game(s, id, "documents");
  if (
    order.length !== g.documents.length ||
    new Set(order).size !== order.length ||
    order.some((id) => !g.documents.some((d) => d.id === id))
  )
    throw new Error("文书排序必须逐件且不能重复");
  g.order = [...order];
  g.moves++;
  return s;
}
export function pauseMiniGame(state: CareerState, id: string, paused: boolean) {
  const s = clone(state),
    g = game(s, id, undefined, false);
  if (["completed", "delegated"].includes(g.status)) return state;
  g.status = paused ? "paused" : "playing";
  return s;
}
export function resetMiniGame(state: CareerState, id: string) {
  const s = clone(state),
    g = game(s, id, undefined, false),
    e = getLife(s).events.find((e) => e.id === g.eventInstanceId);
  if (
    ["completed", "delegated"].includes(g.status) ||
    e?.status !== "open" ||
    e.deadline < s.month
  )
    throw new Error("已经结算或截止，不能重置刷取收益");
  const reset = build(g.eventInstanceId, g.kind, g.seed);
  reset.resetCount = g.resetCount + 1;
  getLife(s).minigames = getLife(s).minigames.map((x) =>
    x.id === id ? reset : x,
  );
  return s;
}
// Replay the move log against the event seed, including when loading a save.
export function puzzleBoard(g: MiniGame) {
  const random = rng(g.seed),
    lantern = g.kind === "lantern";
  const lights = Array<boolean>(9).fill(true),
    tiles = Array.from("梅兰竹菊松鹤梅兰竹菊松鹤");
  const matched = new Set<number>();
  let open: number[] = [];
  const flip = (index: number) => {
    for (let i = 0; i < 9; i++)
      if (
        Math.abs(Math.floor(i / 3) - Math.floor(index / 3)) +
          Math.abs((i % 3) - (index % 3)) <=
        1
      )
        lights[i] = !lights[i];
  };
  if (lantern) {
    // Scramble a solved board with four reversible moves.
    const cells = Array.from({ length: 9 }, (_, i) => i);
    for (let k = 0; k < 4; k++)
      flip(cells.splice(Math.floor(random() * cells.length), 1)[0]);
  } else {
    for (let k = tiles.length - 1; k > 0; k--) {
      const i = Math.floor(random() * (k + 1));
      [tiles[k], tiles[i]] = [tiles[i], tiles[k]];
    }
  }
  for (const i of g.taps ?? []) {
    if (!Number.isInteger(i) || i < 0 || i >= (lantern ? 9 : 12))
      throw Error("落子越界");
    if (lantern) {
      flip(i);
      continue;
    }
    if (open.length === 2) open = [];
    if (open.includes(i) || matched.has(i)) throw Error("此印已经翻开");
    open.push(i);
    if (open.length === 2 && tiles[open[0]] === tiles[i]) {
      open.forEach((x) => matched.add(x));
      open = [];
    }
  }
  const count = lantern ? lights.filter(Boolean).length : matched.size;
  const total = lantern ? 9 : 12;
  return {
    lights,
    tiles,
    open,
    matched,
    count,
    total,
    score:
      count === total ? 100 : lantern ? 0 : Math.round((count / total) * 100),
  };
}
export function tapPuzzle(state: CareerState, id: string, i: number) {
  const s = clone(state),
    g = game(s, id);
  if (!g.taps) throw Error("此棋盘不能翻动");
  g.taps.push(i);
  g.moves++;
  puzzleBoard(g);
  return s;
}
export function finishMiniGame(state: CareerState, id: string) {
  const old = game(state, id, undefined, false);
  if (["completed", "delegated"].includes(old.status)) return state;
  if (old.status === "paused") throw new Error("小游戏已暂停，请先继续");
  const e = getLife(state).events.find((e) => e.id === old.eventInstanceId);
  if (e?.status !== "open" || e.deadline < state.month)
    throw new Error("关联事件已经截止或结算");
  const s = clone(state),
    g = game(s, id, undefined, false);
  if (g.kind === "ledger") {
    const errors = g.ledger
      .filter((r) => r.recorded !== r.voucher)
      .map((r) => r.id);
    const correct = g.marked.filter((id) => errors.includes(id)).length;
    const wrong = g.marked.filter((id) => !errors.includes(id)).length;
    g.score = Math.max(
      0,
      Math.round(((correct - wrong) / errors.length) * 100),
    );
  }
  if (g.kind === "water") {
    const reached = waterFlow(g);
    g.score =
      reached.includes(19) && pipePorts(g.pipes[19]).includes(1)
        ? 100
        : Math.min(70, Math.round((reached.length / 20) * 70));
  }
  if (g.kind === "warehouse")
    g.score = Math.round(
      (g.cargo
        .filter((c) => c.x !== null)
        .reduce((n, c) => n + c.cells.length, 0) /
        20) *
        100,
    );
  if (g.kind === "documents") {
    const expected = [...g.documents]
      .sort(
        (a, b) =>
          a.date - b.date || b.urgency - a.urgency || a.authority - b.authority,
      )
      .map((d) => d.id);
    g.score = Math.round(
      (g.order.filter((id, i) => id === expected[i]).length / expected.length) *
        100,
    );
  }
  if (g.taps) g.score = puzzleBoard(g).score;
  g.status = "completed";
  return s;
}
export function delegateMiniGame(
  state: CareerState,
  id: string,
  personId: string,
) {
  const old = game(state, id, undefined, false);
  if (["completed", "delegated"].includes(old.status)) return state;
  const p = state.people.find((p) => p.id === personId);
  if (
    !p ||
    !p.met ||
    p.availableMonth > state.month ||
    p.location !== lifeLocation(state)
  )
    throw new Error("只能委托本地已相识且可用的同僚");
  const e = getLife(state).events.find((e) => e.id === old.eventInstanceId);
  if (e?.status !== "open" || e.deadline < state.month)
    throw new Error("关联事件已经截止或结算");
  if (state.treasury.household < 2) throw new Error("委托需家财2两");
  const s = clone(state),
    g = game(s, id, undefined, false);
  s.treasury.household -= 2;
  g.status = "delegated";
  g.delegatedPersonId = personId;
  g.score = Math.min(
    100,
    Math.round((p.abilities.administration + p.abilities.insight) / 2),
  );
  return s;
}
/** Validate immutable seeded materials and the score derived from the saved board. */
export function validateMiniGameSnapshot(g: MiniGame, s: CareerState): void {
  const fail = () => {
    throw new Error("小游戏种子材料、棋盘或完成分数无效");
  };
  const e = getLife(s).events.find((e) => e.id === g.eventInstanceId);
  if (!e || g.seed !== (e.seed ^ 0x9e3779b9) >>> 0) return fail();
  const initial = build(g.eventInstanceId, g.kind, g.seed);
  if (
    JSON.stringify(g.ledger) !== JSON.stringify(initial.ledger) ||
    JSON.stringify(g.documents) !== JSON.stringify(initial.documents) ||
    g.pipes.some((p, i) => p.shape !== initial.pipes[i].shape) ||
    g.cargo.some(
      (c, i) =>
        c.id !== initial.cargo[i].id ||
        JSON.stringify(c.cells) !== JSON.stringify(initial.cargo[i].cells),
    )
  )
    return fail();
  if (initial.taps) {
    if (!Array.isArray(g.taps) || g.moves !== g.taps.length) return fail();
    puzzleBoard(g);
  } else if (g.taps !== undefined) return fail();
  if (g.status === "completed") {
    let score = g.taps ? puzzleBoard(g).score : 0;
    if (g.kind === "ledger") {
      const errors = g.ledger
        .filter((r) => r.recorded !== r.voucher)
        .map((r) => r.id);
      score = Math.max(
        0,
        Math.round(
          ((g.marked.filter((id) => errors.includes(id)).length -
            g.marked.filter((id) => !errors.includes(id)).length) /
            errors.length) *
            100,
        ),
      );
    }
    if (g.kind === "water") {
      const reached = waterFlow(g);
      score =
        reached.includes(19) && pipePorts(g.pipes[19]).includes(1)
          ? 100
          : Math.min(70, Math.round((reached.length / 20) * 70));
    }
    if (g.kind === "warehouse")
      score = Math.round(
        (g.cargo
          .filter((c) => c.x !== null)
          .reduce((n, c) => n + c.cells.length, 0) /
          20) *
          100,
      );
    if (g.kind === "documents") {
      const expected = [...g.documents]
        .sort(
          (a, b) =>
            a.date - b.date ||
            b.urgency - a.urgency ||
            a.authority - b.authority,
        )
        .map((d) => d.id);
      score = Math.round(
        (g.order.filter((id, i) => id === expected[i]).length /
          expected.length) *
          100,
      );
    }
    if (g.score !== score || g.delegatedPersonId !== null) return fail();
  } else if (g.status === "delegated") {
    if (
      typeof g.delegatedPersonId !== "string" ||
      !s.people.some((p) => p.id === g.delegatedPersonId) ||
      g.score > 100 ||
      g.score !==
        Math.min(
          100,
          Math.round(
            ((s.people.find((p) => p.id === g.delegatedPersonId)?.abilities
              .administration ?? 0) +
              (s.people.find((p) => p.id === g.delegatedPersonId)?.abilities
                .insight ?? 0)) /
              2,
          ),
        )
    )
      return fail();
  } else if (g.score !== 0 || g.delegatedPersonId !== null) return fail();
}
