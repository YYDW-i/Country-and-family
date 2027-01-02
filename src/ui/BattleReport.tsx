import { SortableTable } from "./SortableTable";
import { useRef, useState, type ReactNode } from "react";
import {
  ChartNoAxesCombined,
  ChevronLeft,
  ChevronRight,
  Play,
  Flag,
  Swords,
  Shield,
} from "lucide-react";
import type { World } from "../core/types";
import { strength, veterans } from "../core/world";
import { finalReview, lossRatio, type ReviewPoint } from "../systems/review";
import { HighlightPlayer } from "./HighlightPlayer";
import { allScenarios } from "../history/catalog";
import { campaignName } from "../kingdoms/realm";
import { trainingMission } from "../systems/training";
import { duelMission } from "../online/duel";
import { armyLosses, returneeCount } from "../systems/rally";
import units from "../../data/units.json";
import "./report.css";

const num = (n: number) =>
  n.toLocaleString("zh-CN", { maximumFractionDigits: 1 });
import { timeLabel as time } from "./timeLabel";
const delta = (n: number) => (n > 0 ? "+" : "") + n;
function analysis(w: World, last: ReviewPoint, east = false) {
  const { own: a, enemy: b } = last;
  const notes = [];
  const gap = b.losses - a.losses;
  if (gap)
    notes.push(
      "我军比敌军" +
        (gap > 0 ? "少" : "多") +
        "损失 " +
        num(Math.abs(gap)) +
        " 人。",
    );
  const operational = a.men - a.routed - (b.men - b.routed);
  if (a.reserve || b.reserve)
    notes.push(
      "归营待收拢的兵员中，我军 " +
        num(a.reserve) +
        " 人、敌军 " +
        num(b.reserve) +
        " 人，均计入幸存。",
    );
  notes.push(
    operational
      ? "扣除溃兵后，我军可战兵力" +
          (operational > 0 ? "领先" : "落后") +
          " " +
          num(Math.abs(operational)) +
          " 人。"
      : "扣除溃兵后，双方可战兵力相当。",
  );
  if (a.starving || b.starving)
    notes.push(
      "终局断粮人数为我军 " +
        num(a.starving) +
        " 人、敌军 " +
        num(b.starving) +
        " 人，断粮会使军团溃散。",
    );
  if (w.economy && (!a.hq || !b.hq))
    notes.push(
      (!a.hq ? "我" : "敌") +
        "方主营失守，该营停止向原主提供收入、兵员和粮车。",
    );
  if (w.training?.victory === "capture" && b.hq > 0 && !w.duel)
    notes.push("敌城尚余 " + b.hq + " 耐久，锁定攻城，破防后进驻城格。");
  if (w.training?.victory === "annihilate" && b.men > 0 && !w.duel)
    notes.push("敌军仍有 " + num(b.men) + " 人，溃兵也计入全歼目标。");
  if (w.duel) notes.push(duelMission(w, east).description);
  else if (w.training?.victory === "defend")
    notes.push(
      "本战须守住" +
        w.map.facilities.find((f) => f.id === w.training?.target)?.name +
        "满 " +
        w.training.limit / 1440 +
        " 日。",
    );
  if (Math.abs(a.org - b.org) >= 8)
    notes.push(
      "我军平均组织" +
        (a.org > b.org ? "高" : "低") +
        "出 " +
        num(Math.abs(a.org - b.org)) +
        " 点，直接影响攻击力。",
    );
  return notes.join("");
}

