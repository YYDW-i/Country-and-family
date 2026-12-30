import { submitPaper } from "../src/career/origins";
import { journey, plan, idle, admit } from "../src/career/journey";
import { survey } from "../src/career/riverTrial";
import { rain, labyrinth, nextTo } from "../src/career/trials";
import type { CareerState } from "../src/career/types";
export function solveMaze(s: CareerState, full = true) {
  const { width, cells } = labyrinth(s, []);
  const todo = [{ n: 0, path: [] as number[], bits: 0 }];
  const seen = new Set<number>();
  for (const { n, path, bits } of todo) {
    if (cells[n] === "E" && (!full || bits === 7)) return path;
    for (const x of [n + 1, n - 1, n - width, n + width]) {
      if (!cells[x] || cells[x] === "#" || !nextTo(n, x, width)) continue;
      const bit = "ABC".indexOf(cells[x]);
      const b = bits | (bit < 0 ? 0 : 1 << bit);
      if (!seen.has(x * 8 + b)) {
        seen.add(x * 8 + b);
        todo.push({ n: x, path: [...path, x], bits: b });
      }
    }
  }
  throw Error("迷阵无解");
}
export function answer(
  s: CareerState,
  quality = 0,
  study: number | null = null,
): CareerState {
  if (s.prologue?.path !== "civil") throw Error();
  if (study !== null)
    return submitPaper(s, study, study === 2 ? [0] : [0, 1, 2, 3]);
  const skill = plan(s).gap.findIndex((n) => n > 0);
  if (skill !== -1) return answer(answer(s, 0, skill), quality);
  if (plan(s).travel) s = journey(s, "travel");
  if (s.voyage?.to) s = idle(s, true);
  if (plan(s).remaining) s = journey(s, "wait");
  s = admit(s, plan(s).dest);
  const { i, kind } = plan(s);
  if (kind === "寻印迷阵") return submitPaper(s, null, solveMaze(s, !quality));
  if (kind === "九宫印谜")
    return submitPaper(
      s,
      null,
      quality
        ? [0]
        : [
            [0, 2, 4],
            [1, 3, 6, 8],
            [0, 2, 3, 4, 7],
          ][[2, 5, 9].indexOf(i)],
    );
  if (kind === "墨雨守卷") {
    const g = rain(s, []);
    return submitPaper(
      s,
      null,
      g.waves
        .flatMap((w) => Array(g.period).fill(w.gold * 20 + 10 + 88 * 101))
        .concat(Array(50).fill(8888)),
    );
  }
  if (i === 9) {
    const moves = [0];
    for (let j = 0; j < 70; j++) {
      const f = survey(s.seed, moves);
      if (!f.opened.has(j) && !f.dangers.has(j)) moves.push(j);
    }
    return submitPaper(s, null, moves);
  }
  if (i === 10)
    return submitPaper(
      s,
      null,
      quality ? [0, 0, 0, 0, 0, 0] : [421, 32, 113, 410, 141, 114],
    );
  return submitPaper(s, null, quality ? [3, 2, 1, 0] : [0, 1, 2, 3]);
}
