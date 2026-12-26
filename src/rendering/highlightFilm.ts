import type { GameMap, Point } from "../core/types";
import { clamp } from "../core/world";
import type { FilmUnit, Highlight } from "../systems/battleHighlights";
import { timeLabel } from "../ui/timeLabel";
import { mapArtwork, soldierArtwork } from "./art";
import { mounted } from "./figures";
import { siteArtwork } from "./sites";

const mix = (a: number, b: number, p: number) => a + (b - a) * p;
const ink = "#142f29",
  ivory = "#fff3d2",
  gold = "#ffd68b";
const font = ' "Microsoft YaHei", sans-serif';
const tint = (enemy: boolean) => (enemy ? "#8b382b" : "#155750");
export const FILM_DURATION = 6400;

// A clip never advances the simulation. Interpolate positions only between
// observations of the same formation, never through a gap in intelligence.
function scene(clip: Highlight, ms: number) {
  const f = clip.frames,
    start = f[0],
    end = f.at(-1)!;
  const t = mix(start.tick, end.tick, clamp(ms / (FILM_DURATION - 800), 0, 1));
  const nextIndex = f.findIndex((s) => s.tick > t);
  const i = nextIndex === -1 ? f.length - 1 : nextIndex - 1;
  const a = f[i],
    b = f[i + 1] ?? a;
  const p = (t - a.tick) / Math.max(1, b.tick - a.tick);
  const cast = a.units.map((u) => {
    const v = b.units.find((v) => v.id === u.id);
    const next = v ?? u;
    const moving = v && Math.hypot(v.x - u.x, v.y - u.y) > 0.02;
    const count =
      v &&
      v.count !== null &&
      u.count !== null &&
      !u.approximate &&
      !v.approximate &&
      v.count
        ? Math.round(mix(u.count, v.count, p))
        : u.count;
    return {
      ...u,
      count,
      moving,
      x: mix(u.x, next.x, p),
      y: mix(u.y, next.y, p),
    };
  });
  return {
    cast,
    tick: Math.floor(t),
    own: Math.round(mix(a.own, b.own, p)) - start.own,
    enemy: Math.round(mix(a.enemy, b.enemy, p)) - start.enemy,
  };
}

type Actor = ReturnType<typeof scene>["cast"][number];

