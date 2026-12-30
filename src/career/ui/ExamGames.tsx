import { useEffect, useRef, useState } from "react";
import type { CareerState } from "../types";
import { inkStart, inkStep, stopped, type InkState } from "../trials";
import { survey, flood, reaches, tides } from "../riverTrial";
import { backgrounds } from "./assets";
import { Scenery } from "./Scenes";
import { EXAMS } from "../origins";

export function ExamPrelude({ i, begin }: { i: number; begin: () => void }) {
  const [page, set] = useState(0);
  const lines =
    i === 4
      ? [
          "八月，桂子初落。明远楼鼓声三通，举子们提着考篮，在晨雾中排开。",
          "考官拆封题匣。首场缀经，二场辨印，三场穿阵。三卷封毕，方能揭榜。",
        ]
      : i === 7
        ? [
            "京师春寒，天下举子会于礼部。灯影下，监临官逐一对勘籍贯。",
            "先持笔迎击墨阵，再入迷阵寻印，末场勘验河堤。三场合评，取中者入殿。",
          ]
        : [
            "皇极殿上，内侍展开一幅泛黄的河图。天子离座，指向三处危堤。",
            "「汛水将至，民力有限。卿将如何保全村落、粮仓和城郭？」六轮布防，守住三地。",
          ];
  useEffect(() => {
    if (page) return;
    const t = setTimeout(() => set(1), 3300);
    return () => clearTimeout(t);
  }, [page]);
  return (
    <section className="career-film exam-intro" aria-label="考前剧情">
      {i === 10 ? (
        <div
          className="film-art"
          style={{ backgroundImage: "url(" + backgrounds.court + ")" }}
        />
      ) : (
        <Scenery area={page || i === 4 ? 2 : 3} />
      )}
      <article>
        <small>{EXAMS[i][1]}</small>
        <h1>{i === 4 ? "秋闱启门" : i === 7 ? "春闱会试" : "御前问策"}</h1>
        <p key={page}>{lines[page]}</p>
        {!page && <button onClick={() => set(1)}>听宣</button>}
        <button onClick={begin}>{page ? "开始应试" : "跳过剧情"}</button>
      </article>
    </section>
  );
}
type GameProps = {
  s: CareerState;
  moves: number[];
  set: (moves: number[]) => void;
};
export function Survey({ s, moves, set }: GameProps) {
  const f = survey(s.seed, moves),
    [flag, toggle] = useState(false);
  function pick(n: number, mark: boolean) {
    if (
      f.done ||
      f.opened.has(n) ||
      (!mark && f.flags.has(n)) ||
      moves.length >= 500
    )
      return;
    set([...moves, n + (mark ? f.size : 0)]);
  }
  return (
    <>
      <div className="sound-grid">
        {f.cells.map((n) => {
          const found = f.opened.has(n),
            danger = f.dangers.has(n) && (found || f.done);
          return (
            <button
              key={n}
              onContextMenu={(e) => {
                e.preventDefault();
                pick(n, true);
              }}
              disabled={found || f.done}
              aria-label={"堤段" + n}
              onClick={() => pick(n, flag)}
              data-state={danger ? "broken" : found ? "clear" : ""}
            >
              {danger
                ? "漏"
                : found
                  ? f.count(n) || "·"
                  : f.flags.has(n)
                    ? "旗"
                    : " "}
            </button>
          );
        })}
      </div>
      <div>
        <button aria-pressed={flag} onClick={() => toggle(!flag)}>
          {flag ? "切换探查" : "插旗"}
        </button>
        　已勘 {f.clear}/60　破堤 {f.leaks}/3　
        {f.done ? "已具结，请交卷。" : "共十处暗漏"}
      </div>
    </>
  );
}
export function Palace({ moves, set }: GameProps) {
  const f = flood(moves),
    [levy, assign] = useState([0, 0, 0]);
  const spare = f.hands - levy.reduce((a, b) => a + b, 0);
  return (
    <section className="flood-game">
      <header>
        <strong>
          {f.done ? "汛水已退" : "第 " + (moves.length + 1) + " 汛 / 六汛"}
        </strong>
        　待调民力 {spare}　受损 {f.lost}
      </header>
      <div>
        {reaches.map((r, j) => (
          <section key={r}>
            <h3>{r}</h3>
            <small>完好 {f.safety[j]} / 10</small>
            <meter min={0} max={10} value={f.safety[j]} />
            {!f.done && (
              <>
                <p>来水 {tides[moves.length][j]} 尺</p>
                <div className="sluice">
                  <i style={{ height: tides[moves.length][j] * 15 + "%" }} />
                  <b
                    style={{
                      height: Math.min(100, (f.old[j] + levy[j]) * 15) + "%",
                    }}
                  />
                </div>
                <p>
                  旧堤 {f.old[j]} ＋ 新筑 {levy[j]}
                </p>
                <button
                  aria-label={r + "撤工"}
                  disabled={!levy[j]}
                  onClick={() =>
                    assign(levy.map((x, k) => x - Number(j === k)))
                  }
                >
                  −
                </button>
                　
                <button
                  aria-label={r + "派工"}
                  disabled={!spare || levy[j] >= 5}
                  onClick={() =>
                    assign(levy.map((x, k) => x + Number(j === k)))
                  }
                >
                  ＋
                </button>
              </>
            )}
          </section>
        ))}
      </div>
      {!f.done ? (
        <button
          onClick={() => {
            set([...moves, levy[0] * 100 + levy[1] * 10 + levy[2]]);
            assign([0, 0, 0]);
          }}
        >
          开闸验堤
        </button>
      ) : (
        <p>
          {f.lost === 0
            ? "三地无恙，百姓安居。"
            : "水痕留在城墙上。请呈上治河奏疏。"}
        </p>
      )}
    </section>
  );
}
function draw(canvas: HTMLCanvasElement, g: InkState) {
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, 1000, 680);
  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const u of g.units) {
    const x = u.x * 10,
      y = u.y * 6.8;
    ctx.shadowColor = u.kind === "drop" ? "#e33523" : "#ffce62";
    ctx.shadowBlur = 12;
    if (u.kind === "shot" || u.kind === "spark") {
      ctx.fillStyle = "#fff6b7";
      ctx.fillRect(x, y, u.kind === "shot" ? 4 : 6, u.kind === "shot" ? 22 : 6);
      continue;
    }
    ctx.fillStyle = u.kind === "word" ? "#ffdc82" : "#902b26";
    ctx.beginPath();
    ctx.arc(x, y, u.kind === "word" ? 29 : 19, 0, 2 * Math.PI);
    ctx.fill();
    ctx.fillStyle = u.kind === "word" ? "#542512" : "#ffdcbe";
    ctx.font = "bold " + (u.kind === "word" ? 37 : 23) + "px KaiTi";
    ctx.fillText(u.kind === "word" ? "文" : "墨", x, y);
  }
  ctx.translate(g.x * 10, g.y * 6.8);
  ctx.shadowColor = "#fff4c3";
  ctx.shadowBlur = 13;
  ctx.fillStyle = "#a2ede3";
  ctx.beginPath();
  ctx.moveTo(0, -34);
  ctx.lineTo(44, 23);
  ctx.lineTo(0, 11);
  ctx.lineTo(-44, 23);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#f8e1a7";
  ctx.fillRect(-5, -18, 10, 62);
  ctx.restore();
}
export function InkFlight({ s, set }: GameProps) {
  const [g] = useState(() => inkStart(s)),
    canvas = useRef<HTMLCanvasElement>(null);
  const [active, start] = useState(false),
    [slow, ease] = useState(false),
    [paced, pace] = useState(false);
  const [, refresh] = useState(0);
  const [trace] = useState<number[]>([]);
  const aim = useRef({ x: 50, y: 88 });
  function step() {
    inkStep(g, Math.round(aim.current.x) + 101 * Math.round(aim.current.y));
    trace.push(Math.round(aim.current.x) + 101 * Math.round(aim.current.y));
    if (stopped(g)) {
      start(false);
      set([...trace]);
    }
  }
  const paused = !!s.ui.panel;
  useEffect(() => {
    const keys = new Set<string>();
    const down = (e: KeyboardEvent) => {
      if (!e.ctrlKey && !e.metaKey && /^(Arrow|Key[WASD])/.test(e.code)) {
        keys.add(e.code);
        e.preventDefault();
      }
    };
    const up = (e: KeyboardEvent) => keys.delete(e.code);
    const blur = () => {
      keys.clear();
      start(false);
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    const run = () => {
      const dir = (k: string, a: string) =>
        Number(keys.has("Arrow" + k) || keys.has("Key" + a));
      const p = aim.current;
      p.x = Math.max(
        3,
        Math.min(97, p.x + 3 * (dir("Right", "D") - dir("Left", "A"))),
      );
      p.y = Math.max(
        46,
        Math.min(94, p.y + 3 * (dir("Down", "S") - dir("Up", "W"))),
      );
      step();
      draw(canvas.current!, g);
      if (g.frame % 3 === 0) refresh(g.frame);
    };
    const t =
      active && !paused && !stopped(g)
        ? setInterval(run, slow ? 58 : 33)
        : undefined;
    draw(canvas.current!, g);
    return () => {
      clearInterval(t);
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
    };
  }, [active, slow, paused, g]);
  const wave = g.waves[Math.floor(g.frame / g.period)];
  return (
    <>
      <div className="ink-sky">
        <canvas
          width="1000"
          height="680"
          ref={canvas}
          onPointerMove={(e) => {
            const b = e.currentTarget.getBoundingClientRect();
            aim.current = {
              x: (100 * (e.clientX - b.left)) / b.width,
              y: (100 * (e.clientY - b.top)) / b.height,
            };
          }}
        />
        {paced && !stopped(g) && (
          <div className="ink-step">
            {[0, 1, 2, 3, 4].map((n) => (
              <button
                key={n}
                data-wave={n === wave?.gold ? "gold" : ""}
                onClick={() => {
                  aim.current = { x: n * 20 + 10, y: 88 };
                  for (let j = 0; j < g.period && !stopped(g); j++) step();
                  draw(canvas.current!, g);
                  refresh(g.frame);
                }}
              >
                {wave ? (n === wave.gold ? "文" : "·") : "收笔"}
              </button>
            ))}
          </div>
        )}
      </div>
      <b>
        墨雨 {Math.min(g.total, Math.floor(g.frame / g.period) + 1)} / {g.total}
        　击破 {g.ink}　中墨 {g.hits}　学识护盾 {g.shields}
      </b>
      {!stopped(g) && (
        <div>
          <button disabled={paced} onClick={() => start(!active)}>
            {active ? "暂歇" : "迎击墨雨"}
          </button>{" "}
          <button
            aria-pressed={slow}
            disabled={active}
            onClick={() => ease(!slow)}
          >
            舒缓速度
          </button>{" "}
          <button
            aria-pressed={paced}
            disabled={active || g.frame > 0}
            onClick={() => pace(!paced)}
          >
            逐波推演
          </button>
        </div>
      )}
    </>
  );
}
