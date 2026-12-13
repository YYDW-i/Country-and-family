import { it, expect } from "vitest";
import { createWorld, strength } from "../src/core/world";
import { step } from "../src/core/engine";
import { issueOrder } from "../src/core/commands";
import { findPath, distance } from "../src/systems/map";
import { serialize, deserialize } from "../src/persistence/save";
// Start the tactical vanguard on a traversable point along its real approach.
// Keep the full opposing order of battle, original terrain and live AI intact.
it.each(["zunyi", "chishui2", "jinsha", "luding", "lazikou", "wuqi"])(
  "%s 真实地图沿路接近会发现敌军并交火，存读不丢敌军",
  (id) => {
    let w = createWorld(`lm-${id}`);
    w = deserialize(serialize(w));
    const player = w.armies[0],
      foe =
        w.armies.find(
          (a) => a.factionId === "shuo" && a.ai?.role === "guard",
        ) ?? w.armies.find((a) => a.factionId === "shuo")!;
    const path = findPath(w.map, player.position, foe.position);
    expect(path.length).toBeGreaterThan(0);
    const approach = path
      .slice()
      .reverse()
      .find((p) => distance(p, foe.position) >= 32)!;
    player.position = { ...approach };
    expect(issueOrder(w, "sheng", [player.id], "move", foe.position).ok).toBe(
      true,
    );
    const before = w.armies
      .filter((a) => a.factionId === "shuo")
      .reduce((n, a) => n + strength(a), 0);
    let seen = false;
    for (let i = 0; i < 1000 && !w.result; i++) {
      step(w);
      seen ||= Object.values(w.intelligence.sheng).some(
        (c) => c.kind !== "facility" && c.factionId === "shuo" && c.current,
      );
      if (
        w.armies
          .filter((a) => a.factionId === "shuo")
          .reduce((n, a) => n + strength(a), 0) < before
      )
        break;
    }
    expect(seen).toBe(true);
    expect(
      w.armies
        .filter((a) => a.factionId === "shuo")
        .reduce((n, a) => n + strength(a), 0),
    ).toBeLessThan(before);
    expect(() => deserialize(serialize(w))).not.toThrow();
  },
  30000,
);
