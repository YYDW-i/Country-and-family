import type { Army, Faction, Point, TroopType, World } from "../core/types";
import { strength } from "../core/world";
import { isConcealed } from "./ambush";
import { armyInitialStrength, armyLosses } from "./rally";
import { reachedZone } from "../history/cartography";
import units from "../../data/units.json";

// Only a rolling buffer and the selected local encounters enter a save.
// Times are simulation minutes, independent of the player's speed/pauses.
const PRE_ROLL = 9,
  POST_ROLL = 4,
  CAST_LIMIT = 8,
  CLIP_LIMIT = 6;
export const FRAME_INTERVAL = 10;
export interface FilmUnit extends Point {
  id: string;
  name: string;
  enemy: boolean;
  type: TroopType | null;
  count: number | null;
  maxCount?: number;
  approximate?: boolean;
  left: boolean;
  routed: boolean;
  target?: string;
  tactic?: string;
}
export interface FilmFrame {
  tick: number;
  own: number;
  enemy: number;
  units: FilmUnit[];
}
interface Sample extends FilmFrame {
  sites: number[];
  checkpoints: number;
}
interface Moment extends Point {
  title: string;
  detail: string;
  tone: "gain" | "loss" | "move";
  priority: number;
  actor?: string;
  target?: string;
}
export interface Highlight extends Moment {
  tick: number;
  frames: FilmFrame[];
}
export interface BattleFootage {
  recent: Sample[];
  clips: Highlight[];
}

function tactic(c: NonNullable<Army["combat"]>) {
  if ((c.ambushMultiplier ?? 1) > 1) return "伏击";
  if (c.chargeMultiplier > 1) return "骑兵冲锋";
  if (c.skillName) return c.skillName.slice(0, 20);
  if (c.direction === "rear") return "背袭";
  if (c.direction === "flank") return "侧击";
  return "接战";
}

function sample(w: World, side: Faction, prior?: Sample): Sample {
  const frame: Sample = {
    tick: w.tick,
    own: 0,
    enemy: 0,
    units: [],
    sites: w.map.facilities.flatMap((f, i) => (f.owner === side ? [i] : [])),
    checkpoints: w.longMarch?.reachedObjectives?.length ?? 0,
  };
  const round = (v: number) => Math.floor(v * 100) / 100;
  for (const a of w.armies) {
    const enemy = a.factionId !== side;
    const n = strength(a);
    frame[enemy ? "enemy" : "own"] += armyLosses(a, n);
    // A missing contact can be hidden, out of sight or merged. Only a
    // confirmed casualty may appear as a destroyed enemy formation.
    const seen = w.intelligence[side][a.id];
    if (
      enemy &&
      (!seen || isConcealed(a) || (!seen.current && !seen.destroyed))
    )
      continue;
    const count = enemy ? seen.count : n;
    if (
      count === 0 &&
      !prior?.units.some((u) => u.id === a.id && u.count !== 0)
    )
      continue;
    const p = enemy ? seen : a;
    const unit: FilmUnit = {
      id: a.id,
      name: p.name.slice(0, 36),
      enemy,
      count,
      maxCount: enemy ? seen.maxCount : armyInitialStrength(a),
      type: enemy ? seen.type : a.cohorts[0].troopType,
      x: round(p.position.x),
      y: round(p.position.y),
      left: Math.cos(p.facing) < 0,
      routed: count === 0 && enemy ? false : p.status === "routed",
    };
    if (enemy && seen.level === "basic" && count) unit.approximate = true;
    // Do not propagate true target names or enemy orders into the clip.
    const combat = p.combat;
    if (
      combat &&
      combat.tick > (prior?.tick ?? w.tick) &&
      combat.tick <= w.tick
    ) {
      unit.target = combat.targetArmyId;
      unit.tactic = tactic(combat);
    }
    frame.units.push(unit);
  }
  const ids = new Set(frame.units.map((u) => u.id));
  for (const u of frame.units) {
    if (u.target && !ids.has(u.target)) {
      delete u.target;
      delete u.tactic;
    }
  }
  return frame;
}

