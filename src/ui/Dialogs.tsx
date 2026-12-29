import { version } from "../../package.json";
import { BookOpen, ChevronRight, Flag, Save, Swords } from "lucide-react";
import type { World } from "../core/types";
import { createWorld } from "../core/world";
import { nextCampaign, settleBattle } from "../systems/growth";
import { Camp } from "./Camp";
import { SaveManager } from "./SaveManager";
import { useUI } from "../store/ui";
import { TrainingLobby } from "./TrainingLobby";
import type { WarEconomy } from "../systems/economy";
import { createTraining, inheritTrainingOpening } from "../systems/training";
import { LongMarchLobby } from "../history/LongMarch";
import { BattleReport } from "./BattleReport";
import { SoundSettings } from "./SoundSettings";
interface Props {
  onTheater: () => void;
  deployRef?: React.Ref<HTMLButtonElement>;
  modal: string;
  world: World;
  onModal: (s: string) => void;
  onReplace: (w: World) => void;
  onUpdate: () => void;
  onMessage: (s: string) => void;
  onPreview?: (account: WarEconomy["accounts"]["sheng"]) => void;
}
export function Dialogs({
  onTheater,
  modal,
  world: w,
  deployRef,
  onModal,
  onReplace,
  onUpdate,
  onMessage,
  onPreview,
}: Props) {
  const ui = useUI();
  const enter = (n: World) => {
    inheritTrainingOpening(w, n);
    onReplace(n);
    onModal(n.longMarch ? "" : "camp");
  };
  const restart = () => {
    if (w.training) {
      enter(
        createTraining(
          w.scenarioId,
          w.training.victory,
          w.map.size,
          w.difficulty,
          w.map.customName ? w.map : undefined,
          w.training.limit / 1440,
        ),
      );
    } else if (w.longMarch && w.economy) {
      onModal("restartMarch");
    } else {
      const n = createWorld(w.scenarioId, 1948, w.map.size);
      n.difficulty = w.difficulty;
      n.phase = n.longMarch ? "battle" : "camp";
      enter(n);
    }
  };
  if (modal === "camp")
    return (
      <Camp
        deployRef={deployRef}
        world={w}
        onPreview={onPreview}
        onChoose={
          w.training && !w.theater ? () => onModal("scenarios") : undefined
        }
        onUpdate={() => {
          const valid = ui.selected.filter((id) =>
            w.armies.some((a) => a.id === id && a.factionId === "sheng"),
          );
          ui.select(
            valid.length
              ? valid
              : w.armies
                  .filter((a) => a.factionId === "sheng")
                  .slice(0, 1)
                  .map((a) => a.id),
          );
          onUpdate();
        }}
        onMessage={onMessage}
        onStart={() => {
          if (w.result) {
            w.phase = "report";
            onModal("report");
            return;
          }
          w.phase = "deployment";
          ui.setPaused(true);
          onModal("");
          onUpdate();
          onMessage("部署阶段：在西侧右键安排军团，点击开始战役出征");
        }}
      />
    );
  if (modal === "save")
    return (
      <SaveManager
        world={w}
        onMessage={onMessage}
        onLoad={(n) => {
          if (w.training && n.training && !w.theater && !n.theater)
            n.identity = w.identity;
          onReplace(n);
          onModal(
            n.phase === "camp" ? "camp" : n.phase === "report" ? "report" : "",
          );
          onMessage("已恢复战役");
        }}
      />
    );
  if (modal === "scenarios") return <TrainingLobby onEnter={enter} />;
  if (modal === "restartMarch")
    return (
      <LongMarchLobby
        onEnter={enter}
        previous={w}
        initialStage={w.longMarch!.stage}
        initialDifficulty={w.difficulty}
      />
    );
  if (modal === "report") {
    settleBattle(w);
    if (w.theater)
      return (
        <BattleReport w={w}>
          <button className="primary-button" onClick={onTheater}>
            结算战果，返回天下图
          </button>
          <button onClick={() => onModal("save")}>保存战果</button>
        </BattleReport>
      );
    return (
      <BattleReport w={w}>
        {!w.training &&
        w.result?.winner === "sheng" &&
        w.scenarioId !== "dongan" &&
        w.scenarioId !== "lm-wuqi" ? (
          <button
            className="primary-button"
            onClick={() => {
              const next = nextCampaign(w);
              onReplace(next);
              onModal(next.longMarch ? "" : "camp");
            }}
          >
            继承军团，下一战 <ChevronRight size={16} />
          </button>
        ) : (
          <button
            className="primary-button"
            onClick={() => onModal("scenarios")}
          >
            {!w.training &&
            w.scenarioId === "dongan" &&
            w.result?.winner === "sheng"
              ? "三战功成，再启山河"
              : "重新选择剧本"}
          </button>
        )}
        <button onClick={restart}>
          {w.training ? "同图重新配置" : "重开本战役"}
        </button>
        <button onClick={() => onModal("save")}>保存战果</button>
      </BattleReport>
    );
  }
  if (modal === "menu")
    return (
      <div className="main-menu">
        <span className="eyebrow">A CHRONICLE OF GENERALS AND LEGACIES</span>
        <div className="menu-seal">
          兵<br />略
        </div>
        <h2>战场训练营</h2>
        <p>
          山川为局，旌旗为子。
          <br />
          将百战之师，书一卷山河。
        </p>
        <div className="menu-actions">
          <button
            className="primary-button"
            onClick={() =>
              onModal(
                w.phase === "camp"
                  ? "camp"
                  : w.phase === "report"
                    ? "report"
                    : "",
              )
            }
          >
            <Swords size={17} />
            {w.tick ? "继续战局" : "进入战场"}
            <ChevronRight size={16} />
          </button>
          <button onClick={() => onModal("scenarios")}>
            <Flag size={16} />
            选择剧本
          </button>
          <button onClick={() => onModal("save")}>
            <Save size={16} />
            存档卷宗
          </button>
          <button onClick={() => onModal("manual")}>
            <BookOpen size={16} />
            战争手册
          </button>
        </div>
        <small className="menu-version">
          V{version} · 战场训练营 · 军团战争
        </small>
      </div>
    );
  return (
    <>
      <span className="eyebrow">战 场　／　音 律</span>
      <h2>战场设置</h2>
      <SoundSettings />
      <p>完整规则请打开战场右侧的战争手册。</p>
      <button className="primary-button" onClick={() => onModal("")}>
        返回战场 <ChevronRight size={16} />
      </button>
    </>
  );
}
