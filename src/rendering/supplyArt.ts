import type { Graphics } from "pixi.js";
import type { Point } from "../core/types";
import { FORT_RADIUS, type Convoy, type Fort } from "../systems/economy";
export interface SupplyView {
  convoys: Convoy[];
  forts: Fort[];
  route: Point[];
  via: Point[];
  base?: Point;
  editing: boolean;
}
function line(
  g: Graphics,
  path: Point[],
  color: string,
  width: number,
  alpha: number,
) {
  if (path.length < 2) return;
  g.moveTo(path[0].x, path[0].y);
  for (let i = 1; i < path.length; i++) g.lineTo(path[i].x, path[i].y);
  g.stroke({ color, width, alpha });
}
export function drawSupply(
  g: Graphics,
  s: SupplyView,
  zoom: number,
  showRoutes: boolean,
) {
  const u = 1 / Math.max(2, zoom);
  if (showRoutes || s.editing) {
    for (const c of s.convoys)
      if (c.factionId === "sheng")
        line(g, [c.position, ...c.path], "#234d45", 2 * u, 0.64);
    line(g, s.route, "#413719", 4 * u, 0.8);
    line(g, s.route, "#ffe388", 2 * u, 1);
    for (const p of s.via)
      g.circle(p.x, p.y, 5 * u)
        .fill("#ffdf83")
        .stroke({ color: "#5b4829", width: 2 * u });
    if (s.base)
      g.circle(s.base.x, s.base.y, 4.3).stroke({
        color: "#ffde82",
        width: 3 * u,
      });
  }
  for (const f of s.forts) {
    const { x, y } = f.position;
    const fill = f.factionId === "sheng" ? "#285e54" : "#8f4034";
    g.circle(x, y, FORT_RADIUS)
      .fill({ color: fill, alpha: 0.15 })
      .stroke({ color: fill, width: 1.5 * u });
    for (let i = 0; i < 8; i++) {
      const a = (Math.PI * i) / 4;
      const cx = x + 3.5 * Math.cos(a),
        cy = y + 3.5 * Math.sin(a);
      g.rect(cx - 0.52, cy - 0.52, 1.04, 1.04)
        .fill("#bba577")
        .stroke({ color: fill, width: 1.25 * u });
    }
  }
  for (const c of s.convoys) {
    const { x, y } = c.position;
    const k = Math.max(0.11, u),
      flag = c.factionId === "sheng" ? "#174a40" : "#942e21";
    g.ellipse(x, y + 6 * k, 13 * k, 4 * k).fill({
      color: "#231e16",
      alpha: 0.32,
    });
    g.roundRect(x - 12 * k, y - 8 * k, 24 * k, 14 * k, 3 * k)
      .fill(flag)
      .stroke({ color: "#ffedad", width: 1.4 * k });
    for (const i of [-1, 1]) {
      g.circle(x + i * 7 * k, y + 6 * k, 4 * k)
        .fill("#402e21")
        .stroke({ color: "#efcc88", width: k });
      g.circle(x + i * 7 * k, y + 6 * k, 1.4 * k).fill("#f5ce77");
      g.ellipse(x + i * 5 * k, y - k, 4 * k, 5 * k).fill("#dcb56a");
    }
    g.ellipse(x, y - 3 * k, 4 * k, 6 * k)
      .fill("#ffe1a4")
      .stroke({ color: "#ac7842", width: k });
    g.moveTo(x + 10 * k, y - 6 * k)
      .lineTo(x + 10 * k, y - 18 * k)
      .stroke({ color: "#482e1b", width: 1.4 * k });
    g.poly([
      x + 10 * k,
      y - 18 * k,
      x + 19 * k,
      y - 15 * k,
      x + 10 * k,
      y - 12 * k,
    ])
      .fill(flag)
      .stroke({ color: "#f7df97", width: k });
  }
}