function moments(w: World, before: Sample, now: Sample) {
  const events: Moment[] = [];
  for (const [index, f] of w.map.facilities.entries()) {
    const gained = now.sites.includes(index);
    if (gained !== before.sites.includes(index))
      events.push({
        ...f.position,
        priority: 95,
        tone: gained ? "gain" : "loss",
        title: gained ? "夺取据点" : "据点失守",
        detail: f.name.slice(0, 36),
      });
  }
  const zone = w.map.battlefield?.checkpoints[now.checkpoints - 1];
  if (zone && now.checkpoints > before.checkpoints) {
    const lead = w.armies.find(
      (a) => a.factionId === "sheng" && reachedZone(w, a, zone),
    );
    const center = (key: keyof Point) =>
      zone.polygon.reduce((v, p) => v + p[key], 0) / zone.polygon.length;
    events.push({
      x: lead?.position.x ?? center("x"),
      y: lead?.position.y ?? center("y"),
      actor: lead?.id,
      priority: 100,
      tone: "gain",
      title: "抵达要地",
      detail: zone.name.slice(0, 72),
    });
  }
  const last = new Map(before.units.map((u) => [u.id, u]));
  for (const u of now.units) {
    const old = last.get(u.id);
    if (u.count === 0 || (u.routed && !old?.routed)) {
      const attacker = now.units.find((other) => other.target === u.id);
      const killed = u.count === 0 && !u.routed;
      // In regroup mode an enemy vanishing can mean either loss or
      // dispersal. Do not infer its reserve pool from private army state.
      const uncertain =
        u.enemy && killed && w.economy?.recruitment === "routed";
      events.push({
        x: u.x,
        y: u.y,
        actor: u.id,
        target: attacker?.id,
        title: uncertain
          ? "敌军离场"
          : killed
            ? u.enemy
              ? "歼灭敌军"
              : "我军覆没"
            : u.enemy
              ? "敌军溃散"
              : "我军溃散",
        detail: attacker ? attacker.name + " → " + u.name : u.name,
        tone: u.enemy ? "gain" : "loss",
        priority: killed ? 110 : 85,
      });
    }
    if (!u.tactic || (u.tactic === old?.tactic && u.target === old.target))
      continue;
    const target = now.units.find((other) => other.id === u.target);
    if (!target) continue;
    events.push({
      x: (u.x + target.x) / 2,
      y: (u.y + target.y) / 2,
      actor: u.id,
      target: target.id,
      title: (u.enemy ? "敌军" : "我军") + u.tactic,
      detail: u.name + " → " + target.name,
      tone: "move",
      priority:
        u.tactic === "接战"
          ? 25
          : u.tactic === "侧击" || u.tactic === "背袭"
            ? 55
            : 75,
    });
  }
  return events;
}

function closeup(f: FilmFrame, m: Moment): FilmFrame {
  const rank = (u: FilmUnit) =>
    u.id === m.actor || u.id === m.target
      ? -1
      : Math.hypot(u.x - m.x, u.y - m.y);
  return {
    tick: f.tick,
    own: f.own,
    enemy: f.enemy,
    units: f.units
      .filter((u) => rank(u) <= 30)
      .sort((a, b) => rank(a) - rank(b))
      .slice(0, CAST_LIMIT),
  };
}

function keep(reel: BattleFootage, m: Moment, tick: number) {
  // Prefer a variety of decisions, including setbacks, over six nearly
  // identical attacks in one melee. Keep the most recent equal-score event.
  const same = reel.clips.find(
    (c) => c.title === m.title && c.detail === m.detail,
  );
  if (same && tick - same.tick < 150) return;
  if (same) reel.clips.splice(reel.clips.indexOf(same), 1);
  reel.clips.push({
    ...m,
    tick,
    frames: reel.recent.map((f) => closeup(f, m)),
  });
  if (reel.clips.length > CLIP_LIMIT) {
    const replaceable = reel.clips.filter((c) =>
      reel.clips.some((b) => b !== c && b.tone === c.tone),
    );
    const weakest = replaceable.sort((a, b) => a.priority - b.priority)[0];
    reel.clips.splice(reel.clips.indexOf(weakest), 1);
  }
}

