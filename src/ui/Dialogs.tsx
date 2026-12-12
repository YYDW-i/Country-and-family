import { useState } from "react";
import {
  BookOpen,
  ChevronRight,
  Flag,
  Save,
  Settings,
  Shield,
  Swords,
  Tent,
} from "lucide-react";
import type { World } from "../core/types";
import { createWorld, strength, veterans } from "../core/world";
import { nextCampaign, settleBattle } from "../systems/growth";
import { Camp } from "./Camp";
import { SaveManager } from "./SaveManager";
import { useUI } from "../store/ui";
import scenarios from "../../data/scenarios.json";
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
  const [difficulty, setDifficulty] = useState<World["difficulty"]>("normal"),
    [sound, setSound] = useState(soundEnabled());
  const ui = useUI();
  const [mapSize, setMapSize] = useState(256);
  const fresh = (id: string) => {
    const n = createWorld(id, 1948, mapSize);
    n.difficulty = difficulty;
    n.phase = n.longMarch ? "battle" : "camp";
    onReplace(n);
    onModal(n.longMarch ? "" : "camp");
  };
  if (modal === "camp")
    return (
      <Camp
        world={w}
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
  if (modal === "scenarios")
    return (
      <>
        <span className="eyebrow">THREE CAMPAIGNS · ONE LEGACY</span>
        <h2>选择战役</h2>
        <p>三战山河，军魂相承。亦可独立出征。</p>
        <label className="field difficulty-field">
          战役难度
          <select
            aria-label="战役难度"
            value={difficulty}
            onChange={(e) =>
              setDifficulty(e.target.value as World["difficulty"])
            }
          >
            <option value="easy">初阵 · 从容筹谋</option>
            <option value="normal">争锋 · 势均力敌</option>
            <option value="hard">名将 · 步步为营</option>
          </select>
        </label>
        <label className="field">
          战场规模
          <select
            aria-label="战场规模"
            value={mapSize}
            onChange={(e) => setMapSize(Number(e.target.value))}
          >
            <option value={256}>256 × 256 · 运动战大地图（面积4倍）</option>
            <option value={128}>128 × 128 · 原版战场</option>
          </select>
        </label>
        <div className="scenario-list">
          {scenarios.map((s, i) => (
            <button key={s.id} onClick={() => fresh(s.id)}>
              <span className="scenario-number">0{i + 1}</span>
              <div>
                <small>
                  {s.chapter} · {s.kind === "defend" ? "限时防守" : "目标占领"}{" "}
                  · {s.armyCount}支军团
                </small>
                <h3>{s.name}</h3>
                <p>{s.brief}</p>
              </div>
              <ChevronRight size={20} />
            </button>
          ))}
        </div>
      </>
    );
  if (modal === "report") {
    settleBattle(w);
    return (
      <>
        <span className="eyebrow">AFTER ACTION REPORT</span>
        <h2>{w.result?.winner === "sheng" ? "山河告捷" : "整军再战"}</h2>
        <p>{w.result?.reason}</p>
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
          {w.result?.winner === "sheng" &&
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
              {w.scenarioId === "dongan" && w.result?.winner === "sheng"
                ? "三战功成，再启山河"
                : "重新选择战役"}
            </button>
          )}
          <button onClick={() => fresh(w.scenarioId)}>重开本战役</button>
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
            选择战役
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
        <small className="menu-version">V2.1 · 战场训练营 · 军团战争</small>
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