function Review({
  w,
  last,
  title,
  autoplay,
  east,
}: {
  w: World;
  last: ReviewPoint;
  title: string;
  autoplay: boolean;
  east?: boolean;
}) {
  const points = w.review?.length ? w.review : [last],
    end = points.length - 1;
  const orders = points.flatMap((p, i) => (p.kind === "order" ? [i] : []));
  const impact = points.reduce(
    (best, p, i) =>
      i &&
      Math.abs(p.chance - points[i - 1].chance) >
        Math.abs(points[best].chance - points[Math.max(0, best - 1)].chance)
        ? i
        : best,
    0,
  );
  const [index, pick] = useState(orders[0] ?? impact);
  const chart = useRef<HTMLDivElement>(null);
  const p = points[index],
    next =
      points.find((q, i) => i > index && q.tick >= p.tick + 60) ?? points[end];
  const rows: [keyof ReviewPoint["own"], string][] = [
    ["men", w.economy?.recruitment === "routed" ? "在场兵力" : "存活兵力"],
    ["losses", "累计战损"],
    ["routed", "溃散人数"],
    ["org", "平均组织"],
    ["morale", "平均士气"],
    ["food", w.economy ? "携粮 / 天" : "补给"],
    ["starving", "断粮人数"],
    ["sites", "控制据点"],
  ];
  if (w.economy?.recruitment === "routed")
    rows.splice(3, 0, ["reserve", "归营待收拢"]);
  if (w.economy) rows.push(["hq", "本营耐久"], ["money", "军费余额"]);
  const x = (i: number) => (end ? (100 * i) / end : 50);
  const coords = points.map((q, i) => x(i) + "," + (100 - q.chance)).join(" ");
  const prior = points[Math.max(0, index - 1)];
  const shift = points[impact].chance - points[Math.max(0, impact - 1)].chance;
  const factors: string[] = [];
  for (const [side, name] of [
    ["own", "我军"],
    ["enemy", "敌军"],
  ] as const) {
    for (const [key, title] of [
      ["sites", "据点"],
      ["hq", "本营耐久"],
      ["routed", "溃兵"],
      ["men", "兵力"],
    ] as const) {
      const diff = p[side][key] - prior[side][key];
      if (diff) factors.push(name + title + delta(diff));
    }
  }

  return (
    <div className="replay">
      {!!points[0].footage?.clips.length && (
        <HighlightPlayer
          map={w.map}
          title={title}
          clips={points[0].footage.clips}
          autoplay={autoplay}
          locate={
            end
              ? (tick) => {
                  const nearest = points.reduce(
                    (best, q, i) =>
                      Math.abs(q.tick - tick) <=
                      Math.abs(points[best].tick - tick)
                        ? i
                        : best,
                    0,
                  );
                  pick(nearest);
                  chart.current?.scrollIntoView({ block: "center" });
                }
              : undefined
          }
        />
      )}
      <section className="review-verdict">
        <b>胜负分析</b>
        {w.result?.reason} {analysis(w, last, east)}
      </section>
      <div className="replay-grid">
        <div>
          {end > 0 ? (
            <>
              <div className="chart-heading">
                <b>我方估算胜率</b>
                <strong>{p.chance}%</strong>
                {impact > 0 && (
                  <button onClick={() => pick(impact)}>
                    最大转折 {delta(shift)} 点 <ChevronRight size={15} />
                  </button>
                )}
              </div>
              <div
                className="odds-chart"
                ref={chart}
                onClick={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  pick(
                    Math.round(
                      end *
                        Math.min(
                          1,
                          Math.max(0, (e.clientX - rect.left) / rect.width),
                        ),
                    ),
                  );
                }}
              >
                <svg
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                  aria-label="按记录顺序排列的估算胜率走势"
                >
                  <defs>
                    <linearGradient id="chart-fill" x2="0" y2="1">
                      <stop stopColor="#95d8b4" stopOpacity=".5" />
                      <stop offset="1" stopColor="#65cead" stopOpacity="0" />
                    </linearGradient>
                  </defs>
                  <polygon
                    fill="url(#chart-fill)"
                    points={"0,100 " + coords + " 100,100"}
                  />
                  <path
                    d="M0 50H100"
                    stroke="#b6cabbaa"
                    vectorEffect="non-scaling-stroke"
                    strokeDasharray="5 5"
                  />
                  <polyline
                    points={coords}
                    stroke="#9bdfbb"
                    strokeWidth="2.6"
                    vectorEffect="non-scaling-stroke"
                    fill="none"
                  />
                  <path
                    d={"M" + x(index) + " 0v100"}
                    stroke="#ffd68a"
                    strokeWidth={2}
                    vectorEffect="non-scaling-stroke"
                  />
                </svg>
                <i
                  style={{ left: x(index) + "%", top: 100 - p.chance + "%" }}
                />
                <small>50%</small>
              </div>
              <div className="replay-controls">
                <button
                  aria-label="上一刻"
                  disabled={!index}
                  onClick={() => pick(index - 1)}
                >
                  <ChevronLeft size={16} />
                </button>
                <input
                  aria-label="复盘时刻"
                  type="range"
                  min={0}
                  max={end}
                  value={index}
                  onChange={(e) => pick(+e.target.value)}
                />
                <button
                  aria-label="下一刻"
                  disabled={index === end}
                  onClick={() => pick(index + 1)}
                >
                  <ChevronRight size={16} />
                </button>
              </div>
              <div className="decision">
                <b>{time(p.tick)}</b> {p.label}
                {index > 0 && (
                  <p>
                    较上一刻 {delta(p.chance - prior.chance)} 个百分点
                    {factors.length
                      ? " · " + factors.slice(0, 4).join("，")
                      : ""}
                  </p>
                )}
                {next.tick > p.tick && (
                  <p>
                    {next.tick - p.tick} 分钟后估算为 {next.chance}%（
                    {delta(
                      next.chance - p.chance,
                    )} 个百分点），我军新增战损{" "}
                    {num(next.own.losses - p.own.losses)} 人，敌军{" "}
                    {num(next.enemy.losses - p.enemy.losses)} 人。
                  </p>
                )}
              </div>
              <select
                aria-label="按军令跳转"
                value={p.kind === "order" ? index : ""}
                onChange={(e) => pick(+e.target.value)}
              >
                <option disabled value="">
                  军令索引 · 共 {orders.length} 条
                </option>
                {orders.map((i) => (
                  <option key={i} value={i}>
                    {time(points[i].tick)}　{points[i].chance}%　
                    {points[i].label}
                  </option>
                ))}
              </select>
              <p className="model-note">
                按军令、整点和关键事件依次记录，点击曲线或拖动滑块回看。估算综合双方兵力、战力、据点、本营、目标进度和时限。后续变化包含同期行动，未经历史对局校准，终局胜负以战果为准。
              </p>
            </>
          ) : (
            <p>此存档没有过程记录，仅展示终局数据。</p>
          )}
        </div>
        <SortableTable>
          <thead>
            <tr>
              <th>所选时刻</th>
              <th>我军</th>
              <th>敌军</th>
            </tr>
          </thead>
          <tbody>
            <tr className="ratio-row">
              <td>战损比（我∶敌）</td>
              <td colSpan={2}>{lossRatio(p.own.losses, p.enemy.losses)}</td>
            </tr>
          </tbody>
          <tbody>
            {rows.map(([key, label]) => (
              <tr key={key}>
                <td>{label}</td>
                <td>{num(p.own[key] ?? 0)}</td>
                <td>{num(p.enemy[key] ?? 0)}</td>
              </tr>
            ))}
          </tbody>
        </SortableTable>
      </div>
    </div>
  );
}