export function captureFrame(
  w: World,
  ending?: string,
  side: Faction = "sheng",
) {
  const first = w.duel ? w.duelReviews?.[side][0] : w.review?.[0];
  if (!first || w.result || w.phase !== "battle") return;
  const reel: BattleFootage = (first.footage ??= { recent: [], clips: [] });
  const prior = reel.recent.at(-1);
  if (prior?.tick !== w.tick) {
    const now = sample(w, side, prior);
    if (reel.recent.length >= PRE_ROLL) reel.recent.shift();
    reel.recent.push(now);
    for (const clip of reel.clips)
      if (w.tick - clip.tick <= POST_ROLL * FRAME_INTERVAL)
        clip.frames.push(closeup(now, clip));
    if (prior) for (const m of moments(w, prior, now)) keep(reel, m, w.tick);
  }
  if (ending !== undefined) {
    if (!reel.clips.length && reel.recent.length > 1) {
      const lead = reel.recent.at(-1)!.units.find((u) => !u.enemy);
      if (lead)
        keep(
          reel,
          {
            x: lead.x,
            y: lead.y,
            actor: lead.id,
            priority: 1,
            tone: "move",
            title: "战役收官",
            detail: ending.slice(0, 72),
          },
          w.tick,
        );
    }
    reel.recent = [];
  }
  const last = reel.clips.at(-1);
  if (last?.tick === w.tick) return last;
}

export function validFootage(reel: BattleFootage, w: World) {
  const int = (v: number) => Number.isSafeInteger(v) && v >= 0;
  const coord = (p: Point) =>
    [p.x, p.y].every((v) => Number.isFinite(v) && v >= 0 && v < w.map.size);
  const str = (v: string, max: number) =>
    typeof v === "string" && v.length > 0 && v.length <= max;
  const id = (s?: string) => s === undefined || str(s, 1999);
  function frames(list: FilmFrame[], limit: number, cast: number) {
    return (
      Array.isArray(list) &&
      list.length <= limit &&
      list.every(
        (f, i) =>
          f &&
          int(f.tick) &&
          f.tick <= w.tick &&
          (!i || f.tick > list[i - 1].tick) &&
          int(f.own) &&
          int(f.enemy) &&
          Array.isArray(f.units) &&
          f.units.length <= cast &&
          f.units.every(
            (u) =>
              u &&
              coord(u) &&
              str(u.id, 1999) &&
              str(u.name, 36) &&
              [u.enemy, u.routed, u.left].every(
                (v) => typeof v === "boolean",
              ) &&
              (u.type === null ||
                (typeof u.type === "string" && Object.hasOwn(units, u.type))) &&
              (u.count === null || int(u.count)) &&
              (u.maxCount === undefined || int(u.maxCount)) &&
              id(u.target) &&
              (u.approximate === undefined ||
                typeof u.approximate === "boolean") &&
              (u.tactic === undefined || str(u.tactic, 20)),
          ),
      )
    );
  }
  return (
    !!reel &&
    frames(reel.recent, PRE_ROLL, 128) &&
    reel.recent.every(
      (s) =>
        Array.isArray(s.sites) &&
        s.sites.length <= 32 &&
        s.sites.every((i) => int(i) && i < w.map.facilities.length) &&
        int(s.checkpoints) &&
        s.checkpoints <= 20,
    ) &&
    Array.isArray(reel.clips) &&
    reel.clips.length <= CLIP_LIMIT &&
    reel.clips.every(
      (m) =>
        m &&
        int(m.tick) &&
        int(m.priority) &&
        coord(m) &&
        str(m.title, 30) &&
        str(m.detail, 80) &&
        ["gain", "loss", "move"].includes(m.tone) &&
        id(m.actor) &&
        id(m.target) &&
        frames(m.frames, PRE_ROLL + POST_ROLL, CAST_LIMIT) &&
        m.frames.length >= 2 &&
        m.frames.some((f) => f.tick === m.tick),
    )
  );
}
