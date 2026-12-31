import { Peer, type DataConnection } from "peerjs";
import { version } from "../../package.json";
import { z } from "zod";
import type { World, Terrain } from "../core/types";
import { terrainNames } from "../systems/customMaps";
import { Duel, viewFor } from "./duel";
import { validateReview } from "../systems/review";
import { applyChanges, changes } from "./delta";
import type { Action, Reply, Submit } from "./actions";

const terrain = Object.keys(terrainNames) as Terrain[];
const prefix = "shanhe-1v1-";
export const roomId = (code: string) => prefix + code;
export const validRoom = (code: string) => /^[0-9]{6}$/.test(code);
export const roomCode = () =>
  String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(
    6,
    "0",
  );
export type OnlineGame = {
  world: World;
  east: boolean;
  remaining: number;
  ready: boolean;
  opponentReady: boolean;
  submit: Submit;
  start: () => void;
  concede: () => void;
  notice?: Reply;
};
type Screen = {
  code?: string;
  game?: OnlineGame;
  error?: string;
  status?: string;
};
const frame = z.object({
  world: z
    .object({
      duel: z.literal(true),
      tick: z.int().nonnegative(),
      phase: z.enum(["deployment", "battle", "report"]),
      result: z
        .object({
          winner: z.enum(["sheng", "shuo"]),
          tick: z.int().nonnegative(),
          reason: z.string().max(240),
          draw: z.boolean().optional(),
        })
        .nullable(),
      scenarioId: z.enum(["linchuan", "cangling", "dongan"]),
      map: z
        .object({
          size: z.union([z.literal(128), z.literal(256)]),
          facilities: z
            .array(
              z
                .object({
                  id: z.string(),
                  position: z.object({ x: z.number(), y: z.number() }),
                })
                .passthrough(),
            )
            .max(32),
        })
        .passthrough(),
      training: z.object({
        victory: z.enum(["annihilate", "capture", "defend"]),
        limit: z.int(),
        target: z.string(),
      }),
      armies: z
        .array(
          z
            .object({
              id: z.string(),
              factionId: z.literal("sheng"),
              cohorts: z
                .array(z.object({ count: z.number() }).passthrough())
                .min(1)
                .max(255),
              orders: z.array(z.unknown()),
            })
            .passthrough(),
        )
        .max(128),
      events: z
        .array(z.object({ text: z.string(), tick: z.number() }).passthrough())
        .max(25),
      economy: z
        .object({
          accounts: z
            .object({
              sheng: z.object({ money: z.number(), income: z.number() }),
            })
            .passthrough(),
        })
        .passthrough(),
      intelligence: z
        .object({ sheng: z.record(z.string(), z.unknown()) })
        .passthrough(),
    })
    .passthrough(),
  remaining: z.int().min(0).max(60),
  ready: z.boolean(),
  opponentReady: z.boolean(),
});
const failed = "信令服务暂时不可用，请检查网络后重试。";
const timeout = "未能建立点对点连接，请核对房间码，或更换网络重试。";

