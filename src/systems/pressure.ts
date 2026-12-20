import type { Army, World } from "../core/types";
import { strength } from "../core/world";
import { distance } from "./map";
import { isConcealed } from "./ambush";
import { attackRange } from "./tactics";
// A line of opponents all on one side is not an encirclement.
export function surrounded(w: World, a: Army) {
  if (isConcealed(a)) return false;
  const angles: number[] = [];
  for (const other of w.armies) {
    if (
      other.factionId === a.factionId ||
      other.status === "routed" ||
      isConcealed(other) ||
      (distance(a.position, other.position) > 6 &&
        !(
          other.combat?.targetArmyId === a.id &&
          w.tick - other.combat.tick <= 1 &&
          distance(a.position, other.position) <= attackRange(w, other)
        )) ||
      !strength(other)
    )
      continue;
    angles.push(
      Math.atan2(
        other.position.y - a.position.y,
        other.position.x - a.position.x,
      ),
    );
  }
  if (angles.length < 2) return false;
  angles.sort((x, y) => x - y);
  return angles.every(
    (angle, i) =>
      (angles[i + 1] ?? angles[0] + Math.PI * 2) - angle <=
      (4 * Math.PI) / 3 + 1e-8,
  );
}
