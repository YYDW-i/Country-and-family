import { useState } from "react";
import { ArrowRight, Flag, Map, BookOpen } from "lucide-react";
import type { World } from "../core/types";
import { createWorld } from "../core/world";
import { longMarchStages, marchScenarioId, marchStage } from "./catalog";
import { marchProgress } from "./campaign";
export function LongMarchLobby({ onEnter }: { onEnter: (w: World) => void }) {
  const [index, setIndex] = useState(0),
    [difficulty, setDifficulty] = useState<World["difficulty"]>("normal");
  const s = longMarchStages[index];
  const point = (lon: number, lat: number) =>
    `${60 + (lon - 101) * 39},${430 - (lat - 25) * 29}`;
  return (
    <div className="long-march-lobby">
      <span className="eyebrow">THE LONG MARCH · 1934—1935</span>
      <h1>长路如铁</h1>
      <p>中央红军长征 · 史实路线与建制 · 自由战术推演</p>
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
          <button
            className="primary-button"
            onClick={() => {
              const w = createWorld(marchScenarioId(s));
              w.difficulty = difficulty;
              onEnter(w);
            }}
          >
            {index === 0 ? "从瑞金启程" : "从本章演练"}
            <ArrowRight size={16} />
          </button>
        </article>
      </div>
      <nav className="march-chapters" aria-label="长征章节">
        {longMarchStages.map((s, i) => (
          <button
            key={s.id}
            className={index === i ? "active" : ""}
            aria-pressed={index === i}
            onClick={() => setIndex(i)}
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
        {s.goal === "escort"
          ? "两支关键纵队必须存活并到达远岸，且至少60%开局模拟兵力脱离；其余渡河/行军章节需70%通过；夺取通路章节须控制标记目标。"
          : "保存至少40%仍可作战兵力；全军失能或超时失败。"}
      </p>
      <p>
        携粮、疲劳、骨干和战损跨章继承；每次转场携粮-8、体力-6，不自动补员。历史日期表示史实阶段，战场时钟是该阶段的战术推演。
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
export function MarchMission({ world }: { world: World }) {
  const s = marchStage(world.scenarioId)!;
  return (
    <div className="march-mission">
      <Map size={15} />
      <b>{marchProgress(world).text}</b>
      <small>
        {s.goal === "assault"
          ? "夺路，勿恋战"
          : "红军过河方向：" + (s.westward ? "向西（左）" : "向东（右）")}{" "}
        · 史实框架/模拟战果
      </small>
      <button
        onClick={() => window.dispatchEvent(new CustomEvent("march-briefing"))}
      >
        <BookOpen size={14} />
        作战简报
      </button>
    </div>
  );
}
