import type { World, Faction, IntelContact, Observation } from "../core/types";
import { observe, updateIntelligence } from "../systems/intelligence";
import { visibleEconomy } from "../systems/economy";
import { newBases } from "../systems/structures";
import { advance } from "../core/engine";
import { finishBattle } from "../systems/campaign";
import { settleBattle } from "../systems/growth";
import { recordReview } from "../systems/review";
import { receiveAction, siteId } from "./actions";
export const PREPARE_MS = 60000;
export const SPEED = 2;
export function duelMission(w: World, east: boolean) {
  const { victory, limit, target } = w.training!;
  const days = limit / 1440;
  const place = w.map.facilities.find((f) => f.id === target)?.name;
  if (victory === "defend")
    return {
      limit,
      target,
      name: east ? "破阵" : "死守",
      description: east
        ? days + " 日内攻克" + place + "。"
        : "守住" + place + "满 " + days + " 日。",
    };
  if (victory === "capture")
    return {
      limit,
      target: "city",
      name: "攻占",
      description: days + " 日内先占领对方主营获胜。超时和局。",
    };
  return {
    limit,
    target: "",
    name: "全歼",
    description: days + " 日内歼灭对方所有军团。超时和局。",
  };
}

// Build both clients' views from the same limited intelligence. Never serialize
// the simulation, enemy orders, economy, hidden troops or omniscient review.
export function viewFor(w: World, side: Faction, includeTerrain = true): World {
  const relative = (s: Faction): Faction => (s === side ? "sheng" : "shuo");
  const v = observe(w, side, includeTerrain);
  const intel: Record<string, IntelContact> = {};
  for (const a of v.armies) {
    a.factionId = "sheng";
    for (const o of a.orders) {
      if (o.targetSiteId) o.targetSiteId = siteId(side, o.targetSiteId);
      if (o.garrisonId) o.garrisonId = siteId(side, o.garrisonId);
    }
  }
  for (const c of v.contacts) {
    c.factionId = "shuo";
    intel[c.id] = c;
  }
  const bases = newBases();
  for (const f of v.map.facilities) {
    const known = w.intelligence[side]["facility-" + f.id];
    const key = siteId(side, f.id);
    if (known?.current && (f.id === "west" || f.id === "city")) {
      const state = w.economy!.bases[f.id === "west" ? "sheng" : "shuo"];
      bases[key === "west" ? "sheng" : "shuo"].hp = state.hp;
    }
    f.id = key;
    if (f.owner) f.owner = relative(f.owner);
    if (f.origin) f.origin = relative(f.origin);
    const id = "facility-" + key;
    intel[id] = {
      id,
      name: f.name,
      position: f.position,
      kind: "facility",
      owner: f.owner,
      current: !!known?.current,
      level: "detailed",
      type: null,
      factionId: f.owner ?? "sheng",
      facing: 0,
      count: null,
      seenAt: known?.seenAt ?? 0,
    };
  }
  const economy = w.economy!;
  const visible = structuredClone(visibleEconomy(w, side));
  for (const item of [...visible.convoys, ...visible.forts])
    item.factionId = relative(item.factionId);
  const routes = Object.fromEntries(
    v.armies.flatMap((a) =>
      economy.routes[a.id]
        ? [[a.id, structuredClone(economy.routes[a.id])]]
        : [],
    ),
  );
  const { tick, scenarioId, map, phase, difficulty, armies, resources } = v;
  const identity =
    side === "sheng"
      ? { sheng: "大晟", command: "靖安军", shuo: "北朔" }
      : { sheng: "北朔", command: "朔北军", shuo: "大晟" };
  return {
    duel: true,
    schemaVersion: 1,
    mode: "training",
    identity,
    tick,
    scenarioId,
    map,
    phase,
    difficulty,
    armies,
    resources: {
      sheng: resources,
      shuo: { food: 0, equipment: 0, recruits: 0 },
    },
    training: {
      victory: w.training!.victory,
      limit: w.training!.limit,
      target: siteId(side, w.training!.target),
    },
    intelligence: { sheng: intel, shuo: {} },
    events: v.events
      .slice(-25)
      .map((e) => ({ ...e, factionId: e.factionId && relative(e.factionId) })),
    result: v.result && { ...v.result, winner: relative(v.result.winner) },
    economy: {
      ...visible,
      bases,
      recruitment: economy.recruitment,
      rations: { ...economy.rations },
      accounts: {
        sheng: { ...economy.accounts[side] },
        shuo: { money: 0, income: 0 },
      },
      routes,
    },
    accumulator: 0,
    seed: 0,
    rng: 0,
    aiLog: [],
    nextOrder: 0,
    campaignIndex: 0,
    campDays: 0,
    settled: w.settled,
    ...(w.result && w.duelReviews && { review: w.duelReviews[side] }),
  };
}

// Both seats receive an immutable viewFor() snapshot. Reuse it for rendering
// instead of observing again and copying up to 65,536 terrain cells per tick.
export function seatObservation(w: World): Observation {
  return {
    identity: w.identity,
    tick: w.tick,
    scenarioId: w.scenarioId,
    map: w.map,
    armies: w.armies,
    contacts: Object.values(w.intelligence.sheng).filter(
      (c) => c.kind !== "facility" && !c.destroyed,
    ),
    events: w.events,
    resources: w.resources.sheng,
    phase: w.phase,
    result: w.result,
    difficulty: w.difficulty,
  };
}

export class Duel {
  ready = { sheng: false, shuo: false };
  private last = 0;
  private deadline = 0;
  constructor(readonly world: World) {
    if (
      !world.training ||
      !world.economy ||
      world.longMarch ||
      world.phase !== "camp"
    )
      throw Error("请选择普通训练战场");
    world.duel = true;
    world.phase = "deployment";
    if (world.map.customName)
      for (const f of world.map.facilities)
        f.name = f.name
          .replace("我方", "西军")
          .replace("敌方", "东军")
          .replace("我营", "西营")
          .replace("敌城", "东城");
    updateIntelligence(world);
  }
  prepare(now: number) {
    if (!this.deadline) this.deadline = now + PREPARE_MS;
  }
  remaining(now: number) {
    return this.world.phase === "deployment"
      ? Math.ceil(Math.max(0, this.deadline - now) / 1000)
      : 0;
  }
  start(side: Faction, now: number) {
    if (!this.deadline || this.world.phase !== "deployment") return;
    this.ready[side] = true;
    this.pump(now);
  }
  submit(side: Faction, input: unknown) {
    if (this.world.phase === "deployment" && this.ready[side])
      return { ok: false, message: "已确认部署，等待对方" };
    return receiveAction(this.world, side, input);
  }
  concede(side: Faction) {
    if (this.world.phase !== "battle" || this.world.result) return;
    finishBattle(
      this.world,
      side === "sheng" ? "shuo" : "sheng",
      (side === "sheng" ? "西军" : "东军") + "已退出对战，另一方获胜。",
    );
    settleBattle(this.world);
  }
  pump(now: number) {
    if (!this.deadline || this.world.result) return;
    if (this.world.phase === "deployment") {
      if (!(this.ready.sheng && this.ready.shuo) && now < this.deadline) return;
      this.world.phase = "battle";
      this.last = Math.min(this.deadline, now);
      updateIntelligence(this.world);
      this.world.duelReviews = { sheng: [], shuo: [] };
      recordReview(this.world, "开战部署", "sample");
    }
    const dt = Math.min(1000, Math.max(0, now - this.last));
    this.last = now;
    advance(this.world, dt / 1000, SPEED, false);
    if (this.world.result) settleBattle(this.world);
  }
}
