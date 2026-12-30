// A sounding rod tells you the number of leaking sections in the eight adjacent plots.
export function survey(seed: number, moves: number[]) {
  const w = 10,
    h = 7,
    size = w * h;
  const cells = Array.from({ length: size }, (_, i) => i);
  const around = (i: number) =>
    cells.filter(
      (j) =>
        i !== j &&
        Math.abs((i % w) - (j % w)) <= 1 &&
        Math.abs(Math.floor(i / w) - Math.floor(j / w)) <= 1,
    );
  const opened = new Set<number>(),
    flags = new Set<number>(),
    dangers = new Set<number>();
  let rng = seed >>> 0;
  const count = (i: number) => around(i).filter((x) => dangers.has(x)).length;
  function sound(i: number) {
    if (opened.has(i) || flags.has(i)) return;
    opened.add(i);
    if (!dangers.has(i) && !count(i)) around(i).forEach(sound);
  }
  for (const move of moves) {
    const i = move % size;
    if (
      !Number.isInteger(move) ||
      move < 0 ||
      move >= size * 2 ||
      opened.has(i)
    )
      throw Error("地段已勘或超出河堤");
    if (move >= size) {
      if (flags.has(i)) flags.delete(i);
      else flags.add(i);
      continue;
    }
    if (flags.has(i)) throw Error("请先撤旗");
    if (!dangers.size) {
      const options = cells.filter((n) => n !== i && !around(i).includes(n));
      while (dangers.size < 10) {
        rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0;
        dangers.add(options.splice(rng % options.length, 1)[0]);
      }
    }
    sound(i);
  }
  const leaks = [...opened].filter((n) => dangers.has(n)).length,
    clear = opened.size - leaks;
  return {
    w,
    size,
    cells,
    count,
    dangers,
    flags,
    opened,
    leaks,
    clear,
    done: clear === 60 || leaks >= 3,
    quality: Math.max(0, clear / 60 - leaks * 0.12),
  };
}
export const reaches = ["上游村落", "中游粮仓", "下游城郭"];
export const tides = [
  [4, 2, 1],
  [2, 4, 2],
  [2, 3, 4],
  [5, 2, 1],
  [3, 5, 2],
  [2, 3, 5],
];
// Each round the player sets three levee heights. Labour carries over, timber
// left in place holds back one measure per two built in the previous round.
export function flood(moves: number[]) {
  let hands = 9,
    safety = [10, 10, 10],
    old = [0, 0, 0],
    lost = 0;
  if (moves.length > tides.length) throw Error("汛期已过");
  for (const [turn, code] of moves.entries()) {
    if (!Number.isInteger(code) || code < 0 || code > 555)
      throw Error("工役数无效");
    const levy = [
        Math.floor(code / 100),
        Math.floor(code / 10) % 10,
        code % 10,
      ],
      spent = levy.reduce((a, x) => a + x, 0);
    if (spent > hands || levy.some((x) => x > 5)) throw Error("工役不足");
    let spill = 0;
    const next = levy.map((v, i) => {
      const height = v + old[i];
      const gap = Math.max(0, tides[turn][i] + spill - height);
      spill = Math.floor(gap / 2);
      safety[i] = Math.max(0, safety[i] - gap);
      lost += gap;
      return Math.floor(height / 2);
    });
    old = next;
    hands = Math.min(12, hands - spent + 6);
  }
  return {
    hands,
    safety,
    old,
    lost,
    done: moves.length === tides.length,
    quality: Math.max(0, 1 - lost / 25),
  };
}