// One authoritative clock. Only validated orders, never client-supplied ticks,
// readiness for the other seat, victory decisions or world mutations.
export class Match {
  private peer?: Peer;
  private link?: DataConnection;
  private duel?: Duel;
  private cells?: Terrain[];
  private game?: OnlineGame;
  private timer?: number;
  private closed = false;
  private connected = false;
  private started = false;
  private lastRx = 0;
  private lastFrame = 0;
  private sent?: World;
  private receivedWorld?: unknown;
  private fullAt = 0;
  private finalDelivered = false;
  private lastPing = 0;
  private deadline = 0;
  private notice?: Reply;
  private rateStart = 0;
  private received = 0;
  constructor(private render: (screen: Screen) => void) {}
  host(w: World) {
    this.duel = new Duel(w);
    this.open(roomCode(), 3);
  }
  join(code: string) {
    if (!validRoom(code)) return this.fail("请输入六位数字房间码。");
    this.open(code, 0);
  }
  private open(code: string, retries: number) {
    this.render({
      status: this.duel ? "正在创建房间…" : "正在寻找房间 " + code + "…",
    });
    this.deadline = performance.now() + 24000;
    this.timer ??= window.setInterval(() => this.pump(), 25);
    const peer = (this.peer = new Peer(
      this.duel ? roomId(code) : prefix + "guest-" + crypto.randomUUID(),
      { secure: true, host: "0.peerjs.com", port: 443, debug: 0 },
    ));
    peer.on("open", () => {
      if (this.closed || peer !== this.peer) return;
      if (this.duel) {
        this.deadline = performance.now() + 600000;
        this.render({ code, status: "等待另一位主将加入" });
      } else
        this.bind(
          peer.connect(roomId(code), { reliable: true, metadata: { version } }),
        );
    });
    peer.on("call", (c) => c.close());
    peer.on("connection", (c) => {
      if (
        !this.duel ||
        this.closed ||
        this.link ||
        c.metadata?.version !== version
      ) {
        const reason = this.link
          ? "房间已满，请更换房间码。"
          : "版本不一致，请双方更新至 V" + version;
        c.on("open", () => {
          c.send(JSON.stringify({ type: "reject", reason }));
          window.setTimeout(() => c.close(), 400);
        });
        return;
      }
      this.bind(c);
    });
    peer.on("error", (e) => {
      if (this.closed || peer !== this.peer || this.connected) return;
      if (e.type === "unavailable-id" && retries) {
        this.peer = undefined;
        peer.destroy();
        this.open(roomCode(), retries - 1);
        return;
      }
      this.fail(
        e.type === "peer-unavailable"
          ? "房间不存在或已关闭，请核对房间码。"
          : e.type === "webrtc"
            ? timeout
            : failed,
      );
    });
    peer.on("disconnected", () => {
      if (!this.connected && peer === this.peer) this.fail(failed);
    });
  }
  private bind(c: DataConnection) {
    this.link = c;
    this.deadline = performance.now() + 25000;
    this.render({ status: "已找到对方，正在建立 WebRTC 连接…" });
    c.on("error", () => this.fail(timeout));
    c.on("close", () => this.fail("与对方的连接已断开，本场对战已结束。"));
    c.on("open", () => {
      if (this.closed) return;
      this.connected = true;
      this.lastRx = performance.now();
      if (this.duel) {
        const map = this.duel.world.map;
        this.send({
          type: "map",
          version,
          grid: map.cells.map((t) => terrain.indexOf(t)).join(""),
        });
      }
    });
    c.on("data", (d) => {
      if (this.closed && !this.duel?.world.result) return;
      try {
        if (typeof d !== "string" || d.length > (this.duel ? 32000 : 4000000))
          throw Error();
        const now = performance.now();
        if (now - this.rateStart > 1000) {
          this.rateStart = now;
          this.received = 0;
        }
        if (++this.received > 100) throw Error();
        const msg = JSON.parse(d);
        if (msg.type === "receivedEnd" && this.duel?.world.result) {
          this.finalDelivered = true;
          if (this.closed) this.peer?.destroy();
          return;
        }
        if (this.closed || this.game?.world.result) return;
        this.lastRx = now;
        if (msg.type === "leave") return this.fail("对方已退出对战。");
        if (msg.type === "ping") return;
        if (this.duel) {
          if (msg.type === "loaded" && !this.started) {
            this.duel.prepare(now);
            this.started = true;
            this.publish(now);
            return;
          }
          if (!this.started) return;
          this.duel.pump(now);
          if (msg.type === "ready") this.duel.start("shuo", now);
          else if (msg.type === "concede") this.duel.concede("shuo");
          else if (msg.type === "action") {
            const result = this.duel.submit("shuo", msg.action);
            this.send({ type: "receipt", result });
          } else return;
          this.lastFrame = 0;
        } else {
          if (msg.type === "reject")
            return this.fail(String(msg.reason).slice(0, 90));
          if (msg.type === "map" && !this.cells) {
            if (
              msg.version !== version ||
              typeof msg.grid !== "string" ||
              ![16384, 65536].includes(msg.grid.length) ||
              !/^[0-7]+$/.test(msg.grid)
            )
              throw Error();
            this.cells = Array.from(
              msg.grid as string,
              (t) => terrain[Number(t)],
            );
            this.send({ type: "loaded" });
            return;
          }
          if (msg.type === "receipt") {
            this.notice = z
              .object({
                ok: z.boolean(),
                message: z.string().max(3000),
                id: z.string().optional(),
              })
              .parse(msg.result);
            return;
          }
          if (!this.cells || (msg.type !== "frame" && msg.type !== "delta"))
            throw Error();
          const data =
            msg.type === "delta"
              ? applyChanges(this.receivedWorld, msg.delta)
              : msg.world;
          const parsed = frame.parse({ ...msg, world: data });
          const w = parsed.world as unknown as World;
          if (
            w.map.size ** 2 !== this.cells.length ||
            w.tick < (this.game?.world.tick ?? 0) ||
            (w.phase === "report") !== !!w.result ||
            w.duelReviews !== undefined ||
            (!w.result && w.review !== undefined)
          )
            throw Error();
          if (w.result) {
            validateReview(w);
            if (
              !w.settled ||
              w.result.tick !== w.tick ||
              w.review?.at(-1)?.kind !== "end" ||
              w.review.at(-1)?.tick !== w.tick
            )
              throw Error();
            this.send({ type: "receivedEnd" });
          }
          this.receivedWorld = data;
          w.map.cells = this.cells;
          this.started = true;
          this.show(w, parsed.remaining, parsed.ready, parsed.opponentReady);
        }
      } catch {
        this.fail("对战数据无效，请使用相同版本重新连接。");
      }
    });
  }
  private show(
    world: World,
    remaining: number,
    ready: boolean,
    opponentReady: boolean,
  ) {
    this.game = {
      world,
      east: !this.duel,
      remaining,
      ready,
      opponentReady,
      submit: this.submit,
      start: this.start,
      concede: this.concede,
      notice: this.notice,
    };
    this.notice = undefined;
    this.render({ game: this.game });
  }
  private submit = (action: Action): Reply => {
    if (!this.started || this.closed || this.game?.world.result)
      return { ok: false, message: "对战已结束" };
    if (this.game?.ready && this.game.world.phase === "deployment")
      return { ok: false, message: "已确认部署，等待对方" };
    if (this.duel) {
      this.duel.pump(performance.now());
      const result = this.duel.submit("sheng", action);
      if (result.id) this.notice = result;
      this.lastFrame = 0;
      return result;
    }
    this.send({ type: "action", action });
    return { ok: true, message: "军令已发送" };
  };
  private start = () => {
    if (this.duel) this.duel.start("sheng", performance.now());
    else this.send({ type: "ready" });
    this.lastFrame = 0;
  };
  private concede = () => {
    if (this.closed || this.game?.world.phase !== "battle") return;
    if (!this.duel) return this.send({ type: "concede" });
    const now = performance.now();
    this.duel.pump(now);
    this.duel.concede("sheng");
    this.publish(now);
  };
  private publish(now: number) {
    const d = this.duel!;
    const remaining = d.remaining(now);
    this.lastFrame = now;
    if (
      (this.link?.dataChannel.bufferedAmount ?? 0) < 32768 ||
      d.world.result
    ) {
      const remote = viewFor(d.world, "shuo", false);
      const previous = this.sent;
      const full =
        !previous ||
        previous.phase !== remote.phase ||
        now - this.fullAt >= 2500 ||
        !!remote.result;
      if (full) this.fullAt = now;
      this.send({
        ...(full
          ? { type: "frame", world: remote }
          : { type: "delta", delta: changes(previous, remote) ?? {} }),
        remaining,
        ready: d.ready.shuo,
        opponentReady: d.ready.sheng,
      });
      this.sent = remote;
    }
    this.show(
      viewFor(d.world, "sheng"),
      remaining,
      d.ready.sheng,
      d.ready.shuo,
    );
  }
  private pump() {
    if (this.closed || this.game?.world.result) return;
    const now = performance.now();
    if (!this.started && now > this.deadline)
      return this.fail(
        this.duel && !this.link ? "房间等待时间已到，请重新创建。" : timeout,
      );
    if (!this.connected) return;
    if (now - this.lastRx > 15000)
      return this.fail("对方连接超时，本场对战已结束。");
    if (now - this.lastPing >= 2000) {
      this.lastPing = now;
      this.send({ type: "ping" });
    }
    if (!this.started || !this.duel) return;
    this.duel.pump(now);
    if (
      this.duel.world.result ||
      !this.lastFrame ||
      this.game?.world.tick !== this.duel.world.tick ||
      this.game?.remaining !== this.duel.remaining(now) ||
      this.game?.world.phase !== this.duel.world.phase
    )
      this.publish(now);
  }
  private send(message: unknown) {
    try {
      if (this.link?.open) this.link.send(JSON.stringify(message));
    } catch {
      this.fail("传输中断，请重新连接。");
    }
  }
  private fail(error: string) {
    if (this.closed || this.game?.world.result) return;
    this.close(false);
    this.render({ error });
  }
  close(leave = true) {
    if (this.closed) return;
    this.closed = true;
    window.clearInterval(this.timer);
    if (leave && this.link?.open && !this.game?.world.result)
      this.send({ type: "leave" });
    const peer = this.peer;
    if (leave && this.link?.open) {
      // A final report can span several WebRTC messages. Let the guest finish
      // receiving it even if the host returns to the lobby immediately.
      const wait =
        this.duel?.world.result && !this.finalDelivered ? 15000 : 200;
      window.setTimeout(() => peer?.destroy(), wait);
    } else peer?.destroy();
  }
}
