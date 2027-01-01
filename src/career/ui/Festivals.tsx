import { useState, useEffect, useRef } from "react";
import {
  Flag,
  Mountain,
  ChevronLeft,
  ChevronRight,
  ArrowDown,
  ArrowUp,
  ArrowLeft,
  ArrowRight,
  MapPin,
  Compass,
  Gift,
  Trees,
  Waves,
  X,
} from "lucide-react";
import type { CareerState } from "../types";
import { festivals, settleFair, riddles, type Fair } from "../festivals";
import { backgrounds, portraits } from "./assets";
import { PersonPortrait } from "./PersonPortrait";
import "./festivals.css";
type Game = { done: (score: number) => void; seed: number };
const stages = {
  "boat-fair": [
    "河泊官",
    "汛期将近，河上要试新船。两岸的百姓等了一早，只等大人执桨。",
    "三道争流，左右换道收锦旗，避开暗礁。三次触礁即停船。",
    backgrounds.river,
  ],
  "lantern-fair": [
    "灯市掌柜",
    "月上柳梢，各坊悬了谜笺。答对的乡亲，都可领一碗元宵。",
    "共五盏灯。挑中谜底，灯花便亮。",
    backgrounds.town,
  ],
  "treasure-trail": [
    "采药翁",
    "旧驿路的石碑后藏着半张舆图。若能寻齐三枚信物，便可解开行囊。",
    "点击相邻格子或用方向键寻路。山石不可行，三十步内尽量寻齐信物。",
    portraits["public-works"],
  ],
};
export function FestivalView({
  s,
  update,
  close,
}: {
  s: CareerState;
  update: (fn: (s: CareerState) => CareerState, text: string) => void;
  close: () => void;
}) {
  const id = s.ui.panel as Fair,
    [speaker, invitation, rules, image] = stages[id],
    [step, set] = useState(0),
    [score, result] = useState(-1);
  const Game =
      id === "boat-fair" ? Dragon : id === "lantern-fair" ? Lights : Trail,
    seed = (s.seed + s.month * 7) >>> 0;
  const next = score >= 0 ? settleFair(s, id, score) : undefined;
  return (
    <section
      className={"season-fair " + id}
      role="dialog"
      aria-label={festivals[id]}
      style={{
        backgroundImage:
          "linear-gradient(0deg,#161516b8,#221f2720),url(" + image + ")",
      }}
    >
      <header>
        <small>景和岁时记</small>
        <h2>{festivals[id]}</h2>
        <button
          aria-label="返回"
          onClick={
            next
              ? () => update((w) => settleFair(w, id, score), "已记入履历")
              : close
          }
        >
          <X />
        </button>
      </header>
      {step < 2 || next ? (
        <article className="fair-letter" key={step + score}>
          <PersonPortrait
            person={{
              name: speaker,
              age: id === "treasure-trail" ? 65 : 39,
              id: id === "treasure-trail" ? "caller" : "scribe",
            }}
          />
          <div>
            <small>
              {speaker}　／　{next ? "事毕" : step ? "约定" : "相邀"}
            </small>
            <p>
              {next ? next.history.at(-1)!.text : step ? rules : invitation}
            </p>
            {next ? (
              <>
                <button
                  onClick={() =>
                    update((w) => settleFair(w, id, score), "已记入履历")
                  }
                >
                  收下回礼
                </button>
                <button onClick={() => result(-1)}>再试一次</button>
              </>
            ) : (
              <button autoFocus onClick={() => set(step + 1)}>
                {step ? "开始" : "细问原委"}
              </button>
            )}
          </div>
        </article>
      ) : (
        <Game done={result} seed={seed} />
      )}
    </section>
  );
}
function Lights({ done, seed }: Game) {
  const [count, turn] = useState(0),
    [hits, mark] = useState(0),
    [pick, select] = useState("");
  const [hint, answer, ...others] =
    riddles[(seed + count * 5) % riddles.length];
  const answers = [...others];
  answers.splice(((seed >>> count) + count) % 3, 0, answer);
  return (
    <article className="light-fair">
      <div>
        {[0, 1, 2, 3, 4].map((i) => (
          <i key={i} className={i <= count ? "lit" : ""}>
            {"灯火映长街"[i]}
          </i>
        ))}
      </div>
      <h3>{hint}</h3>
      {pick ? (
        <>
          <p>{pick === answer ? "灯花开了！" : "谜底是「" + answer + "」。"}</p>
          <button
            onClick={() => {
              if (count === 4) return done(hits * 20);
              turn(count + 1);
              select("");
            }}
          >
            {count === 4 ? "看彩头" : "下一盏"}
          </button>
        </>
      ) : (
        answers.map((a) => (
          <button
            key={a}
            onClick={() => {
              if (a === answer) mark(hits + 1);
              select(a);
            }}
          >
            {a}
          </button>
        ))
      )}
      <p>
        第 {count + 1} / 5 盏　·　猜中 {hits}
      </p>
    </article>
  );
}
function Dragon({ done, seed }: Game) {
  const lane = useRef(1),
    tick = useRef(0),
    last = useRef(-1),
    life = useRef(3),
    points = useRef(0);
  const [at, frame] = useState(0),
    [pause, toggle] = useState(false);
  const target = (i: number) => (Math.imul(i + seed, 0x45d9f3b) >>> 8) % 3,
    rock = (i: number) => (target(i) + 1 + (i % 2)) % 3;
  const move = (d: number) => {
    lane.current = Math.max(0, Math.min(2, lane.current + d));
    frame(tick.current + 0.00001);
  };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft" || e.key === "a") move(-1);
      if (e.key === "ArrowRight" || e.key === "d") move(1);
    };
    window.addEventListener("keydown", key);
    let prev = performance.now(),
      raf = 0;
    const step = (time: number) => {
      const delta = Math.max(0, Math.min(60, time - prev));
      prev = time;
      if (!pause && !document.hidden) {
        tick.current += delta / Math.max(620, 1120 - tick.current * 21);
        const i = Math.floor(tick.current) - 3;
        if (i > last.current) {
          last.current = i;
          if (lane.current === rock(i)) life.current--;
          if (lane.current === target(i)) points.current += 4;
          if (i === 24 || life.current <= 0) {
            done(points.current);
            return;
          }
        }
        frame(tick.current);
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("keydown", key);
    };
  }, [pause, seed, done]);
  return (
    <div className="dragon-course">
      <div className="regatta-bank">
        <b>船身　{"◆".repeat(Math.max(0, life.current))}</b>
        <span>
          锦旗 {points.current / 4}　·　航程{" "}
          {Math.min(100, Math.round((at / 27) * 100))}%
        </span>
        <button onClick={() => toggle(!pause)}>
          {pause ? "继续竞渡" : "暂停"}
        </button>
      </div>
      <div className="channel">
        <i />
        <i />
        {Array.from({ length: 25 }, (_, i) => {
          const y = 78 + (at - i - 3) * 28;
          return y < -7 || y > 105 ? null : (
            <div key={i} className="gate-wave" style={{ top: y + "%" }}>
              <Flag
                className="pennant"
                style={{ left: ((target(i) + 0.5) * 100) / 3 + "%" }}
              />
              <Mountain
                className="reef"
                style={{ left: ((rock(i) + 0.5) * 100) / 3 + "%" }}
              />
            </div>
          );
        })}
        <svg
          className="dragon-hull"
          viewBox="0 0 82 160"
          style={{ left: ((lane.current + 0.5) * 100) / 3 + "%" }}
          aria-label="龙舟"
        >
          <path
            d="M24 130L10 154 32 146 42 154 57 144 72 156 60 128"
            fill="#f0eda5"
            opacity=".7"
          />
          <path
            fill="#9b2c1b"
            stroke="#ffd674"
            strokeWidth="4"
            d="M41 20Q3 85 41 145Q79 85 41 20Z"
          />
          {[50, 74, 98, 122].map((y) => (
            <g key={y}>
              <path
                d={"M5 " + (y + 10) + "L41 " + (y - 5) + " 76 " + (y + 10)}
                stroke="#f8c464"
                fill="none"
                strokeWidth="5"
              />
              <circle
                cx="41"
                cy={y - 6}
                r="9"
                fill="#fae5a2"
                stroke="#83371b"
                strokeWidth="3"
              />
            </g>
          ))}
          <path
            d="M20 44L25 25 13 8 33 18 41 4 49 18 69 8 57 25 62 44 41 36Z"
            fill="#e5491d"
            stroke="#ffda71"
            strokeWidth="3"
          />
          <circle cx="33" cy="24" r="4" />
          <circle cx="49" cy="24" r="4" />
        </svg>
      </div>
      <button aria-label="左划" className="row-left" onClick={() => move(-1)}>
        <ChevronLeft />
      </button>
      <button aria-label="右划" className="row-right" onClick={() => move(1)}>
        <ChevronRight />
      </button>
    </div>
  );
}
function Trail({ seed, done }: Game) {
  const [cell, go] = useState(0),
    [seen, reveal] = useState([0]),
    [steps, count] = useState(30);
  const treasures = [7 + 8 * (seed % 2), 42 + (seed % 3), 47 - (seed % 2)],
    cols = 8;
  const available = (i: number) => i >= 0 && i < 48;
  const near = (i: number, j: number) =>
    Math.abs((i % cols) - (j % cols)) +
    Math.abs(Math.floor(i / cols) - Math.floor(j / cols));
  const block = (i: number) =>
    i > 7 &&
    i < 40 &&
    i % cols !== 0 &&
    i % cols !== 7 &&
    (i * 11 + seed) % 9 < 2;
  const found = treasures.filter((t) => seen.includes(t)).length;
  function move(i: number) {
    if (!available(i) || block(i) || near(i, cell) !== 1 || steps <= 0) return;
    go(i);
    count(steps - 1);
    reveal([...seen, i]);
    const score = treasures.filter((t) => t === i || seen.includes(t)).length;
    if (score === 3 || steps === 1) done(score === 3 ? 100 : score * 30);
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const dir: Record<string, number> = {
        ArrowUp: -8,
        ArrowDown: 8,
        ArrowLeft: -1,
        ArrowRight: 1,
      };
      if (dir[e.key]) {
        e.preventDefault();
        move(cell + dir[e.key]);
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  return (
    <section className="trail-game">
      <div>
        <Compass />余 {steps} 步　·　信物 {found}/3　·　最近一处相距{" "}
        {Math.min(
          ...treasures
            .filter((t) => !seen.includes(t))
            .map((t) => near(cell, t)),
        )}{" "}
        格
      </div>
      <div className="trail-grid">
        {Array.from({ length: 48 }, (_, i) => {
          const known = seen.some((v) => near(i, v) <= 2),
            Icon =
              i === cell
                ? MapPin
                : !known
                  ? null
                  : block(i)
                    ? Mountain
                    : treasures.includes(i) && !seen.includes(i)
                      ? Gift
                      : seen.includes(i)
                        ? Flag
                        : (i + seed) % 4 === 1
                          ? Waves
                          : Trees;
          return (
            <button
              key={i}
              aria-label={"地块 " + (i + 1)}
              data-badge={
                i === cell
                  ? "you"
                  : !known
                    ? "fog"
                    : treasures.includes(i) && !seen.includes(i)
                      ? "treasure"
                      : seen.includes(i)
                        ? "visited"
                        : ""
              }
              disabled={near(i, cell) !== 1 || block(i)}
              onClick={() => move(i)}
            >
              {Icon && <Icon />}
            </button>
          );
        })}
      </div>
      <div>
        {[ArrowLeft, ArrowUp, ArrowDown, ArrowRight].map((Icon, i) => (
          <button
            key={i}
            aria-label={["向西", "向北", "向南", "向东"][i]}
            onClick={() => move(cell + [-1, -8, 8, 1][i])}
          >
            <Icon />
          </button>
        ))}
      </div>
    </section>
  );
}
