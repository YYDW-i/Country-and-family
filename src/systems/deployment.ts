import type { Point, World } from "../core/types";
import { strength } from "../core/world";
import { distance, passable } from "./map";
import { FRIENDLY_SEPARATION } from "./spacing";

export const MAX_PLAYER_ARMIES = 120;
// Inherited detachments must stay in the western deployment zone, even after many splits.
export function placeInheritedArmies(w: World) {
  const slots: Point[] = [],
    reserved: Point[] = [];
  for (let y = 12; y <= 116; y += 4.2)
    for (let x = 12; x <= 48; x += 4.2) {
      const p = { x, y };
      if (passable(w.map, p)) slots.push(p);
    }
  const valid = (p: Point) =>
    p.x >= 0 &&
    p.x <= 48 &&
    p.y >= 12 &&
    p.y <= 116 &&
    passable(w.map, p) &&
    reserved.every((q) => distance(p, q) >= FRIENDLY_SEPARATION - 1e-7);
  for (const a of w.armies.filter(
    (a) => a.factionId === "sheng" && strength(a),
  )) {
    const preferred = a.position;
    const p = valid(preferred)
      ? preferred
      : [...slots]
          .sort(
            (a, b) =>
              distance(a, preferred) - distance(b, preferred) ||
              a.y - b.y ||
              a.x - b.x,
          )
          .find(valid);
    if (!p) throw new Error("继承军团无法在我方部署区合法展开");
    a.position = { ...p };
    reserved.push(p);
  }
}
