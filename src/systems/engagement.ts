import type { World } from "../core/types";
import { strength } from "../core/world";
import { issueOrder } from "../core/commands";
import balance from "../../data/balance.json";
import { distance } from "./map";
export function autoEngage(w: World) {
  for (const a of [...w.armies].sort((a, b) => a.id.localeCompare(b.id))) {
    if (!strength(a) || a.status === "routed" || a.orders[0]?.kind === "ambush")
      continue;
    let order = a.orders[0];
    if (
      order?.targetArmyId &&
      w.intelligence[a.factionId][order.targetArmyId]?.destroyed
    ) {
      a.orders.shift();
      a.status = "idle";
      order = a.orders[0];
    }
    if (order && ["defend", "rest", "retreat", "charge"].includes(order.kind))
      continue;
    const candidates = Object.values(w.intelligence[a.factionId])
      .filter(
        (c) =>
          c.current &&
          !c.destroyed &&
          c.kind !== "facility" &&
          c.factionId !== a.factionId &&
          distance(a.position, c.position) <= balance.vision.radius,
      )
      .sort(
        (x, y) =>
          distance(x.position, a.position) - distance(y.position, a.position) ||
          x.id.localeCompare(y.id),
      );
    if (order?.targetArmyId) {
      const contact = w.intelligence[a.factionId][order.targetArmyId];
      if (order.source !== "auto" || contact?.current || !candidates.length)
        continue;
      a.orders.shift();
      a.status = "idle";
      order = a.orders[0];
      if (order?.targetArmyId) continue;
      if (order && ["defend", "rest", "retreat", "charge"].includes(order.kind))
        continue;
    }
    const target = candidates[0];
    if (!target) continue;
    const previous = a.orders;
    const result = issueOrder(
      w,
      a.factionId,
      [a.id],
      "attack",
      target.position,
      false,
      target.id,
    );
    if (result.ok) {
      a.orders[0].source = "auto";
      if (order && order.kind === "move")
        a.orders.push(
          ...previous.map((o) => ({ ...o, state: "queued" as const })),
        );
    }
  }
}
