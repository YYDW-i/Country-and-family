import { submitPaper } from "../src/career/origins";
import { journey, plan, idle, admit } from "../src/career/journey";
import { rain } from "../src/career/trials";
import type { CareerState } from "../src/career/types";
export const paths = [
  [
    [7, 14, 15, 16, 23, 30, 37, 38, 39, 40, 41],
    [
      7, 14, 15, 16, 23, 30, 29, 28, 35, 28, 29, 30, 23, 24, 25, 18, 11, 4, 5,
      6, 13, 20, 27, 34, 41,
    ],
  ],
  [
    [7, 14, 15, 16, 9, 2, 3, 4, 11, 18, 19, 20, 27, 34, 41],
    [
      7, 14, 15, 16, 23, 30, 29, 28, 29, 30, 23, 16, 9, 2, 3, 4, 11, 18, 19, 20,
      13, 6, 13, 20, 27, 34, 41,
    ],
  ],
  [
    [1, 2, 3, 10, 17, 18, 19, 26, 33, 40, 41],
    [
      7, 14, 15, 22, 29, 36, 35, 36, 37, 38, 31, 32, 33, 26, 19, 12, 5, 12, 19,
      26, 33, 40, 41,
    ],
  ],
];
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
  if (kind === "寻印迷阵")
    return submitPaper(s, null, paths[[1, 6, 8].indexOf(i)][quality ? 0 : 1]);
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
  if (kind === "墨雨守卷")
    return submitPaper(
      s,
      null,
      rain(s, []).waves.map((w) => w.gold),
    );
  return submitPaper(
    s,
    null,
    i === 10 ? [quality] : quality ? [3, 2, 1, 0] : [0, 1, 2, 3],
  );
}
