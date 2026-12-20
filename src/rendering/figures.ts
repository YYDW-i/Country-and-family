import type { TroopType, Point } from "../core/types";
import type { Graphics } from "pixi.js";
export const mounted = (type: TroopType) =>
  type === "lightCavalry" ||
  type === "heavyCavalry" ||
  type === "mountedRifles";

// A small bank of transparent cel textures is shared by every formation.
export function figure(type: TroopType, enemy: boolean, frame: number) {
  const canvas = document.createElement("canvas");
  const horse = mounted(type);
  canvas.width = horse ? 112 : 68;
  canvas.height = 88;
  const c = canvas.getContext("2d")!;
  c.lineJoin = "round";
  c.lineCap = "round";
  const ink = "#201f21",
    steel = "#667782",
    glint = "#eee1bb",
    brass = "#d7a85f",
    skin = "#d8a378",
    silk = enemy ? "#ac3025" : "#136766",
    trim = enemy ? "#ed7040" : "#35b6ac",
    dark = enemy ? "#571c21" : "#0d363b";
  function shape(d: string, color: string, outline = ink, weight = 1.6) {
    const p = new Path2D(d);
    if (color) {
      c.fillStyle = color;
      c.fill(p);
    }
    if (outline) {
      c.lineWidth = weight;
      c.strokeStyle = outline;
      c.stroke(p);
    }
  }
  function line(d: string, color = ink, width = 2) {
    shape(d, "", color, width);
  }
  function oval(x: number, y: number, rx: number, ry: number, color: string) {
    c.fillStyle = color;
    c.beginPath();
    c.ellipse(x, y, rx, ry, 0, 0, 2 * Math.PI);
    c.fill();
  }
  function head(x: number, y: number, cap = false) {
    c.save();
    c.translate(x, y);
    shape("M-7 0L7 -1L8 4L10 6L7 7L6 11L-2 11L-6 7Z", skin);
    line("M4 4h2", ink, 1.8);
    if (cap) {
      shape("M-9 2L-8 -5Q0 -9 8 -5L8 -1L12 1L12 2Z", steel);
      oval(2, -3, 1.9, 1.9, "#b83726");
    } else {
      shape("M-7 0L-9 10L0 12L-1 0Z", steel);
      shape("M-9 1Q-8 -7 0 -8Q8 -8 9 0L11 2L-10 2Z", steel);
      line("M-7 -2L0 -5L6 -3", glint, 1.7);
      line("M-9 1H9", brass, 2);
      shape("M1 -7Q-2 -19 -14 -10Q-8 -12 -6 -7L0 -6Z", trim, ink, 1);
    }
    c.restore();
  }
  if (horse) {
    const heavy = type === "heavyCavalry",
      modern = type === "mountedRifles";
    const coat = heavy ? "#493a36" : modern ? "#77533c" : "#ad6235",
      highlight = heavy ? "#8f7760" : "#db9353";
    const t = ((frame - 1) * Math.PI) / 4;
    const rise = frame ? 2.1 * Math.sin(t * 2) : 0;
    oval(51, 81, 42, 5, "#16171857");
    // The near and far pairs lift at separate phases. Hocks and knees bend
    // in opposite directions, with the weight transferring to planted hooves.
    function leg(rear: boolean, far: boolean) {
      const phase = t + (rear ? Math.PI : 0) + (far ? 1.32 : 0);
      const extension = frame ? Math.cos(phase) : far ? -0.36 : 0.32;
      const lift = frame ? Math.max(0, Math.sin(phase)) : 0;
      const hip = rear ? 29 : 73;
      const knee =
        hip + (rear ? -7 : 3) + extension * 8 + lift * (rear ? -1 : 6);
      const foot = hip + (rear ? -3 : 1) + extension * 15;
      const y = 81 - lift * 12;
      const path =
        "M" +
        hip +
        " " +
        (51 + rise) +
        " L" +
        knee +
        " " +
        (66 - lift * 7) +
        " L" +
        foot +
        " " +
        y;
      line(path, ink, 7);
      line(path, far ? "#3a2a27" : coat, 4);
      line("M" + (foot - 1) + " " + y + "h5", ink, 4);
    }
    leg(true, true);
    leg(false, true);
    leg(true, false);
    leg(false, false);
    c.save();
    c.translate(0, rise);
    shape(
      "M28 43Q14 37 8 48L2 " + (62 + rise) + "Q9 60 15 58L21 48Z",
      "#30262a",
    );
    shape(
      "M17 49Q20 35 44 41Q60 46 72 34L83 20L87 12L90 20L94 16L94 23L106 36L103 42L89 38L83 39L81 53Q77 64 63 60L36 59Q21 66 17 49Z",
      coat,
      ink,
      2.5,
    );
    line("M22 45Q29 39 39 44M77 44L85 29M95 28L102 36", highlight, 3);
    shape("M84 20Q74 19 66 33L58 38L72 36L81 25Z", "#291f1f");
    line("M87 23L84 36Q65 50 56 37M98 31L95 39", brass, 2.6);
    oval(93, 29, 2, 2, ink);
    oval(103, 37, 1.5, 1, ink);
    if (heavy) {
      shape("M18 48L31 41L72 42L81 30L85 39L80 61L67 65L25 62L16 57Z", steel);
      line("M19 52L65 55L79 51M20 57L65 60L79 56", ink);
      for (let i = 24; i <= 74; i += 7)
        line("M" + i + " 49v12", "#b5aea0", 1.4);
      shape("M85 20L94 20L100 30L95 29L89 35L82 31Z", steel);
      oval(93, 28, 1.9, 1.9, ink);
    }
    shape("M33 39L65 38L60 59L39 57Z", silk, brass, 2.5);
    c.translate(0, rise * 0.55);
    shape("M48 21Q33 31 14 22L5 28L26 38L50 33Z", silk);
    line("M44 25L23 30L15 27", trim, 2.5);
    shape(
      "M44 20L57 19L61 33L54 43L38 39Z",
      modern ? "#738574" : heavy ? steel : silk,
    );
    line("M43 29L56 30M41 34L55 35", brass);
    line("M44 41L57 45L54 57", ink, 8);
    line("M44 41L57 45L54 53", steel, 4);
    line("M53 57h7", ink, 5);
    head(53, 13, modern);
    line("M54 24L62 35L72 32", dark, 6);
    oval(72, 32, 3, 3, skin);
    if (modern) {
      line("M48 35L94 11", ink, 4);
      line("M49 35L66 26", "#af7745", 4);
    } else {
      line("M37 42L101 8", ink, 4);
      line("M37 41L101 7", brass, 1.8);
      shape("M96 7L111 1L100 12Z", glint, ink, 1.3);
      shape("M94 11L75 12L87 16Z", trim, dark, 1);
    }
    c.restore();
    return canvas;
  }
  const bow = type === "archers",
    heavy = type === "heavyInfantry",
    spear = type === "spearmen";
  oval(32, 80, 24, 5, "#16171855");
  line("M23 57L19 78H27M36 58L40 78H48", ink, 8);
  line("M23 57L20 71M36 58L40 71", steel, 5);
  if (bow) {
    shape("M8 29L18 26L26 55L13 59Z", "#66412e");
    for (let k = 1; k <= 3; k++)
      line("M" + (k * 4 - 1) + " 16l6 18", glint, 2.4);
  }
  shape("M17 28L39 29L43 46L49 64L30 67L9 62L15 43Z", silk);
  shape("M14 29Q27 24 43 29L40 49L15 49Z", heavy ? steel : dark);
  line("M16 36H39M17 42H39", heavy ? "#bac7c0" : trim, 2.4);
  line("M14 50H41M13 60L44 62", brass, 3);
  head(28, 16);
  if (bow) {
    const pull = [0, 3, 7, 12, 17, 17, 6, 0][frame];
    const hand = 43 - pull;
    line("M23 35L13 40L" + hand + " 33", ink, 7);
    line("M35 32L53 34", trim, 7);
    line("M49 7Q69 34 48 62", ink, 5);
    line("M49 7Q69 34 48 62", brass, 2.6);
    line("M49 7L" + hand + " 33L48 62", "#ffedbe", 1.5);
    oval(hand, 33, 3, 3, skin);
    if (frame < 6) {
      line("M" + hand + " 33H64", ink, 2.5);
      shape("M61 30L67 33L61 36Z", glint, ink, 1);
    }
  } else {
    if (spear) {
      line("M40 80L57 12", ink, 4.5);
      line("M40 80L57 12", brass, 2);
      shape("M50 16L60 0L60 19Z", glint);
      shape("M55 20L37 16L53 25Z", trim);
    } else shape("M38 47L58 13L59 27L43 51Z", glint);
    line("M38 35L47 44", silk, 7);
    if (heavy) shape("M5 32Q20 26 32 34L31 65L19 73L5 65Z", dark, brass, 3);
    else {
      oval(18, 49, 15, 16, brass);
      oval(18, 49, 12, 13, silk);
    }
    line("M18 37V61M9 48H28", brass, 2.7);
    oval(18, 48, 4, 4, glint);
  }
  return canvas;
}