export function BattleReport({
  w,
  east = false,
  children,
}: {
  w: World;
  east?: boolean;
  children: ReactNode;
}) {
  const [view, show] = useState<"result" | "review" | "play">("result");
  const detail = view !== "result";
  const clips = w.review?.[0]?.footage?.clips;
  const last = finalReview(w),
    won = w.result?.winner === "sheng";
  const ratio = lossRatio(last.own.losses, last.enemy.losses);
  const title =
    campaignName(w) ??
    w.map.customName ??
    allScenarios.find((s) => s.id === w.scenarioId)?.name ??
    w.scenarioId;
  const armies = w.armies.filter((a) => a.factionId === "sheng");
  const draw = w.result?.draw;
  const ResultIcon = draw ? Swords : won ? Flag : Shield;
  const duel = w.duel ? duelMission(w, east) : null;
  return (
    <section
      className={"battle-report " + (draw ? "draw" : won ? "won" : "lost")}
    >
      <header>
        <div>
          <ResultIcon size={32} />
        </div>
        <div>
          <span>
            {duel && (east ? "联机 · 东军　" : "联机 · 西军　")}
            {title} ·{" "}
            {duel?.name ?? (w.training ? trainingMission(w).name : "战役")} ·{" "}
            {time(w.tick)}
          </span>
          <h2>
            {detail
              ? "战役报告"
              : draw
                ? "和局"
                : duel
                  ? won
                    ? "我军获胜"
                    : "我军战败"
                  : won
                    ? "山河告捷"
                    : "整军再战"}
          </h2>
          {!detail && (
            <p
              role={
                duel && w.result?.reason.includes("退出") ? "alert" : undefined
              }
            >
              {w.result?.reason}
            </p>
          )}
        </div>
        {detail && (
          <div className="final-ratio">
            终局战损比（我∶敌）<strong>{ratio}</strong>
          </div>
        )}
      </header>
      <div className="report-scroll" key={String(detail)}>
        {detail ? (
          <Review
            w={w}
            last={last}
            title={title}
            autoplay={view === "play"}
            east={east}
          />
        ) : (
          <>
            <div className="battle-totals">
              {[
                ["幸存兵员", last.own.men + (last.own.reserve ?? 0)],
                ["我军战损", last.own.losses],
                ["敌军战损", last.enemy.losses],
              ].map(([label, n]) => (
                <div key={label}>
                  {label}
                  <strong>{num(+n)}</strong>
                </div>
              ))}
              <div
                className="loss-ratio"
                title="累计战损按参战总人数（含战中补员）减幸存人数计算，溃兵和归营待收拢者计入幸存。"
              >
                战损比（我∶敌）<strong>{ratio}</strong>
              </div>
              <div>
                {duel ? "敌军幸存" : "保存军团"}
                <strong>
                  {duel
                    ? num(last.enemy.men + (last.enemy.reserve ?? 0))
                    : armies.filter((a) => strength(a)).length}
                </strong>
              </div>
            </div>
            <h3>
              <Swords size={18} /> 军团战绩
              {!!clips?.length && (
                <button className="watch-film" onClick={() => show("play")}>
                  <Play size={16} /> 战役高光 · {clips.length} 段
                </button>
              )}
            </h3>
            <SortableTable>
              <thead>
                <tr>
                  <th>番号</th>
                  <th>幸存</th>
                  <th>战损</th>
                  <th>老兵占比</th>
                  <th>参战记录</th>
                </tr>
              </thead>
              <tbody>
                {armies.map((a) => (
                  <tr key={a.id}>
                    <td>{a.name}</td>
                    <td data-sort-value={strength(a) + returneeCount(a)}>
                      {num(strength(a) + returneeCount(a))}
                      {returneeCount(a) > 0 && <small>（归营待收拢）</small>}
                    </td>
                    <td>{num(armyLosses(a))}</td>
                    <td>
                      {Math.round(
                        (veterans(a) / Math.max(1, strength(a))) * 100,
                      )}
                      %
                    </td>
                    <td>
                      {a.cohorts.some((c) => c.engagement > 0)
                        ? "经验已结算"
                        : "未参战"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </SortableTable>
            <details>
              <summary>分组战损与经验明细</summary>
              {armies.map((a) => (
                <div key={a.id}>
                  <b>{a.name}</b>
                  {a.history.at(-1)?.groups?.map((c) => (
                    <p key={c.id}>
                      {units[c.troopType].name} · 幸存{c.survivors} · 战损
                      {c.losses} · 经验{c.experienceBefore.toFixed(1)} →{" "}
                      {c.experienceAfter.toFixed(1)} · 训练
                      {c.training.toFixed(1)}
                    </p>
                  ))}
                </div>
              ))}
            </details>
          </>
        )}
      </div>
      <footer>
        <button
          className="toggle-review"
          onClick={() => show(detail ? "result" : "review")}
        >
          {detail ? (
            <ChevronLeft size={18} />
          ) : (
            <ChartNoAxesCombined size={19} />
          )}
          {detail ? "返回战果" : "战役报告"}
        </button>
        {children}
      </footer>
    </section>
  );
}
