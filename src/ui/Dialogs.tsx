import { version } from "../../package.json";
import { useState } from "react";
import { BookOpen, ChevronRight, Flag, Save, Swords } from "lucide-react";
import type { World } from "../core/types";
import { createWorld, strength, veterans } from "../core/world";
import { nextCampaign, settleBattle } from "../systems/growth";
import { Camp } from "./Camp";
import { SaveManager } from "./SaveManager";
import { useUI } from "../store/ui";
import { TrainingLobby } from "./TrainingLobby";
import { createTraining, trainingMission } from "../systems/training";
import { LongMarchLobby } from "../history/LongMarch";
import units from "../../data/units.json";
import { setSoundEnabled, soundEnabled } from "./audio";
interface Props {
  modal: string;
  world: World;
  onModal: (s: string) => void;
  onReplace: (w: World) => void;
  onUpdate: () => void;
  onMessage: (s: string) => void;
}
export function Dialogs({
  modal,
  world: w,
  onModal,
  onReplace,
  onUpdate,
  onMessage,
}: Props) {
  const [sound, setSound] = useState(soundEnabled());
  const ui = useUI();
  const enter = (n: World) => {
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
        world={w}
        onChoose={w.training ? () => onModal("scenarios") : undefined}
        onUpdate={onUpdate}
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
          onMessage("部署阶段：在西岸右键安排军团，点击开始战役出征");
        }}
      />
    );
  if (modal === "save")
    return (
      <SaveManager
        world={w}
        onMessage={onMessage}
        onLoad={(n) => {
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
        initialStage={w.longMarch!.stage}
        initialDifficulty={w.difficulty}
      />
    );
  if (modal === "report") {
    settleBattle(w);
    return (
      <>
        <span className="eyebrow">AFTER ACTION REPORT</span>
        <h2>{w.result?.winner === "sheng" ? "山河告捷" : "整军再战"}</h2>
        <p>
          {w.training && `${trainingMission(w).name} · `}
          {w.result?.reason}
        </p>
        <div className="report-summary">
          <span>
            鏖战 <b>{(w.tick / 1440).toFixed(1)} 日</b>
          </span>
          <span>
            幸存兵员{" "}
            <b>
              {w.armies
                .filter((a) => a.factionId === "sheng")
                .reduce((n, a) => n + strength(a), 0)
                .toLocaleString()}
            </b>
          </span>
          <span>
            军团保存{" "}
            <b>
              {
                w.armies.filter(
                  (a) => a.factionId === "sheng" && strength(a) > 0,
                ).length
              }
            </b>
          </span>
        </div>
        <div className="report-table">
          <div>
            <b>军团</b>
            <b>幸存 / 战损</b>
            <b>老兵</b>
            <b>实战记录</b>
          </div>
          {w.armies
            .filter((a) => a.factionId === "sheng")
            .map((a) => (
              <div key={a.id}>
                <span>{a.name}</span>
                <span>
                  {strength(a)} / {Math.max(0, a.initialStrength - strength(a))}
                </span>
                <span>
                  {Math.round((veterans(a) / Math.max(1, strength(a))) * 100)}%
                </span>
                <span>
                  {a.cohorts.some((c) => c.engagement > 0)
                    ? "经验已结算"
                    : "未参战"}
                </span>
              </div>
            ))}
        </div>
        <details className="archives">
          <summary>分组战损与经验明细</summary>
          {w.armies
            .filter((a) => a.factionId === "sheng")
            .map((a) => (
              <div key={a.id}>
                <b>{a.name}</b>
                {a.history.at(-1)?.groups?.map((c) => (
                  <p key={c.id}>
                    {units[c.troopType].name} · 幸存{c.survivors} · 战损
                    {c.losses} · 经验{c.experienceBefore.toFixed(1)} →{" "}
                    {c.experienceAfter.toFixed(1)} · 训练{c.training.toFixed(1)}
                  </p>
                ))}
              </div>
            ))}
        </details>
        <p className="report-note">
          存活参战兵员获得经验；分组战损与成长已写入军团档案。此战结算只会执行一次。
        </p>
        <div className="inline-actions">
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
        </div>
      </>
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
      <span className="eyebrow">SETTINGS</span>
      <h2>设置</h2>
      <label className="sound-setting">
        <input
          type="checkbox"
          checked={sound}
          onChange={(e) => {
            setSound(e.target.checked);
            setSoundEnabled(e.target.checked);
          }}
        />
        开启军令鼓音 <small>声音在操作后启用，可随时关闭</small>
      </label>
      <p>完整规则请打开战场右侧的战争手册。</p>
      <button className="primary-button" onClick={() => onModal("")}>
        返回战场 <ChevronRight size={16} />
      </button>
    </>
  );
}
