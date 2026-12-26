import { Text, type Graphics } from "pixi.js";
import type { Army, IntelContact, Point } from "../core/types";
import { MAX_WAYPOINTS } from "../systems/supplyRoutes";

export type AttackRouteView = {
  id: string;
  orderId: string;
  path?: Point[];
  via: Point[];
  replacing?: number;
};

export function routeLabels() {
  return Array.from({ length: MAX_WAYPOINTS }, (_, i) => {
    const label = new Text({
      text: String(i + 1),
      resolution: 2,
      style: {
        fontFamily: "Segoe UI, sans-serif",
        fontSize: 13,
        fontWeight: "700",
        fill: "#fff5cf",
      },
    });
    label.anchor.set(0.5);
    label.visible = false;
    return label;
  });
}

export function drawArmyOrders(
  g: Graphics,
  marks: Graphics,
  a: Army,
  contacts: IntelContact[],
  zoom: number,
  labels: Text[],
  draft?: AttackRouteView,
) {
  const u = 1 / zoom;
  let from = a.position;
  for (const o of a.orders) {
    const edit =
      draft?.id === a.id && draft.orderId === o.id ? draft : undefined;
    const via = edit ? edit.via : o.attackVia;
    const path = edit ? edit.path : o.path;
    const to = path?.at(-1) ?? from;
    if (path?.length) {
      const stroke = (color: string, width: number, alpha = 1) => {
        g.moveTo(from.x, from.y);
        for (const p of path) g.lineTo(p.x, p.y);
        g.stroke({ color, width, alpha });
      };
      if (via) {
        stroke("#5c3022", 4 * u, 0.9);
        stroke(edit ? "#ffdc80" : "#ffab70", 2 * u);
      } else stroke("#315b5c", 0.18, 0.8);
    }
    if (via) {
      const number = edit || (!draft && !labels[0]?.visible);
      via.forEach((p, i) => {
        const label = number && labels[i];
        const selected = i === edit?.replacing;
        if (selected)
          marks
            .circle(p.x, p.y, 14 * u)
            .stroke({ color: "#fff6ba", width: 2 * u });
        marks
          .circle(p.x, p.y, (label ? 10 : 5) * u)
          .fill(path ? (selected ? "#9b4629" : "#60321f") : "#a53024")
          .stroke({ color: "#ffe391", width: 1.5 * u });
        if (label) {
          label.visible = true;
          label.position.set(p.x, p.y);
          label.scale.set(u);
        }
      });
    }
    if (!o.targetArmyId)
      g.circle(o.target.x, o.target.y, 0.65).stroke({
        color: "#f8e1a3",
        width: 0.2,
      });
    else if (o === a.orders[0] || via) {
      const contact = contacts.find(
        (c) => c.id === o.targetArmyId && c.current,
      );
      if (contact) {
        const p = contact.position;
        const aim = via ? to : from;
        if (path)
          g.moveTo(aim.x, aim.y)
            .lineTo(p.x, p.y)
            .stroke({
              color: o.kind === "charge" && !via ? "#e6ad4d" : "#bb5947",
              width: via ? 2 * u : 0.25,
            });
        g.circle(p.x, p.y, 4.2).stroke({ color: "#c15343", width: 0.22 });
      }
    }
    from = to;
  }
}