// Use the same terrain, garrisons and animated soldiers as the playable map.
// Large canvases live only while the player is mounted.
export function createFilm(
  canvas: HTMLCanvasElement,
  map: GameMap,
  title: string,
) {
  const c = canvas.getContext("2d")!;
  const terrain = mapArtwork(map);
  const sites = map.facilities.map((f) => ({
    ...f,
    image: f.type === "bridge" ? null : siteArtwork(f.type),
  }));
  const sprites = new Map<string, HTMLCanvasElement>();
  const shade = c.createLinearGradient(0, 0, 0, 540);
  shade.addColorStop(0, "#0b211dec");
  shade.addColorStop(0.18, "#16262100");
  shade.addColorStop(0.69, "#16262100");
  shade.addColorStop(0.89, "#102923e5");
  shade.addColorStop(1, "#0d231f");
  const vignette = c.createRadialGradient(480, 260, 145, 480, 260, 550);
  vignette.addColorStop(0, "#112c2400");
  vignette.addColorStop(1, "#0c211e6b");
  const text = (
    value: string,
    x: number,
    y: number,
    color: string,
    style: string,
    width: number,
    align: CanvasTextAlign = "left",
  ) => {
    c.font = style;
    c.textAlign = align;
    c.fillStyle = color;
    c.fillText(value, x, y, width);
  };
  function sprite(u: FilmUnit, pose: number) {
    const key = u.type + "-" + u.enemy + "-" + pose;
    if (!sprites.has(key))
      sprites.set(key, soldierArtwork(u.type!, u.enemy, pose));
    return sprites.get(key)!;
  }
  function formation(
    u: Actor,
    target: Actor | undefined,
    ms: number,
    focus: boolean,
  ) {
    c.save();
    c.translate(u.x, u.y);
    const scale = focus ? 1 : 0.7;
    const left = target ? target.x < u.x : u.left;
    c.scale(left ? -scale : scale, scale);
    c.fillStyle = tint(u.enemy) + "4a";
    c.beginPath();
    c.ellipse(0, 5, 51, 21, 0, 0, Math.PI * 2);
    c.fill();
    c.lineWidth = 2.5;
    c.strokeStyle = tint(u.enemy);
    c.stroke();
    if (!u.count || !u.type) {
      text(
        u.count === 0 ? "×" : "？",
        0,
        14,
        ink,
        "bold 46px serif",
        54,
        "center",
      );
      c.restore();
      return;
    }
    const horse = mounted(u.type);
    const ranks = u.routed ? 3 : horse ? 4 : 6;
    for (let j = 0; j < ranks; j++) {
      const row = Math.floor(j / (ranks / 2));
      const gait = ms / 95 + j * 1.9;
      const x =
        ((j % (ranks / 2)) - (ranks / 2 - 1) / 2) * (horse ? 40 : 29) - 5;
      const y = row * 17 + (u.moving ? Math.sin(gait) * 2 : 0);
      const pose =
        horse && u.moving
          ? 1 + (Math.floor(gait) % 8)
          : u.type === "archers" && target
            ? Math.floor((ms % 1000) / 125)
            : 0;
      const img = sprite(u, pose);
      const height = horse ? 53 : 50;
      const width = (height * img.width) / img.height;
      const lunge =
        target && !u.routed && Math.hypot(target.x - u.x, target.y - u.y) < 160
          ? 7 * Math.max(0, Math.sin(ms / 135 + j))
          : 0;
      c.drawImage(img, x - width / 2 + lunge, y - height + 4, width, height);
    }
    c.restore();
  }

  function strike(a: Actor, b: Actor, ms: number) {
    if (a.routed || !a.count || b.count === 0) return;
    const bow = a.type === "archers";
    const firearm = [
      "rifleInfantry",
      "machineGunners",
      "mountedRifles",
      "engineers",
    ].includes(a.type ?? "");
    const dx = b.x - a.x,
      dy = b.y - a.y;
    c.save();
    if (bow || firearm) {
      const arc = bow ? Math.min(100, Math.hypot(dx, dy) * 0.24) : 0;
      const period = bow ? 1000 : 450;
      const shots = a.tactic === "万箭齐发" ? 10 : 4;
      for (let j = 0; j < shots; j++) {
        const t = ((ms / period + (bow ? 0.3 : 0) - j * 0.035) % 1) / 0.68;
        if (t < 0 || t > 1) continue;
        const x = a.x + dx * t + Math.sin(j * 7) * 24;
        const y = a.y + dy * t - 22 - 4 * arc * t * (1 - t) + (j % 4) * 5;
        c.save();
        c.translate(x, y);
        c.rotate(Math.atan2(dy - 4 * arc * (1 - 2 * t), dx));
        c.fillStyle = bow ? "#362a1a" : "#ffedac";
        c.fillRect(-18, -1, 18, 2.5);
        c.fillStyle = bow ? tint(a.enemy) : "#d46d2b";
        c.beginPath();
        c.moveTo(5, 0);
        c.lineTo(-4, -4);
        c.lineTo(-4, 4);
        c.fill();
        c.restore();
      }
    } else {
      const t = (ms % 680) / 680;
      c.translate((a.x + b.x) / 2, (a.y + b.y) / 2 - 20);
      c.globalAlpha = 1 - t;
      c.fillStyle = gold;
      for (let i = 0; i < 7; i++) {
        c.rotate((Math.PI * 2) / 7);
        c.fillRect(5 + t * 32, 0, (1 - t) * 19, 3);
      }
    }
    c.restore();
  }

  return (clip: Highlight, ms: number) => {
    const { cast, tick, own, enemy } = scene(clip, ms);
    const focus = (u: FilmUnit) => u.id === clip.actor || u.id === clip.target;
    const leads = cast.filter(focus);
    const p = ms / FILM_DURATION;
    const gaze = (key: keyof Point) =>
      leads.length
        ? mix(
            leads.reduce((v, u) => v + u[key], 0) / leads.length,
            clip[key],
            0.4 + 0.6 * p,
          )
        : clip[key];
    const zoom =
      (1 + 0.16 * Math.sin(Math.PI * p * 0.7)) *
      Math.min(
        34,
        ...leads.map((u) =>
          Math.min(
            305 / (1 + Math.abs(u.x - clip.x)),
            125 / (1 + Math.abs(u.y - clip.y)),
          ),
        ),
      );
    const cx = 480 - gaze("x") * zoom,
      cy = 266 - gaze("y") * zoom;
    const project = (point: Point) => ({
      x: cx + point.x * zoom,
      y: cy + point.y * zoom,
    });
    c.fillStyle = "#bdb693";
    c.fillRect(0, 0, 960, 540);
    c.drawImage(terrain, cx, cy, map.size * zoom, map.size * zoom);
    for (const site of sites) {
      const { x, y } = project(site.position);
      if (x < -120 || x > 1080 || y < -100 || y > 640) continue;
      const size = zoom * 5.4;
      if (site.image)
        c.drawImage(
          site.image,
          x - size / 2,
          y - size * 0.56,
          size,
          size * 0.75,
        );
      const base = y + (site.image ? size * 0.2 : 0);
      text(
        site.name,
        x,
        base + 28,
        "#463a24",
        "bold 25px KaiTi,serif",
        184,
        "center",
      );
    }
    c.fillStyle = vignette;
    c.fillRect(0, 0, 960, 540);
    if (!clip.actor) {
      const { x, y } = project(clip);
      c.strokeStyle = "#ffdf95";
      c.lineWidth = 3;
      c.beginPath();
      c.ellipse(x, y, 100 + 7 * Math.sin(ms / 300), 54, 0, 0, Math.PI * 2);
      c.stroke();
    }
    const actors = cast
      .map((u) => ({ ...u, ...project(u) }))
      .filter((u) => u.x >= -45 && u.x <= 1005 && u.y >= 0 && u.y <= 510);
    const target = (u: Actor) => actors.find((v) => v.id === u.target);
    for (const u of [...actors].sort((a, b) => a.y - b.y))
      formation(u, target(u), ms, focus(u) || !clip.actor);
    for (const u of actors) {
      const v = target(u);
      if (v) strike(u, v, ms);
    }
    const occupied: Point[] = [];
    for (const u of actors) {
      const number =
        u.count === null
          ? ""
          : u.count === 0
            ? "  覆没"
            : (u.routed ? "  溃 " : "  ") +
              (u.approximate ? "约" : "") +
              u.count;
      const label = u.name + number;
      c.font = "bold 23px" + font;
      const width = Math.min(260, c.measureText(label).width + 32);
      const x = clamp(u.x, width / 2 + 10, 950 - width / 2);
      const y = [u.y - 101, u.y + 42, u.y - 145, u.y + 88].find(
        (y) =>
          y > 52 &&
          y < 394 &&
          !occupied.some(
            (p) =>
              Math.abs(p.y - y) < 44 && Math.abs(p.x - x) < (width + 240) / 2,
          ),
      );
      if (y === undefined) continue;
      occupied.push({ x, y });
      c.fillStyle = u.count === 0 ? "#463c37ef" : tint(u.enemy) + "f5";
      c.beginPath();
      c.roundRect(x - width / 2, y, width, 39, 4);
      c.fill();
      c.strokeStyle = ivory;
      c.lineWidth = 1.4;
      c.stroke();
      text(label, x, y + 28, ivory, c.font, width - 20, "center");
    }
    c.fillStyle = shade;
    c.fillRect(0, 0, 960, 540);
    text(title, 25, 39, ivory, "bold 28px KaiTi,serif", 535);
    text(timeLabel(tick), 933, 39, ivory, "24px" + font, 320, "right");
    text(clip.title, 26, 476, gold, "bold 40px KaiTi,serif", 590);
    text(clip.detail, 28, 516, ivory, "25px" + font, 580);
    text("片段内全场战损", 930, 474, ivory, "22px" + font, 290, "right");
    text(
      "我 " + own + "    敌 " + enemy,
      930,
      515,
      gold,
      "bold 28px" + font,
      300,
      "right",
    );
  };
}
