import { useState } from "react";
import {
  ChevronRight,
  Flag,
  ScrollText,
  Crown,
  Settings,
  ArrowLeft,
} from "lucide-react";
import type { World } from "../core/types";
import { createWorld } from "../core/world";
import { useUI } from "../store/ui";
import { TrainingApp } from "./App";
import { Dialogs } from "./Dialogs";
import { SaveManager } from "./SaveManager";
import { setSoundEnabled, soundEnabled } from "./audio";
import { LongMarchLobby } from "../history/LongMarch";
import { CareerApp } from "../career/ui/CareerApp";

type Screen =
  | "march"
  | "home"
  | "training"
  | "scenarios"
  | "load"
  | "history"
  | "free"
  | "settings";
const modes = [
  {
    id: "training",
    title: "战场训练营",
    sub: "THE ART OF COMMAND",
    seal: "兵",
    icon: Flag,
    desc: "研习兵法，整备军团。于三方战场演练攻守，在一场场征战中传承军魂。",
    state: "可进入",
  },
  {
    id: "history",
    title: "历史模式",
    sub: "A DYNASTY TO REMEMBER",
    seal: "史",
    icon: ScrollText,
    desc: "循时代之脉，执王朝之舵。在历史背景、剧情与阶段目标中，书写王朝篇章。",
    state: "待开发",
  },
  {
    id: "free",
    title: "自由模式",
    sub: "A WORLD OF YOUR OWN",
    seal: "国",
    icon: Crown,
    desc: "山河辽阔，由你落笔。不拘预设剧情与发展路线，探索自己的治国与征战之路。",
    state: "生涯初启",
  },
] as const;

function Landscape() {
  return (
    <svg
      className="menu-landscape"
      viewBox="0 0 1600 850"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="mist" x2="0" y2="1">
          <stop stopColor="#577a78" stopOpacity=".1" />
          <stop offset="1" stopColor="#071a1b" />
        </linearGradient>
        <radialGradient id="sun">
          <stop stopColor="#dfc48a" stopOpacity=".27" />
          <stop offset="1" stopColor="#dfc48a" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="1090" cy="240" r="235" fill="url(#sun)" />
      <path
        d="M0 450 140 255 230 330 395 170 520 350 650 250 815 425 1030 195 1180 290 1310 160 1510 410 1600 310V850H0Z"
        fill="#314a49"
        opacity=".42"
      />
      <path
        d="M0 580 170 410 330 510 505 370 680 540 865 425 1050 555 1245 370 1440 495 1600 425V850H0Z"
        fill="#203c3a"
        opacity=".65"
      />
      <path
        d="M0 680Q250 510 490 675T1040 620T1600 605V850H0Z"
        fill="url(#mist)"
      />
      <path
        d="M1090 480Q650 610 950 690T500 850"
        fill="none"
        stroke="#aabb9e"
        strokeWidth="15"
        opacity=".06"
      />
      {Array.from({ length: 25 }, (_, i) => (
        <g
          key={i}
          transform={`translate(${70 + i * 61},${765 + (i % 3) * 12})`}
          fill="#020e10"
          opacity=".65"
        >
          <path d="M-5 0-7 22-4 37H0L2 22 5 37H9L6 0Z" />
          <circle cy="-7" r="6" />
          <path d="M5-2 11-13 13-12 10 10H5Z" />
          <path d="M18-48V35H20V-48L18-55Z" />
          {i % 4 === 0 && <path d="M20-47 51-43 43-31 20-32Z" fill="#596454" />}
        </g>
      ))}
    </svg>
  );
}

