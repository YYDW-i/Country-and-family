import type { CareerState } from "./types";
import { plan } from "./journey";

export const nextTo = (x: number, y: number, width: number) =>
  Math.abs((x % width) - (y % width)) +
    Math.abs(Math.floor(x / width) - Math.floor(y / width)) ===
  1;
const maps = [
  ["S..#..A", ".#.#.#.", "...#.#.", "##...#.", "...###.", "B#....E"],
  ["S#...#A", ".#.#.#.", "...#...", "##.###.", "B..#...", "...#.#E"],
  ["S...#B.", ".##.#.#", "..#...#", "#.###..", "..#...#", "A...#.E"],
];
export function labyrinth(s: CareerState, moves: number[]) {
  const { i } = plan(s);
  const cells = maps[[1, 6, 8].indexOf(i)].join("");
  let pos = 0;
  const budget = 22 + Math.floor(s.player.abilities.insight / 4);
  for (const n of moves) {
    if (!nextTo(pos, n, 7) || cells[n] === "#" || !cells[n])
      throw Error("道路不通");
    pos = n;
  }
  const seals = moves.filter(
    (n, j) => "AB".includes(cells[n]) && moves.indexOf(n) === j,
  ).length;
  const exit = cells[pos] === "E";
  const quality =
    (exit ? 0.4 : 0) +
    seals * 0.3 -
    Math.min(0.3, Math.max(0, moves.length - budget) * 0.02);
  return { cells, pos, seals, budget, exit, quality: Math.max(0, quality) };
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
// A wave telegraphs one gold line. The brush automatically breaks the spell in its lane.
export function rain(s: CareerState, moves: number[]) {
  const { i, c } = plan(s);
  const shields = Math.floor(s.player.abilities.learning / 20);
  const total = i === 3 ? 12 : 16;
  let lane = 2,
    hits = 0,
    ink = 0;
  const waves = Array.from({ length: total }, (_, j) => {
    const gold = (c.home + i + 2 * j + Math.floor(j / 3)) % 5;
    const safe = (gold + (j % 2 ? 1 : 3)) % 5;
    return { gold, safe };
  });
  if (moves.length > total) throw Error("墨阵已散");
  moves.forEach((n, j) => {
    if (n < 0 || n > 4) throw Error("越出墨阵");
    lane = n;
    if (waves[j].gold === n) ink++;
    else if (waves[j].safe !== n) hits++;
  });
  return {
    waves,
    total,
    lane,
    hits,
    ink,
    shields,
    interval: Math.max(
      650,
      Math.min(1350, 650 + s.player.abilities.insight * 8),
    ),
    quality: Math.max(
      0,
      1 -
        Math.max(0, hits - shields) * 0.16 -
        Math.max(0, Math.ceil(total / 2) - ink) * 0.065,
    ),
  };
}
export function practical(s: CareerState, moves: number[]) {
  const { kind } = plan(s);
  if (
    !moves.length ||
    moves.length > 120 ||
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
    if (moves.length !== a.total) throw Error("墨雨未停");
    return {
      quality: a.quality,
      note: "收金字 " + a.ink + "，中墨 " + a.hits + "。",
    };
  }
  throw Error("此场须交文卷");
}
