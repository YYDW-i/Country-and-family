import { OnlineLobby } from "./OnlineLobby";
import { version } from "../../package.json";
import { useState } from "react";
import {
  ChevronRight,
  ScrollText,
  Swords,
  Feather,
  Users,
  Tent,
  BookOpen,
  LockKeyhole,
  Settings,
  ArrowLeft,
} from "lucide-react";
import titleArt from "../../assets/shanhe-title.png";
import "./titleScreen.css";
import type { World } from "../core/types";
import { useUI } from "../store/ui";
import { TrainingApp } from "./App";
import { TrainingLobby } from "./TrainingLobby";
import { SaveManager } from "./SaveManager";
import { SoundSettings } from "./SoundSettings";
import { CareerApp } from "../career/ui/CareerApp";

type Screen =
  | "home"
  | "online"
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
    icon: Swords,
    desc: "调兵布阵　·　单机与双人对战",
  },
  {
    id: "free",
    title: "自由模式",
    icon: Feather,
    desc: "读书入仕　·　从军拜将",
  },
  {
    id: "history",
    title: "历史模式",
    icon: ScrollText,
    desc: "历代风云　·　尚未开放",
  },
] as const;
const trainingModes = [
  {
    id: "scenarios",
    title: "单机模式",
    icon: Tent,
    desc: "自选战场　·　红军长征",
  },
  { id: "online", title: "联机模式", icon: Users, desc: "双人对战　·　房间码" },
  { id: "load", title: "读取存档", icon: BookOpen, desc: "继续上次的战役" },
] as const;

function TitleMenu({
  training,
  navigate,
}: {
  training: boolean;
  navigate: (screen: Screen) => void;
}) {
  const choices = training ? trainingModes : modes;
  return (
    <section className="title-menu">
      {training ? (
        <button className="title-return" onClick={() => navigate("home")}>
          <ArrowLeft size={17} /> 返回主菜单
        </button>
      ) : null}
      <div className="title-heading">
        <h1>
          {training ? "战场训练营" : <img src={titleArt} alt="山河兵略" />}
        </h1>
        <span aria-hidden="true">{training ? "演武" : "山河"}</span>
      </div>
      <nav
        key={training ? "training" : "home"}
        aria-label={training ? "训练营" : "游戏模式"}
      >
        {choices.map((m) => (
          <button
            className="title-choice"
            key={m.id}
            aria-label={m.title}
            onClick={() => navigate(m.id)}
          >
            <m.icon size={32} strokeWidth={1.5} />
            <span>
              {m.title}
              <small>{m.desc}</small>
            </span>
            {m.id === "history" ? (
              <LockKeyhole size={17} />
            ) : (
              <ChevronRight size={23} />
            )}
          </button>
        ))}
      </nav>
    </section>
  );
}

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
  const [message, setMessage] = useState("");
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
  if (screen === "online")
    return (
      <OnlineLobby
        back={() => setScreen("training")}
        landscape={<Landscape />}
      />
    );
  if (screen === "free") return <CareerApp onExit={home} />;
  const title = screen === "home" || screen === "training";
  return (
    <main className={`game-frame frame-${screen}`}>
      {title ? (
        <TitleMenu training={screen === "training"} navigate={setScreen} />
      ) : (
        <>
          {screen !== "load" && (
            <>
              <Landscape />
              <div className="frame-grain" />
              <header className="frame-header">
                <span className="frame-emblem">山河</span>
                <span>山河为局 · 百战成略</span>
                <span>离线单机 / 双人联机</span>
              </header>
            </>
          )}
          <section
            className={`frame-panel ${screen === "scenarios" ? "selection-panel" : ""}`}
          >
            {screen !== "scenarios" && (
              <button
                className="frame-back"
                onClick={
                  screen === "load"
                    ? () => {
                        setScreen("training");
                        setMessage("");
                      }
                    : home
                }
              >
                <ArrowLeft size={16} />
                {screen === "load" ? "返回训练营" : "返回主菜单"}
              </button>
            )}
            {screen === "load" ? (
              <SaveManager readOnly onLoad={enter} onMessage={setMessage} />
            ) : screen === "scenarios" ? (
              <TrainingLobby
                onEnter={enter}
                onBack={() => setScreen("training")}
              />
            ) : screen === "settings" ? (
              <>
                <span className="eyebrow">SETTINGS</span>
                <h1>设置</h1>
                <SoundSettings />
                <p>
                  本地运行，无需联网。窗口可调整大小；单机训练中可用空格暂停。
                </p>
              </>
            ) : (
              <>
                <span className="eyebrow">A CHAPTER YET TO BE WRITTEN</span>
                <div className="planned-seal">待启</div>
                <h1>历史模式 · 待开发</h1>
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
        </>
      )}
      {screen !== "load" && (
        <footer className="frame-footer">
          <button onClick={() => setScreen("settings")}>
            <Settings size={17} /> 设置
          </button>
          <span>V{version}</span>
        </footer>
      )}
      {message && (
        <div role="status" className="toast" onClick={() => setMessage("")}>
          {message}
        </div>
      )}
    </main>
  );
}
