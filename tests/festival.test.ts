import { it, expect } from "vitest";
import { createFullCareer } from "../src/career/fullCareer";
import {
  startMiniGame,
  finishMiniGame,
  tapPuzzle,
  puzzleBoard,
  resetMiniGame,
} from "../src/career/minigames";
import { serializeCareer, deserializeCareer } from "../src/career/persistence";
import { getLife, resolveLifeEvent } from "../src/career/life";
const create = () =>
  createFullCareer({
    name: "秦宁",
    gender: "female",
    background: "scholar",
    focus: "learning",
    seed: 73,
  });
it.each(["lantern", "pairs"] as const)(
  "游艺 %s 开局有解，可存读、重置、提交并只结算一次",
  (kind) => {
    let s = create();
    const e = getLife(s).events.find(
      (e) =>
        e.templateId ===
        (kind === "lantern" ? "street-lights" : "street-prints"),
    )!;
    s = startMiniGame(s, e.id, kind);
    const g = () => getLife(s).minigames[0],
      id = g().id,
      initial = puzzleBoard(g());
    expect(initial.score).toBeLessThan(100);
    s = tapPuzzle(s, id, 0);
    const after = puzzleBoard(g());
    s = deserializeCareer(serializeCareer(s));
    expect(puzzleBoard(g())).toEqual(after);
    expect(() => tapPuzzle(s, id, 12)).toThrow();
    s = resetMiniGame(s, id);
    expect(puzzleBoard(g())).toEqual(initial);
    if (kind === "pairs") {
      for (const tile of new Set(initial.tiles)) {
        s = tapPuzzle(s, id, initial.tiles.indexOf(tile));
        s = tapPuzzle(s, id, initial.tiles.lastIndexOf(tile));
      }
    } else {
      for (let mask = 1; mask < 512; mask++) {
        const taps = initial.lights
          .map((_, i) => i)
          .filter((i) => mask & (1 << i));
        if (puzzleBoard({ ...g(), taps }).score === 100) {
          for (const i of taps) s = tapPuzzle(s, id, i);
          break;
        }
      }
    }
    s = deserializeCareer(serializeCareer(finishMiniGame(s, id)));
    expect(g().score).toBe(100);
    expect(() => tapPuzzle(s, id, 1)).toThrow();
    s = resolveLifeEvent(s, e.id, "join");
    expect(resolveLifeEvent(s, e.id, "join")).toBe(s);
    expect(s.ap).toBe(2);
    g().taps!.push(77);
    expect(() => deserializeCareer(serializeCareer(s))).toThrow();
  },
);
