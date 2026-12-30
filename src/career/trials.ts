import { flood, survey } from "./riverTrial";
import type { CareerState } from "./types";
import { plan } from "./journey";

export const nextTo = (x: number, y: number, width: number) =>
  Math.abs((x % width) - (y % width)) +
    Math.abs(Math.floor(x / width) - Math.floor(y / width)) ===
  1;
const maps = [
  [
    "S...#.....A",
    ".##.#.###.#",
    "..#...#...#",
    "#.#####.#..",
    "..#..C..##.",
    ".##.###....",
    "B...#...##.",
    "..#...#...E",
  ],
  [
    "S#...#....A",
    ".#.#.#.##.#",
    "...#...#...",
    "##.#####.##",
    "B..#..C#...",
    "##.#.#.###.",
    "...#.#.....",
    ".#...#.###E",
  ],
  [
    "S...#B....#",
    ".##.#.###..",
    "..#...#C##.",
    "#.###.#....",
    "..#...####.",
    "A...#...#..",
    "#.#####.#.#",
    "..#.......E",
  ],
];
export function labyrinth(s: CareerState, moves: number[]) {
  const { i } = plan(s),
    map = maps[[1, 6, 8].indexOf(i)],
    width = map[0].length,
    cells = map.join("");
  let pos = 0;
  const budget = 39 + Math.floor(s.player.abilities.insight / 4);
  for (const n of moves) {
    if (
      !Number.isInteger(n) ||
      !nextTo(pos, n, width) ||
      cells[n] === "#" ||
      !cells[n]
    )
      throw Error("道路不通");
    pos = n;
  }
  const seals = new Set(moves.filter((n) => "ABC".includes(cells[n]))).size;
  const exit = cells[pos] === "E";
  const quality =
    (exit ? 0.25 : 0) +
    seals * 0.25 -
    Math.min(0.3, Math.max(0, moves.length - budget) * 0.02);
  return {
    cells,
    width,
    pos,
    seals,
    budget,
    exit,
    quality: Math.max(0, quality),
  };
}
export function stamp(i: number) {
  return Array.from(
    { length: 9 },
    (_, j) => +(i === j || nextTo(i, j, 3)) << j,
  ).reduce((a, b) => a | b);
}
export function sealGame(s: CareerState, moves: number[]) {
  const { i } = plan(s);
  const problem = [
    [0, 2, 4],
    [1, 3, 6, 8],
    [0, 2, 3, 4, 7],
  ][[2, 5, 9].indexOf(i)];
  let pattern = 0;
  for (const n of [...problem, ...moves]) {
    if (n < 0 || n >= 9) throw Error("印位不符");
    pattern ^= stamp(n);
  }
  const lit = Array.from({ length: 9 }, (_, j) => !(pattern & (1 << j)));
  const budget =
    problem.length + Math.floor(s.player.abilities.administration / 10);
  const hint = Array.from({ length: 9 }, (_, n) => n).find(
    (n) => [...problem, ...moves].filter((v) => v === n).length % 2,
  );
  return {
    lit,
    hint,
    budget,
    quality: Math.max(
      0,
      (pattern === 0 ? 1 : lit.filter(Boolean).length / 13) -
        Math.min(0.28, Math.max(0, moves.length - budget) * 0.035),
    ),
  };
}
// The brush emits paired shots. Movement and impacts replay at 30 fixed
// steps per second so neither frame rate nor pausing changes the result.
export type InkUnit = {
  x: number;
  y: number;
  dx: number;
  dy: number;
  kind: "word" | "drop" | "shot" | "spark";
  life: number;
};
export function inkStart(s: CareerState) {
  const { i, c } = plan(s);
  const total = i === 3 ? 12 : 16;
  return {
    frame: 0,
    x: 50,
    y: 88,
    hits: 0,
    ink: 0,
    total,
    shields: Math.floor(s.player.abilities.learning / 20),
    period: 32 + Math.floor(s.player.abilities.insight / 8),
    units: [] as InkUnit[],
    waves: Array.from({ length: total }, (_, j) => ({
      gold: (c.home + i + 2 * j + Math.floor(j / 3)) % 5,
    })),
  };
}
export type InkState = ReturnType<typeof inkStart>;
export const stopped = (g: InkState) => g.frame >= g.total * g.period + 50;
export function inkStep(g: InkState, move: number) {
  if (!Number.isInteger(move) || move < 0 || move > 10000 || stopped(g))
    throw Error("笔锋移出试卷");
  const dx = move % 101,
    dy = Math.floor(move / 101);
  const follow = (v: number) => Math.min(4, Math.max(-4, v));
  g.x += follow(Math.min(97, Math.max(3, dx)) - g.x);
  g.y += follow(Math.min(94, Math.max(46, dy)) - g.y);
  const n = Math.floor(g.frame / g.period),
    wave = g.waves[n];
  const add = (
    kind: InkUnit["kind"],
    x: number,
    y: number,
    dx: number,
    dy: number,
    life = 100,
  ) => g.units.push({ kind, x, y, dx, dy, life });
  if (wave && g.frame % g.period === 0) {
    add("word", wave.gold * 20 + 10, -2, 0, 1.48);
    for (let j = 0; j < 5; j++)
      if (j !== wave.gold && j !== (wave.gold + 2) % 5)
        add("drop", j * 20 + 10, 0, (n % 2 ? 1 : -1) * 0.06, 3.05);
  }
  if (g.frame % 5 === 0)
    for (const x of [-1.45, 1.45]) add("shot", g.x + x, g.y - 3, 0, -3.8);
  for (const u of g.units) {
    u.x += u.dx;
    u.y += u.dy;
    u.life--;
  }
  for (const u of g.units) {
    if (u.kind === "word") {
      const hit = g.units.find(
        (b) =>
          b.kind === "shot" &&
          b.life > 0 &&
          Math.abs(b.x - u.x) < 5 &&
          Math.abs(b.y - u.y) < 5,
      );
      if (hit) {
        g.ink++;
        u.life = hit.life = 0;
        for (let j = 0; j < 10; j++)
          add("spark", u.x, u.y, Math.cos(j * 0.63), Math.sin(j * 0.63), 12);
      }
    } else if (u.kind === "drop" && Math.hypot(u.x - g.x, u.y - g.y) < 5) {
      u.life = 0;
      g.hits++;
    }
  }
  g.units = g.units.filter((u) => u.y >= -5 && u.y <= 104 && u.life > 0);
  g.frame++;
}
export const inkQuality = (g: InkState) =>
  Math.max(
    0,
    Math.min(1, g.ink / Math.ceil(g.total * 0.65)) -
      Math.max(0, g.hits - g.shields) * 0.11,
  );