// Render a ballistic arc in map coordinates. The head follows the tangent;
// the ground shadow follows the same horizontal displacement without height.
export function arrows(
  g: Graphics,
  from: Point,
  to: Point,
  phase: number,
  volley: boolean,
  enemy: boolean,
  zoom: number,
) {
  const dx = to.x - from.x,
    dy = to.y - from.y;
  const height = Math.min(4.6, 1.1 + Math.hypot(dx, dy) * 0.19);
  const count = volley ? 12 : 4;
  const size = Math.max(0.86, Math.min(2, 10 / zoom));
  for (let i = 0; i < count; i++) {
    const t = (phase - i * 0.021) / 0.7;
    if (t < 0 || t > 1) continue;
    const lane = ((i % 4) - 1.5) * 0.7;
    const x = from.x + t * dx + lane * (1 - t) + Math.sin(i * 9) * 1.3 * t;
    const ground = from.y + t * dy + Math.floor(i / 4) * 0.48 + lane * 0.6;
    const h = height * (0.87 + (i % 3) * 0.12);
    const y = ground - 0.65 - 4 * h * t * (1 - t);
    const angle = Math.atan2(dy - 4 * h * (1 - 2 * t), dx);
    const u = Math.cos(angle) * size,
      v = Math.sin(angle) * size;
    g.ellipse(x, ground + 0.3, 0.33 * size, 0.105 * size).fill({
      color: "#312214",
      alpha: 0.28,
    });
    g.moveTo(x - 1.65 * u, y - 1.65 * v)
      .lineTo(x - u, y - v)
      .stroke({
        color: enemy ? "#f19865" : "#fff8cb",
        width: 0.13 * size,
        alpha: 0.67,
      });
    g.moveTo(x - u, y - v)
      .lineTo(x, y)
      .stroke({ color: "#271f16", width: 0.105 * size });
    g.poly([
      x + u * 0.16,
      y + v * 0.16,
      x - u * 0.25 + v * 0.15,
      y - v * 0.25 - u * 0.15,
      x - u * 0.25 - v * 0.15,
      y - v * 0.25 + u * 0.15,
    ]).fill(enemy ? "#a12918" : "#192f31");
    g.moveTo(x - 0.95 * u, y - 0.95 * v)
      .lineTo(x - 0.66 * u, y - 0.66 * v)
      .stroke({ color: enemy ? "#c94124" : "#fae08d", width: 0.18 * size });
  }
}