export function App() {
  const [screen, setScreen] = useState<Screen>("home"),
    [session, setSession] = useState<World | null>(null);
  const [message, setMessage] = useState(""),
    [sound, setSound] = useState(soundEnabled);
  const [preview] = useState(() => createWorld());
  const enter = (w: World) => {
    const ui = useUI.getState();
    ui.resetOrders();
    ui.setPaused(true);
    ui.select(
      w.armies
        .filter((a) => a.factionId === "sheng")
        .slice(0, 1)
        .map((a) => a.id),
    );
    setMessage("");
    setSession(w);
  };
  if (session)
    return (
      <TrainingApp
        initialWorld={session}
        onExit={() => {
          useUI.getState().setPaused(true);
          setSession(null);
          setScreen("home");
          setMessage("");
        }}
      />
    );
  const home = () => {
    setScreen("home");
    setMessage("");
  };
  if (screen === "free") return <CareerApp onExit={home} />;
  return (
    <main className={`game-frame frame-${screen}`}>
      <Landscape />
      <div className="frame-grain" />
      <header className="frame-header">
        <span className="frame-emblem">山河</span>
        <span>山河为局 · 百战成略</span>
        <span>本地单机 / 离线可玩</span>
      </header>
      {screen === "home" ? (
        <section className="home-content">
          <div className="home-title">
            <span className="eyebrow">SHANHE · THE ART OF WAR</span>
            <h1>山河兵略</h1>
            <p>观山河之势，谋百战之略。</p>
          </div>
          <div className="mode-cards">
            {modes.map((m) => (
              <button
                key={m.id}
                aria-label={m.title}
                className={`mode-card ${m.id !== "history" ? "available" : "planned"}`}
                onClick={() => setScreen(m.id)}
              >
                <div className="mode-card-top">
                  <span>0{modes.indexOf(m) + 1}</span>
                  <span className="mode-state">{m.state}</span>
                </div>
                <div className="mode-art">
                  <span>{m.seal}</span>
                  <m.icon strokeWidth={1} size={66} />
                </div>
                <small>{m.sub}</small>
                <h2>{m.title}</h2>
                <p>{m.desc}</p>
                <div className="mode-card-bottom">
                  {m.id === "training"
                    ? "步入演武场"
                    : m.id === "free"
                      ? "开启一世生涯"
                      : "静候新篇"}
                  <ChevronRight size={18} />
                </div>
              </button>
            ))}
          </div>
        </section>
      ) : (
        <section
          className={`frame-panel ${screen === "scenarios" || screen === "march" ? "selection-panel" : ""}`}
        >
          <button
            className="frame-back"
            onClick={
              screen === "scenarios" || screen === "load" || screen === "march"
                ? () => {
                    setScreen("training");
                    setMessage("");
                  }
                : home
            }
          >
            <ArrowLeft size={16} />
            {screen === "scenarios" || screen === "load" || screen === "march"
              ? "返回训练营"
              : "返回主菜单"}
          </button>
          {screen === "training" ? (
            <>
              <span className="eyebrow">THE TRAINING GROUND</span>
              <h1>战场训练营</h1>
              <p>
                卸下王朝之责，专注一场战争。自由整军，演练攻守，延续百战之师。
              </p>
              <div className="training-entry-actions">
                <button
                  className="primary-button"
                  onClick={() => setScreen("scenarios")}
                >
                  开始新训练
                  <ChevronRight size={18} />
                </button>
                <button onClick={() => setScreen("load")}>读取存档</button>
                <button
                  className="march-entry"
                  onClick={() => setScreen("march")}
                >
                  红军长征 · 大地图历史战役
                </button>
              </div>
              <small className="frame-note">
                三张战场 · 六类兵种 · 独立战役与军团继承
                <br />
                训练营的战绩、成长与资源独立保存。
              </small>
            </>
          ) : screen === "march" ? (
            <LongMarchLobby onEnter={enter} />
          ) : screen === "load" ? (
            <SaveManager readOnly onLoad={enter} onMessage={setMessage} />
          ) : screen === "scenarios" ? (
            <Dialogs
              modal="scenarios"
              world={preview}
              onModal={() => {}}
              onReplace={enter}
              onUpdate={() => {}}
              onMessage={setMessage}
            />
          ) : screen === "settings" ? (
            <>
              <span className="eyebrow">SETTINGS</span>
              <h1>设置</h1>
              <label className="sound-setting">
                <input
                  type="checkbox"
                  checked={sound}
                  onChange={(e) => {
                    setSound(e.target.checked);
                    setSoundEnabled(e.target.checked);
                  }}
                />
                开启军令鼓音
              </label>
              <p>本地运行，无需联网。窗口可调整大小；训练中可用空格暂停。</p>
            </>
          ) : (
            <>
              <span className="eyebrow">A CHAPTER YET TO BE WRITTEN</span>
              <div className="planned-seal">待启</div>
              <h1>{screen === "history" ? "历史模式" : "自由模式"} · 待开发</h1>
              <p>{modes.find((m) => m.id === screen)?.desc}</p>
              <p className="frame-note">
                这一篇章尚未开放。当前可前往战场训练营体验完整战争玩法。
              </p>
              <button className="primary-button" onClick={home}>
                返回总主菜单
                <ChevronRight size={18} />
              </button>
            </>
          )}
        </section>
      )}
      <footer className="frame-footer">
        <span>
          V2.1.1 <i /> 一代山河，出将入相
        </span>
        <button onClick={() => setScreen("settings")}>
          <Settings size={15} />
          设置
        </button>
        <span>退出请关闭游戏窗口</span>
      </footer>
      {message && (
        <div role="status" className="toast" onClick={() => setMessage("")}>
          {message}
        </div>
      )}
    </main>
  );
}
