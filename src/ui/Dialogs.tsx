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
  const fresh = (id: string) => {
    const n = createWorld(id);
    n.difficulty = difficulty;
    n.phase = "camp";
    onReplace(n);
    onModal("camp");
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
          {w.result?.winner === "sheng" && w.scenarioId !== "dongan" ? (
            <button
              className="primary-button"
              onClick={() => {
                onReplace(nextCampaign(w));
                onModal("camp");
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
          <button onClick={() => onModal("help")}>
            <BookOpen size={16} />
            行军指南
          </button>
        </div>
        <small className="menu-version">V1.3 · 战场训练营 · 军团战争</small>
      </div>
    );
  return (
    <>
      <span className="eyebrow">THE COMMANDER'S HANDBOOK</span>
      <h2>行军指南</h2>
      <p>审势，知地，惜卒，而后战。</p>
      <div className="tactics-guide">
        <b>明确的战术加成</b>
        <p>
          攻击敌军侧翼：伤害 +12%；攻击后背：伤害
          +25%。兵阵旁的三角箭头表示面向。
        </p>
        <p>
          步兵点击防御组成方阵：防御
          ×1.50（所受伤害约减少33%）；弓弩与骑兵防守为 ×1.15。
        </p>
        <p>
          骑兵选择冲锋再点击敌军：距离至少7格，蓄势3秒、实际助跑4格，接敌冲击伤害
          ×1.60，持续3秒，消耗15体力并冷却60秒。时间均按1×速度计，暂停不蓄力；大角度转向会重置助跑。
        </p>
        <p>
          兵力数字与兵力条置于头顶：大晟青色、北朔朱色；旧报半透明，未知兵力显示不明。
        </p>
      </div>
      <div className="guide-grid">
        <p>
          <b>选择与编组</b>左键选择，Shift 叠加，Shift拖框多选；Ctrl +
          数字保存编组，数字键选取。
        </p>
        <p>
          <b>行军与战斗</b>
          双方遇到可见敌军会自动进攻并追击，冲锋后继续接战；防御仅原地还击，不追击撤退的敌人。也可指定进攻目标；右键地面行军，Shift追加路径。
        </p>
        <p>
          <b>镜头与时间</b>
          空地左拖、中键或右键拖动平移，滚轮缩放；空格暂停，F1–F4
          切换视图。暂停可以布置军令。
        </p>
        <p>
          <b>目标与后勤</b>
          城池需持续占领3小时；守关战坚持10日。敌军控制区切断补给，携带粮耗尽会减员。
        </p>
        <p>
          <b>情报与兵种</b>
          灰色标记为最后已知情报，位置不再实时更新。枪步正面固守，弓弩远程支援，骑兵机动迂回。
        </p>
        <p>
          <b>自由军营</b>
          军营直接配置兵种、人数、老兵比例与训练度，不消耗资源，无需训练等待。未修改军团保留经验与战史。
        </p>
        <p>
          <b>战中分合</b>
          左侧选择一军分离，前队保留军令、后队撤退；Shift选两支同兵种军团，6格内可合并。窗口暂停，确认后仍暂停；取消恢复原时间状态。合并属性按人数加权平均，交战军令优先保留。
        </p>
      </div>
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
      <button className="primary-button" onClick={() => onModal("")}>
        返回战场 <ChevronRight size={16} />
      </button>
    </>
  );
}
