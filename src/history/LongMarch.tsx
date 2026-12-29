import { useState } from "react";
import { ArrowRight, Flag, Map, BookOpen } from "lucide-react";
import type { World } from "../core/types";
import { createWorld } from "../core/world";
import { longMarchStages, marchScenarioId, marchStage } from "./catalog";
import { FormationPicker } from "../ui/FormationPicker";
import { arrangeFormations, refreshMuster } from "../systems/formations";
import { marchProgress, prepareMarch, roster } from "./campaign";
import { marchEnemyBriefing } from "./enemyDeployment";
import { configureOpening } from "../systems/economy";
import { trainingMission } from "../systems/training";
import { fortified } from "../systems/structures";
import {
  fundsDraft,
  fundsError,
  readFunds,
  readRations,
  TrainingFunds,
} from "../ui/TrainingFunds";
export function LongMarchLobby({
  onEnter,
  initialStage = 0,
  initialDifficulty = "normal",
  previous,
}: {
  onEnter: (w: World) => void;
  initialStage?: number;
  initialDifficulty?: World["difficulty"];
  previous?: World;
}) {
  const [index, setIndex] = useState(initialStage),
    [difficulty, setDifficulty] =
      useState<World["difficulty"]>(initialDifficulty);
  const s = longMarchStages[index];
  const [counts, editCounts] = useState<Record<string, number>>({});
  const [failure, problem] = useState("");
  const count = counts[s.id] ?? roster(s).length;
  const [funds, setFunds] = useState(() => fundsDraft(previous));
  const [limit, setLimit] = useState(
    String((previous?.longMarch?.limit ?? 43200) / 1440),
  );
  const days = Number(limit);
  const valid = Number.isInteger(days) && days >= 1 && days <= 365;
  const accounts = readFunds(funds);
  const point = (lon: number, lat: number) =>
    `${60 + (lon - 101) * 39},${430 - (lat - 25) * 29}`;
  return (
    <div className="long-march-lobby">
      <span className="eyebrow">THE LONG MARCH · 1934—1935</span>
      <h1>长路如铁</h1>
      <p>中央红军长征 · 史实路线与建制 · 13 章连续剧情</p>
      <div className="march-atlas">
        <svg
          viewBox="0 0 700 485"
          aria-label="中央红军长征路线示意图"
          role="img"
        >
          <defs>
            <linearGradient id="march-paper" x2="1" y2="1">
              <stop stopColor="#d9cda7" />
              <stop offset="1" stopColor="#8f9e83" />
            </linearGradient>
          </defs>
          <rect width="700" height="485" rx="8" fill="url(#march-paper)" />
          {[70, 150, 230, 310, 390].map((v, i) => (
            <path
              key={v}
              d={`M0 ${v} Q130 ${v - 65} 280 ${v + 15} T700 ${v - 20}`}
              fill="none"
              stroke="#53664c"
              strokeOpacity=".15"
              strokeWidth={20 + i * 7}
            />
          ))}
          <path
            d={`M${longMarchStages.map((p) => point(p.lon, p.lat)).join(" L")}`}
            fill="none"
            stroke="#954538"
            strokeWidth="3"
            strokeDasharray="6 4"
          />
          {longMarchStages.map((p, i) => (
            <g key={p.id} transform={`translate(${point(p.lon, p.lat)})`}>
              <circle
                r={i === index ? 9 : 4}
                fill={i === index ? "#863c31" : "#42554c"}
              />
              {[0, 1, 2, 7, 8, 10, 11, 12].includes(i) && (
                <text
                  x={i === 8 ? -70 : 12}
                  y={i % 2 ? -8 : 14}
                  fontSize="13"
                  fill="#253c32"
                >
                  {p.region.split(" · ").at(-1)}
                </text>
              )}
            </g>
          ))}
          <text x="28" y="35" fontSize="24" fill="#344e42" fontFamily="serif">
            山河万里 · 兵贵机动
          </text>
          <text x="28" y="465" fontSize="12" fill="#3d5144">
            经纬位置简化示意 · 非等比例军事地图
          </text>
        </svg>
        <article className="march-brief">
          <small>
            {String(index + 1).padStart(2, "0")} / 13 · {s.date}
          </small>
          <h2>{s.name}</h2>
          <p>{s.brief}</p>
          <blockquote>{s.lesson}</blockquote>
          <p className="march-units">{s.units}</p>
          <a href={s.source} target="_blank" rel="noreferrer">
            核对史实来源 ↗
          </a>
          <div className="march-settings">
            <label>
              战役难度
              <select
                aria-label="长征难度"
                value={difficulty}
                onChange={(e) =>
                  setDifficulty(e.target.value as World["difficulty"])
                }
              >
                <option value="easy">从容推演</option>
                <option value="normal">标准挑战</option>
                <option value="hard">艰难转移</option>
              </select>
            </label>
            <label>
              每章时限
              <input
                aria-label="每章时限"
                type="number"
                min={1}
                max={365}
                step={1}
                value={limit}
                aria-invalid={!valid}
                onChange={(ev) => setLimit(ev.target.value)}
              />
              天
            </label>
          </div>
        </article>
      </div>
      <div className="versus-count">
        我方出战
        <FormationPicker
          min={s.id === "jinsha" ? 2 : 1}
          count={count}
          onChange={(v) => {
            editCounts({ ...counts, [s.id]: v });
            problem("");
          }}
        />
        <small>保留原部队兵源和护送任务，异地集结的部队分开编组。</small>
        {failure && <span role="alert">{failure}</span>}
      </div>
      <TrainingFunds draft={funds} onChange={setFunds} historical />
      <div className="march-launch">
        {!valid ? (
          <p role="alert">每章时限须为 1 至 365 整日。</p>
        ) : accounts ? (
          <p>
            按 {count} 支军团进入部署。每章 {days} 天，每时我方 +
            {accounts.sheng.income} 钱、敌方 +{accounts.shuo.income}{" "}
            钱。军费与粮制随章继承。
            {funds.recruitment === "routed" && "未收拢的溃兵留在本章。"}
          </p>
        ) : (
          <p role="alert">{fundsError}</p>
        )}
        <button
          className="primary-button"
          disabled={!accounts || !valid}
          onClick={() => {
            if (!accounts || !valid) return;
            const w = createWorld(marchScenarioId(s));
            w.difficulty = difficulty;
            configureOpening(
              w,
              accounts,
              readRations(funds)!,
              funds.recruitment,
            );
            prepareMarch(w, days);
            try {
              arrangeFormations(w, "sheng", count);
              refreshMuster(w);
            } catch (error) {
              problem((error as Error).message);
              return;
            }
            onEnter(w);
          }}
        >
          {index === 0 ? "从瑞金启程" : "从本章演练"}
          <ArrowRight size={16} />
        </button>
      </div>
      <nav className="march-chapters" aria-label="长征章节">
        {longMarchStages.map((s, i) => (
          <button
            key={s.id}
            className={index === i ? "active" : ""}
            aria-pressed={index === i}
            onClick={() => {
              setIndex(i);
              problem("");
            }}
          >
            <span>{String(i + 1).padStart(2, "0")}</span>
            <b>{s.name}</b>
            <small>{s.date}</small>
          </button>
        ))}
      </nav>
      <p className="march-boundary">
        384×384战术地图，面积为原战场9倍。史实日期、路线和建制有据可查；可指挥人数、地形距离、兵种攻防与玩家战果均为模拟。不是1936年三大主力会师的全路线复刻。
      </p>
    </div>
  );
}
export function MarchBriefing({
  world: w,
  onClose,
}: {
  world: World;
  onClose: () => void;
}) {
  const s = marchStage(w.scenarioId)!,
    p = marchProgress(w);
  return (
    <div className="march-brief">
      <span className="eyebrow">CAMPAIGN ORDERS · HISTORICAL CONTEXT</span>
      <h2>{s.name}</h2>
      <small>
        {s.date} · {s.region}
      </small>
      <p>{s.brief}</p>
      <blockquote>{s.lesson}</blockquote>
      <h3>本章作战目标</h3>
      <p>{p.text}</p>
      <p>
        本章时限 {trainingMission(w).limit / 1440} 天。
        {w.economy && "每时收入 " + w.economy.accounts.sheng.income + " 钱。"}
        {w.economy?.recruitment === "routed"
          ? "军费只用于买粮和收拢溃兵，未收拢者留在本章。"
          : w.economy && "在大本营 8 格内可以给原部队补员。"}
      </p>
      {w.map.battlefield ? (
        <>
          <h3>{w.map.battlefield.title}</h3>
          <p>{w.map.battlefield.explanation}</p>
          <p>
            地图上北下南；虚线框表示任务地域。终点：
            {w.map.battlefield.objectives.map((z) => z.name).join("、")}。
            {w.map.battlefield.checkpoints.length > 0 &&
              `途中依次经过：${w.map.battlefield.checkpoints.map((z) => z.name).join(" → ")}。`}
          </p>
          <p>{marchEnemyBriefing(w.scenarioId)}</p>
          <p>
            据公开战史和地理关系编绘的战术示意图。实际路线由道路、山谷与可用渡点约束；渡口以通行带简化，不模拟舟船吞吐。
          </p>
          {w.map.battlefield.sources.map((url, i) => (
            <p key={url}>
              <a href={url} target="_blank" rel="noreferrer">
                战场地理资料 {i + 1} ↗
              </a>
            </p>
          ))}
        </>
      ) : (
        <p>
          此卷宗保留 V2.1
          旧版地形、部队和原任务判定；下一章自动使用新版史实地图。从章节入口重新演练可体验本章新地图。
        </p>
      )}
      <p>
        {s.goal === "escort"
          ? "两支关键纵队必须存活并到达远岸，且至少60%开局模拟兵力脱离；其余渡河/行军章节需70%通过；夺取通路章节须控制标记目标。"
          : s.goal === "defend" && w.map.battlefield
            ? "进入吴起守备地域，控制据点并持续守备60秒（1×速度）；近敌进入据点9格内会中断计时。仍须保存40%主力。"
            : "保存至少40%仍可作战兵力；渡河/险境章节需70%兵力进入指定接应区，夺路章节须控制目标；全军失能或超时失败。"}
      </p>
      <p>
        携粮、疲劳、骨干和战损跨章继承；每次转场扣除携粮上限的8%、体力-6，不自动补员。历史日期表示史实阶段，战场时钟是该阶段的战术推演。
      </p>
      <h3>参战建制与史料</h3>
      <p>{s.units}</p>
      <p>
        当前数字为游戏战术代表，不是逐军团史实人数。近代步枪、机枪及工兵为简化兵种；不模拟射击弹道、舟船吞吐和真实高程。
      </p>
      <a href={s.source} target="_blank" rel="noreferrer">
        查看本章史实来源 ↗
      </a>
      <p>
        中央红军主线：1934年10月出发—1935年10月吴起镇；红五、红九军团后续分路记录为离队，不算阵亡。累计离队{" "}
        {w.longMarch!.detachedStrength} 人（模拟）。
      </p>
      <button className="primary-button" onClick={onClose}>
        返回行军图 <Flag size={16} />
      </button>
    </div>
  );
}
export function MarchMission({
  world,
  selected,
  attackSite,
}: {
  world: World;
  selected: boolean;
  attackSite?: (id: string) => void;
}) {
  const s = marchStage(world.scenarioId)!;
  const meta = world.map.battlefield;
  const progress = marchProgress(world);
  const next = meta?.checkpoints.find(
    (z) => !world.longMarch?.reachedObjectives?.includes(z.id),
  );
  const focus = () => {
    const p = next
      ? {
          x: (next.polygon[0].x + next.polygon[2].x) / 2,
          y: (next.polygon[0].y + next.polygon[2].y) / 2,
        }
      : meta?.arrival;
    if (p)
      window.dispatchEvent(new CustomEvent("battle-camera", { detail: p }));
  };
  return (
    <div className="march-mission">
      <Map size={15} />
      <b>{progress.text}</b>
      <small>
        {meta
          ? next
            ? `途中目标：${next.name}`
            : `目标：${meta.objectives.map((z) => z.name).join("、")}`
          : s.goal === "assault"
            ? "夺路，勿恋战"
            : "本图目标方向：" + (s.westward ? "左侧" : "右侧")}{" "}
        · 史实框架/模拟战果
      </small>
      {meta && <button onClick={focus}>定位目标</button>}
      {world.phase === "battle" && fortified(world, progress.target) && (
        <button
          disabled={!selected}
          onClick={() => attackSite?.(progress.target.id)}
        >
          {progress.target.owner === "sheng" ? "进驻目标" : "攻打目标"}
        </button>
      )}
      <button
        onClick={() => window.dispatchEvent(new CustomEvent("march-briefing"))}
      >
        <BookOpen size={14} />
        作战简报
      </button>
    </div>
  );
}
