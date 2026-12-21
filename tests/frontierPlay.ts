import {
  dist,
  objective,
  fight,
  ended,
  reach,
  type Skirmish,
} from "../src/career/skirmish";
import { missions, traceAt } from "../src/career/frontier";
import { prepare, concludePatrol } from "../src/career/origins";
import type { CareerState } from "../src/career/types";

// Only use the player's movement and combat inputs. Travels the same routes as click-to-move.
export function play(b: Skirmish, collect = false) {
  for (let frame = 0; frame < 4000 && !ended(b); frame++) {
    const e = b.enemies
      .filter((e) => e.hp)
      .sort((a, c) => dist(a, b) - dist(c, b))[0];
    const defending =
      missions[b.stage].goal === "escort" && dist(b, b.ward) > 140;
    const target =
      collect && !b.found
        ? traceAt(b.stage)
        : defending
          ? b.ward
          : e && dist(e, b) > reach(b) - 14
            ? e
            : e
              ? undefined
              : objective(b);
    fight(b, {
      target,
      dx: 0,
      dy: 0,
      guard:
        b.enemies.some((e) => e.wind > 0 && e.wind <= 4 && dist(e, b) < 160) ||
        b.shots.some((a) => !a.friendly && dist(a, b) < 70),
      strike: true,
      shoot: !!e && dist(e, b) > 130 && dist(e, b) < 370,
      dash: !!b.volley && b.volley.time <= 5 && dist(b, b.volley) < 123,
    });
  }
  if (!b.won)
    throw Error("未完成第" + (b.stage + 1) + "战 " + JSON.stringify(b));
}
export function march(
  s: CareerState,
  checkpoint: (s: CareerState) => CareerState = (s) => s,
  collect = false,
) {
  for (let stage = 0; stage < missions.length; stage++) {
    if (stage % 3 === 0) s = prepare(s, "choice", 0);
    if (stage)
      s = prepare(s, "drill", [0, 0, 0, 1, 1, 1, 2, 2, 2, 3, 3][stage - 1]);
    s = checkpoint(prepare(s, "start"));
    if (s.prologue?.path !== "martial" || !s.prologue.battle) throw Error();
    play(s.prologue.battle, collect);
    s = checkpoint(concludePatrol(checkpoint(s)));
  }
  return s;
}