export function rain(s: CareerState, moves: number[]) {
  const g = inkStart(s);
  for (const move of moves) inkStep(g, move);
  return { ...g, quality: inkQuality(g) };
}
export function practical(s: CareerState, moves: number[]) {
  const { kind } = plan(s);
  if (
    !moves.length ||
    moves.length >
      (kind === "墨雨守卷" ? 1000 : kind === "河堤勘险" ? 500 : 120) ||
    moves.some((n) => !Number.isInteger(n))
  )
    throw Error("请完成试艺");
  if (kind === "寻印迷阵") {
    const a = labyrinth(s, moves);
    if (!a.exit) throw Error("尚未抵达出口");
    return {
      quality: a.quality,
      note: "寻得 " + a.seals + " 枚印，行 " + moves.length + " 步。",
    };
  }
  if (kind === "九宫印谜") {
    const a = sealGame(s, moves);
    return {
      quality: a.quality,
      note:
        "点亮 " +
        a.lit.filter(Boolean).length +
        " 格，用印 " +
        moves.length +
        " 次。",
    };
  }
  if (kind === "墨雨守卷") {
    const a = rain(s, moves);
    if (!stopped(a)) throw Error("墨雨未停");
    return {
      quality: a.quality,
      note: "收金字 " + a.ink + "，中墨 " + a.hits + "。",
    };
  }
  if (kind === "河堤勘险") {
    const f = survey(s.seed, moves);
    if (!f.done) throw Error("勘验未毕");
    return {
      quality: f.quality,
      note: "勘明安全地段 " + f.clear + " 处，破堤 " + f.leaks + " 处。",
    };
  }
  if (kind === "御前治河") {
    const f = flood(moves);
    if (!f.done) throw Error("请推演完六轮水势");
    return {
      quality: f.quality,
      note: "六汛已过，三地损失合计 " + f.lost + "。",
    };
  }
  throw Error("此场须交文卷");
}
