import { useState, useRef, useEffect, type ReactNode } from "react";
import {
  ArrowLeft,
  Copy,
  Radio,
  Castle,
  LogIn,
  Hourglass,
  Swords,
} from "lucide-react";
import { version } from "../../package.json";
import { TrainingLobby } from "./TrainingLobby";
import { BattleDesk } from "./App";
import { MapPreview } from "./MapStudio";
import { useUI } from "../store/ui";
import type { World } from "../core/types";
import { Match, validRoom, type OnlineGame } from "../online/match";
import scenarios from "../../data/scenarios.json";
import "./online.css";
export function OnlineLobby({
  back,
  landscape,
}: {
  back: () => void;
  landscape: ReactNode;
}) {
  const [picking, pick] = useState(false);
  const [code, edit] = useState("");
  const [copied, copy] = useState("");
  const [room, setRoom] = useState<{
    game?: OnlineGame;
    code?: string;
    status?: string;
    error?: string;
  }>({});
  const connection = useRef<Match | null>(null);
  const board = useRef<World | null>(null);
  const active = useRef(false);
  function reset() {
    connection.current?.close();
    connection.current = null;
    if (active.current) {
      useUI.getState().resetOrders();
      useUI.setState({ paused: true, selected: [], layer: "standard" });
      active.current = false;
    }
  }
  useEffect(() => () => reset(), []);
  function cancel() {
    reset();
    board.current = null;
    pick(false);
    setRoom({});
    copy("");
  }
  function connect(w?: World) {
    cancel();
    board.current = w ?? null;
    const conn = new Match((next) => {
      if (next.game && !active.current) {
        active.current = true;
        useUI.getState().resetOrders();
        useUI.setState({
          selected: [next.game.world.armies[0].id],
          paused: false,
          layer: "standard",
        });
      }
      if (next.error) reset();
      setRoom(next);
    });
    connection.current = conn;
    try {
      if (w) conn.host(w);
      else conn.join(code);
    } catch {
      reset();
      setRoom({ error: "无法启动 WebRTC，请检查客户端和网络。" });
    }
  }
  if (room.game)
    return (
      <BattleDesk
        initialWorld={room.game.world}
        online={room.game}
        onExit={cancel}
      />
    );
  const w = board.current;
  return (
    <main
      className={
        "game-frame frame-online " + (picking ? "frame-scenarios" : "")
      }
    >
      {landscape}
      <div className="frame-grain" />
      <header className="frame-header">
        <span className="frame-emblem">山河</span>
        <span>战场训练营 · 联机模式</span>
        <span>V{version}</span>
      </header>
      {picking ? (
        <section className="frame-panel selection-panel">
          <TrainingLobby
            multiplayer
            onEnter={connect}
            onBack={() => pick(false)}
          />
        </section>
      ) : (
        <section className="frame-panel duel-lobby">
          <button className="frame-back" onClick={room.status ? cancel : back}>
            <ArrowLeft size={18} />
            {room.status ? "返回联机大厅" : "返回训练营"}
          </button>
          <span className="eyebrow">SHANHE · ONLINE DUEL</span>
          <h1>{room.status ? "会师令" : "联机模式"}</h1>
          {room.status ? (
            <div className="duel-wait">
              {w && (
                <div>
                  <MapPreview map={w.map} />
                  <h2>
                    {w.map.customName ??
                      scenarios.find((s) => s.id === w.scenarioId)?.name}
                  </h2>
                  <span>
                    {w.map.size} × {w.map.size} · {w.training!.limit / 1440} 日
                    ·{" "}
                    {
                      { capture: "攻占", defend: "死守", annihilate: "全歼" }[
                        w.training!.victory
                      ]
                    }
                  </span>
                </div>
              )}
              <div>
                {room.code && (
                  <>
                    <span>将房间码发给朋友</span>
                    <output aria-label="房间码">{room.code}</output>
                    <button
                      className="copy-code"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(room.code!);
                          copy("已复制");
                        } catch {
                          copy("请选中房间码复制");
                        }
                      }}
                    >
                      <Copy size={16} />
                      {copied || "复制房间码"}
                    </button>
                  </>
                )}
                <p role="status">
                  <Radio size={18} />
                  {room.status}
                </p>
                {room.code && <small>房间保留 10 分钟，仅限一位对手。</small>}
                <button className="leave-room" onClick={cancel}>
                  {room.code ? "关闭房间" : "取消连接"}
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="duel-choices">
                <div>
                  <Castle size={29} />
                  <h2>主持战局</h2>
                  <p>选择剧本与地图，生成六位房间码。你将指挥西军。</p>
                  <button className="primary-button" onClick={() => pick(true)}>
                    创建房间
                  </button>
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (validRoom(code)) connect();
                  }}
                >
                  <LogIn size={29} />
                  <h2>应邀出战</h2>
                  <label>
                    输入房主分享的六位房间码
                    <input
                      autoComplete="off"
                      inputMode="numeric"
                      placeholder="000000"
                      aria-label="六位房间码"
                      value={code}
                      onChange={(e) =>
                        edit(e.target.value.replace(/[^0-9]/g, "").slice(0, 6))
                      }
                    />
                  </label>
                  <button
                    className="primary-button"
                    disabled={!validRoom(code)}
                  >
                    加入房间
                  </button>
                </form>
              </div>
              {room.error && <p role="alert">{room.error}</p>}
            </>
          )}
          <div className="duel-tips">
            <span>
              <Hourglass size={17} />
              60 秒部署
            </span>
            <span>
              <Swords size={18} />
              双方就绪即可开战
            </span>
            <span>固定 2× · 无暂停</span>
          </div>
          <small className="duel-privacy">
            PeerJS Cloud 负责匹配，战况通过 WebRTC
            传输。仅与信任的朋友分享房间码，直连可能向对方显示网络地址。退出或断线会结束本局。
          </small>
        </section>
      )}
    </main>
  );
}
