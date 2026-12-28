import { PlayerCenter } from "./PlayerCenter";
import { Passage } from "./Passage";
import { currentPlayer, logout } from "../persistence/player";
import { WorldLobby } from "../kingdoms/WorldLobby";
import { storeRealm } from "../kingdoms/archives";
import { finishCampaignBattle, type Realm } from "../kingdoms/realm";
import { OnlineLobby } from "./OnlineLobby";
import { version } from "../../package.json";
import { useState } from "react";
import {
  ChevronRight,
  ScrollText,
  Map as WorldMap,
  Swords,
  Feather,
  Users,
  Tent,
  BookOpen,
  LockKeyhole,
  Settings,
  LogOut,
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
  | "world"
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
    desc: "单机对阵　·　联机　·　三国争霸",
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
  {
    id: "world",
    title: "世界模式",
    icon: WorldMap,
    desc: "三国争霸　·　出兵与结盟",
  },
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

export function App() {
  const [screen, setScreen] = useState<Screen>("home"),
    [session, setSession] = useState<World | null>(null);
  const [realm, setRealm] = useState<Realm | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);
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
        onExit={(current) => {
          useUI.getState().setPaused(true);
          setSession(null);
          setMessage("");
          if (current.theater) {
            const next = current.result
              ? finishCampaignBattle(current)
              : current.theater.realm;
            setSaveFailed(!!current.result && !storeRealm(next));
            setRealm(next);
            setScreen("world");
          } else setScreen("home");
        }}
      />
    );
  const home = () => {
    setScreen("home");
    setMessage("");
  };
  if (screen === "online")
    return <OnlineLobby back={() => setScreen("training")} />;
  if (screen === "world")
    return (
      <>
        <Passage scene="world" />
        <WorldLobby
          initial={realm}
          saveFailed={saveFailed}
          back={() => {
            setRealm(null);
            setSaveFailed(false);
            setScreen("training");
          }}
          enter={enter}
        />
      </>
    );
  if (screen === "free")
    return (
      <>
        <Passage scene="free" />
        <CareerApp onExit={home} />
      </>
    );
  const title = screen === "home" || screen === "training";
  return (
    <main className={`game-frame frame-${screen}`}>
      {screen === "home" && currentPlayer() && (
        <PlayerCenter store={currentPlayer()!} />
      )}
      {title ? (
        <TitleMenu training={screen === "training"} navigate={setScreen} />
      ) : (
        <>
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
                <h1>
                  设置<span>音律</span>
                </h1>
                <SoundSettings />
                <p>选择「随场景切换」，开战时从《荷塘》转入《龙舞》。</p>
              </>
            ) : (
              <>
                <div className="planned-seal">待启</div>
                <h1 aria-label="历史模式 · 待开发">历史模式</h1>
                <p className="frame-note">列朝往事，尚待开卷。</p>
                <p>
                  想先在史实战场上推演一局？
                  <br />
                  从瑞金启程，沿中央红军的路线走完十三章长征。
                </p>
                <button
                  className="primary-button"
                  onClick={() => setScreen("scenarios")}
                >
                  前往剧本选择 <ChevronRight size={18} />
                </button>
              </>
            )}
          </section>
        </>
      )}
      {title && (
        <footer className="frame-footer">
          <button onClick={() => setScreen("settings")}>
            <Settings size={17} /> 设置
          </button>
          {screen === "home" && (
            <button onClick={() => void logout()}>
              <LogOut size={17} /> 退出登录
            </button>
          )}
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
