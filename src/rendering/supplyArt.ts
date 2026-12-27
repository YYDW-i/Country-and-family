import type { Graphics } from "pixi.js";
import type { Point } from "../core/types";
import type { Convoy } from "../systems/economy";
import {
  FORT_HALF_LENGTH,
  FORT_HP,
  FORT_BUILD_TICKS,
  type Fort,
} from "../systems/structures";
export interface SupplyView {
  convoys: Convoy[];
  forts: Fort[];
  bases: {
    position: Point;
    hp: number;
    cap: number;
    name: string;
    friendly: boolean;
    returnees?: number;
  }[];
  placement?: {
    center?: Point;
    confirm: (center: Point, angle: number) => void;
    cancel: () => void;
  };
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
function bar(
  g: Graphics,
  x: number,
  y: number,
  width: number,
  ratio: number,
  color: string,
  u: number,
) {
  g.rect(x - width / 2 - u, y - u, width + 2 * u, 5 * u).fill("#28261c");
  if (ratio > 0) g.rect(x - width / 2, y, width * ratio, 3 * u).fill(color);
}

export function drawFort(
  g: Graphics,
  center: Point,
  angle: number,
  zoom: number,
  fort?: Fort,
) {
  const u = 1 / Math.max(2, zoom);
  const x = Math.cos(angle),
    y = Math.sin(angle);
  const along = (d: number, h = 0) => ({
    x: center.x + x * d - y * h,
    y: center.y + y * d + x * h,
  });
  const length = FORT_HALF_LENGTH,
    ready = fort?.progress === FORT_BUILD_TICKS;
  const color = fort?.factionId === "shuo" ? "#a13c25" : "#16534e";
  const ends = [along(-length), along(length)];
  line(g, ends, "#302a20", 1.65, 0.84);
  line(g, ends, fort ? color : "#ffe99e", 1.31, 1);
  for (let d = -length; d <= length; d += 1) {
    if (
      fort &&
      !ready &&
      d % 2 !== 0 &&
      (d + length) / (2 * length) > fort.progress / FORT_BUILD_TICKS
    )
      continue;
    line(g, [along(d, -0.87), along(d, 0.87)], "#503623", 0.54, 1);
    line(
      g,
      [along(d, -0.74), along(d, 0.74)],
      ready ? "#e1c590" : "#b89260",
      0.3,
      1,
    );
    if (!fort || ready)
      g.poly([along(d - 0.25, -0.84), along(d, -1.31), along(d + 0.25, -0.84)])
        .fill("#dbbb82")
        .stroke({ width: 0.07, color: "#4d3221" });
  }
  for (const h of [-0.42, 0.42])
    line(
      g,
      [along(-length, h), along(length, h)],
      ready ? "#f5daa1" : "#f4d08a",
      0.16,
      ready ? 1 : 0.6,
    );
  if (!fort) {
    for (const p of ends)
      g.circle(p.x, p.y, 4 * u)
        .fill("#ffed9c")
        .stroke({ color: "#473422", width: u });
    g.moveTo(center.x, center.y)
      .lineTo(center.x, center.y - 47 * u)
      .stroke({ width: 2 * u, color: "#453220" });
    g.poly([
      center.x,
      center.y - 47 * u,
      center.x + 20 * u,
      center.y - 40 * u,
      center.x,
      center.y - 33 * u,
    ])
      .fill("#ffd46e")
      .stroke({ width: u, color: "#4e3c24" });
    return;
  }
  const top = center.y - Math.abs(y) * length - 1.1 - 6 * u;
  bar(
    g,
    center.x,
    top,
    Math.max(5, 40 * u),
    fort.hp / FORT_HP,
    color === "#16534e" ? "#5ce0be" : "#ff8058",
    u,
  );
  if (!ready)
    bar(
      g,
      center.x,
      top - 6 * u,
      Math.max(5, 40 * u),
      fort.progress / FORT_BUILD_TICKS,
      "#ffd968",
      u,
    );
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
  for (const b of s.bases)
    bar(
      g,
      b.position.x,
      b.position.y + 2.2,
      Math.max(6, 48 * u),
      b.hp / b.cap,
      b.friendly ? "#61e2bd" : "#ff7852",
      u,
    );
  for (const f of s.forts) drawFort(g, f.position, f.angle, zoom, f);
  for (const c of s.convoys) {
    const { x, y } = c.position;
    const k = Math.max(0.11, u) * 0.7,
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
