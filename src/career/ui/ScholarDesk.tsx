import { useState, useEffect, useRef } from "react";
import {
  BookOpen,
  Scroll,
  MapPin,
  CalendarDays,
  Footprints,
  ArrowLeft,
  Undo2,
  Stamp,
  GraduationCap,
  ChevronRight,
} from "lucide-react";
import {
  type Scholar,
  EXAMS,
  STUDIES,
  submitPaper,
  threshold,
  foundation,
  paper,
} from "../origins";
import type { CareerState } from "../types";
import {
  lands,
  seasonDate,
  displayMonth,
  here,
  admit,
  atlas,
  examCity,
  plan,
  journey,
  subjectNames,
  subjects,
} from "../journey";
import { labyrinth, sealGame, rain, nextTo } from "../trials";
import type { Props } from "./OriginView";
import { RouteMap } from "./RouteMap";
import { portraits, backgrounds } from "./assets";

type Desk = Pick<Props, "change" | "state"> & {
  p: Scholar;
  books: boolean;
  exam: boolean;
  back: () => void;
};
export function ScholarDesk({ state: s, p, change, books, exam, back }: Desk) {
  const [map, showMap] = useState(false);
  const [view, set] = useState<"dates" | "books" | "trial">(
      s.voyage?.admitted !== undefined ? "trial" : books ? "books" : "dates",
    ),
    [course, select] = useState<number | null>(null);
  const {
    i,
    c,
    dest,
    route,
    date,
    travel,
    locked,
    remaining,
    minimum,
    gap,
    kind,
    ok,
    city,
    needed,
  } = plan(s);
  const [name] = EXAMS[i],
    free = remaining - travel,
    focus = gap.findIndex((n) => n > 0);
  const go = (a: "wait" | "term") =>
    change(journey(s, a), a === "wait" ? "候考" : "温书");
  const [enteredPaper] = useState(i);
  const atHall = exam && (locked || enteredPaper === i) && !travel;
  const enter = () => {
    change(admit(s, dest));
    set("trial");
  };
  if (map)
    return (
      <RouteMap
        state={s}
        close={() => showMap(false)}
        apply={(next) => {
          showMap(false);
          change(next, "驿站行程");
        }}
      />
    );
  const send = (moves: number[]) => {
    const next = submitPaper(s, course, moves);
    change(next, course === null ? name : "书斋");
    set("dates");
    select(null);
  };
  if (view === "trial" || course !== null)
    return (
      <PaperRoom
        state={s}
        course={course}
        cancel={() => {
          if (course === null && s.voyage) {
            const next = structuredClone(s);
            delete next.voyage!.admitted;
            change(next);
          }
          set(course !== null ? "books" : "dates");
          select(null);
        }}
        send={send}
      />
    );
  return (
    <section className="scholar-desk">
      <aside
        style={{
          backgroundImage:
            "linear-gradient(180deg,#0d272450,#0b2222 51%),url(" +
            backgrounds.river +
            ")",
        }}
      >
        <div className="scholar-id">
          <small>
            {lands[c.home][0]} · {lands[c.home][1]}籍
          </small>
          <h2>{s.player.name}</h2>
          <span>
            {s.player.age} 岁　／　底分 {foundation(s)}
          </span>
          <img
            src={
              portraits[
                s.player.gender === "male"
                  ? "ordinary-clerk"
                  : "ordinary-scholar"
              ]
            }
            alt=""
          />
        </div>
        <ol>
          {["县试", "府试", "院试", "科试", "乡试", "会试", "殿试"].map(
            (title, j) => {
              const from = [0, 1, 2, 3, 4, 7, 10][j],
                to = [1, 2, 3, 4, 7, 10, 11][j];
              return (
                <li
                  key={title}
                  aria-current={from <= i && i < to ? "step" : undefined}
                >
                  <span>{i >= to ? "✓" : "一二三四五六七"[j]}</span>
                  <b>{title}</b>
                  <small>
                    {i >= to
                      ? p.marks.slice(from, to).join(" / ")
                      : i >= from
                        ? "本场"
                        : [
                            "二月",
                            "四月",
                            "六月",
                            "科年七月",
                            "科年八月",
                            "次年二月",
                            "次年三月",
                          ][j]}
                  </small>
                </li>
              );
            },
          )}
        </ol>
        <div className="scholar-loc">
          <MapPin size={17} />
          {here(s).name}
        </div>
      </aside>
      <article>
        <div className="study-head">
          <div>
            <small>{seasonDate(s)}</small>
            <h1>
              {view === "books"
                ? "静心书斋"
                : atHall
                  ? route[dest][0]
                  : "赴试行程"}
            </h1>
          </div>
          {view === "books" ? (
            <button onClick={() => set("dates")}>
              <ArrowLeft size={16} />
              返回考历
            </button>
          ) : (
            !locked &&
            !atHall && (
              <button onClick={() => set("books")}>
                <BookOpen size={17} />
                前往书斋
              </button>
            )
          )}
        </div>
        {view === "dates" ? (
          <>
            <div
              className="sitting"
              style={{
                backgroundImage:
                  "linear-gradient(90deg,#102928fa 5%,#102928bb 56%,#12262142),url(" +
                  backgrounds.court +
                  ")",
              }}
            >
              <small>下 一 场　 ／　 {kind}</small>
              <h2>
                {name}{" "}
                <em>
                  {remaining ? "距开考 " + remaining + " 个月" : "本月开考"}
                </em>
              </h2>
              <div>
                <CalendarDays size={16} />
                {displayMonth(Math.floor(date / 30) + 1)}
              </div>
              <div>
                <MapPin size={16} />
                {route[dest][0]}
                {travel
                  ? "　·　须赴" + atlas.find((a) => a.id === city)?.name
                  : "　·　已抵达"}
              </div>
            </div>
            <div className="journey-route">
              {route.map(([place], j) => (
                <div
                  key={place}
                  data-on={examCity(c.home, j) === here(s).id}
                  data-next={dest === j}
                >
                  <i />
                  {["县署", "府署", "试院", "省闱", "京师", "宫城"][j]}
                </div>
              ))}
            </div>
            <div className="entry-stats">
              {subjects.map((k, j) => (
                <div key={k} data-short={!!gap[j]}>
                  {subjectNames[j]} <b>{s.player.abilities[k]}</b> /{" "}
                  {minimum[j] || "免核"} {gap[j] > 0 && <em>差 {gap[j]}</em>}
                </div>
              ))}
            </div>
            <div className="camp-report" role="status">
              {p.feedback ||
                "先生来信　先补齐课业，再按月去当地考场。出城请提早一个月安排行程。 "}
            </div>
            <div className="study-head next-journey">
              <p>
                {s.voyage?.to
                  ? "已定行程，下月到" +
                    atlas.find((a) => a.id === s.voyage?.to)?.name
                  : focus >= 0
                    ? "尚缺" +
                      subjectNames[focus] +
                      gap[focus] +
                      "点，去书斋研习。"
                    : i === 10
                      ? "礼部验引，随班入殿。"
                      : needed > 1
                        ? "三场连考，每卷占一时段。须在清晨或晌午入闱。"
                        : "本月一场，交卷占一个时段。"}
              </p>
              {locked || (atHall && ok) ? (
                <button className="jade-act" onClick={enter}>
                  <Stamp size={18} />
                  入场应试
                </button>
              ) : travel || s.voyage?.to ? (
                <button className="jade-act" onClick={() => showMap(true)}>
                  <Footprints size={18} />
                  地图行程
                </button>
              ) : focus >= 0 ? (
                <button className="jade-act" onClick={() => set("books")}>
                  补习课业
                </button>
              ) : remaining > 0 ? (
                <button className="jade-act" onClick={() => go("wait")}>
                  候至考月
                  <ChevronRight size={17} />
                </button>
              ) : (
                <button className="jade-act" onClick={back}>
                  返回城中 ·{" "}
                  {needed > s.ap
                    ? "错过入闱时辰"
                    : i === 10
                      ? "前往礼部贡院"
                      : "前往" + route[dest][0]}
                </button>
              )}
            </div>
          </>
        ) : (
          <>
            <p>
              每课一个时段，解对加七点，其余加三点。学识可抵挡墨雨，政务增加用印次数，洞察增加迷阵步数、减缓墨雨。
            </p>
            <div className="study-cards">
              {STUDIES.map(([title, label, key], j) => (
                <button
                  key={key}
                  onClick={() => select(j)}
                  style={{
                    backgroundImage:
                      "linear-gradient(0deg,#0b2121 8%,#0b212144 98%),url(" +
                      [backgrounds.home, backgrounds.office, backgrounds.river][
                        j
                      ] +
                      ")",
                  }}
                >
                  <small>{["经", "治", "义"][j]}</small>
                  <b>{title}</b>
                  <span>
                    {label} {s.player.abilities[key]}　
                    {gap[j] ? "欠 " + gap[j] : "达标"}
                  </span>
                </button>
              ))}
            </div>
            <div className="camp-report">
              {name}　·　{displayMonth(Math.floor(date / 30) + 1)}　／　
              {free < 0
                ? "本期已赶不上，请安排下科行程。"
                : free === 0
                  ? "本期在即，请预留入场时段。"
                  : "还可从容研习。"}
            </div>
            <div className="study-head next-journey">
              <p>随塾温书占一个时段，三门各加一点。</p>
              <button onClick={() => go("term")}>随塾温书</button>
            </div>
          </>
        )}
      </article>
    </section>
  );
}
function PaperRoom({
  state: s,
  course,
  cancel,
  send,
}: {
  state: CareerState;
  course: number | null;
  cancel: () => void;
  send: (n: number[]) => void;
}) {
  const p = s.prologue as Scholar;
  const [moves, set] = useState<number[]>([]),
    [running, run] = useState(false),
    [lane, steer] = useState(2),
    [slow, assist] = useState(false),
    [stepper, pace] = useState(false);
  const { i, kind, c, route, remaining, travel } = plan(s),
    q = course !== null || [0, 4, 10].includes(i) ? paper(p, course) : null;
  const exam = course === null,
    type = exam ? kind : "研习",
    maze = type === "寻印迷阵" ? labyrinth(s, moves) : null,
    seal = type === "九宫印谜" ? sealGame(s, moves) : null,
    sky = type === "墨雨守卷" ? rain(s, moves) : null;
  const aimed = useRef(lane);
  aimed.current = lane;
  const paused = !!s.ui.panel,
    falling = sky && running && !paused && moves.length < sky.total;
  const canSubmit = maze
    ? maze.exit
    : seal
      ? moves.length > 0
      : sky
        ? moves.length === sky.total
        : moves.length === (q?.order ? 4 : 1);
  const append = (n: number) => {
    if (moves.length < 120) set([...moves, n]);
  };
  useEffect(() => {
    if (!sky || !falling) return;
    const timer = window.setTimeout(
      () => set((v) => [...v, aimed.current]),
      sky.interval * (slow ? 2 : 1),
    );
    return () => clearTimeout(timer);
  }, [falling, sky?.interval, moves.length, slow]);
  useEffect(() => {
    if (paused || (!sky && !maze)) return;
    const key = (e: KeyboardEvent) => {
      const d: Record<string, number> = {
        ArrowLeft: -1,
        ArrowRight: 1,
        ArrowUp: -7,
        ArrowDown: 7,
        KeyA: -1,
        KeyD: 1,
        KeyW: -7,
        KeyS: 7,
      };
      const step = d[e.code];
      if (!step || e.ctrlKey || e.metaKey) return;
      e.preventDefault();
      if (sky && Math.abs(step) === 1)
        steer((n) => Math.max(0, Math.min(4, n + step)));
      if (maze) {
        const n = maze.pos + step;
        if (nextTo(maze.pos, n, 7) && maze.cells[n] && maze.cells[n] !== "#")
          append(n);
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  const wave = sky?.waves[moves.length];
  const reset = () => {
    set([]);
    run(false);
    steer(2);
  };
  return (
    <section className="paper-room">
      <div className="study-head">
        <div>
          <small>
            {exam ? route[c.site][0] : "静心书斋"}　／　{seasonDate(s)}
          </small>
          <h1>{exam ? EXAMS[i][0] + "　·　" + type : STUDIES[course][0]}</h1>
        </div>
        <button onClick={cancel}>
          <ArrowLeft size={16} />
          {exam ? "返回考历" : "返回书斋"}
        </button>
      </div>
      <div className="paper-frame">
        <aside>
          <GraduationCap size={34} />
          <h3>{exam ? "考官谕示" : "先生叮咛"}</h3>
          <p>
            {maze
              ? "点相邻地砖或用方向键走到出口，途中取两枚印。洞察越高，可用步数越多。超步会扣分。"
              : seal
                ? "按一格，同时翻转十字相邻的格子。把九格全部点亮。政务越高，容错次数越多。"
                : sky
                  ? "点五条墨道或用左右键移动笔锋。每波自动发射，迎击金字、避开朱墨，空道可躲。逐波推演可点击墨道逐拍前进。收满半数金字并守住卷面可得满分。"
                  : exam
                    ? EXAMS[i][2]
                    : q?.order
                      ? "按次序排好竹简，再点研习完毕。"
                      : "从三种处置里选一种。"}
          </p>
          <p>
            {exam
              ? "底分 " + foundation(s) + " ＋ 试艺 60 分"
              : remaining - travel <= 0
                ? "本期在即，请留意剩余时段。"
                : "研习一时段，答对 +7，研读 +3。"}
          </p>
          {exam && (
            <strong>
              {i === 10
                ? "一甲 92 · 状元 98"
                : (i < 4 ? "本场" : "三场平均") +
                  "须达 " +
                  threshold[i] +
                  " 分"}
            </strong>
          )}
        </aside>
        <article>
          {maze ? (
            <>
              <div className="maze">
                {Array.from(maze.cells, (v, j) => (
                  <button
                    key={j}
                    aria-label={"地砖" + j}
                    data-current={j === maze.pos}
                    data-tile={v}
                    data-visited={moves.includes(j)}
                    disabled={
                      !nextTo(maze.pos, j, 7) ||
                      v === "#" ||
                      moves.length >= 120
                    }
                    onClick={() => append(j)}
                  >
                    {maze.pos === j
                      ? "我"
                      : v === "#"
                        ? "山"
                        : v === "E"
                          ? "出"
                          : v === "S"
                            ? "始"
                            : moves.includes(j)
                              ? "·"
                              : v !== "."
                                ? "印"
                                : ""}
                  </button>
                ))}
              </div>
              <b>
                寻印 {maze.seals} / 2　·　步数 {moves.length} / {maze.budget}
              </b>
            </>
          ) : seal ? (
            <>
              <div className="seal-puzzle">
                {seal.lit.map((lit, j) => (
                  <button
                    key={j}
                    aria-label={"印格" + j}
                    aria-pressed={lit}
                    onClick={() => append(j)}
                  >
                    {"修身齐家治国平天下"[j]}
                  </button>
                ))}
              </div>
              <b>
                明印 {seal.lit.filter(Boolean).length} / 9　·　用印{" "}
                {moves.length} / {seal.budget}
              </b>
              <button
                disabled={
                  seal.hint === undefined ||
                  moves.length >=
                    Math.max(1, Math.floor(s.player.abilities.insight / 25))
                }
                onClick={() => append(seal.hint!)}
              >
                依印谱提示开局
              </button>
            </>
          ) : sky ? (
            <>
              <div
                className="rain-track"
                style={{ animationPlayState: falling ? "running" : "paused" }}
              >
                {[0, 1, 2, 3, 4].map((n) => (
                  <button
                    aria-label={"墨道" + (n + 1)}
                    data-wave={
                      !wave
                        ? ""
                        : wave.gold === n
                          ? "gold"
                          : wave.safe === n
                            ? "clear"
                            : "red"
                    }
                    key={n}
                    aria-pressed={lane === n}
                    onClick={() => {
                      steer(n);
                      if (stepper && wave) append(n);
                    }}
                  >
                    <span
                      key={moves.length}
                      style={{
                        animationDuration: sky.interval * (slow ? 2 : 1) + "ms",
                        animationPlayState: falling ? "running" : "paused",
                      }}
                    >
                      {!wave || wave.safe === n
                        ? ""
                        : wave.gold === n
                          ? "文"
                          : "墨"}
                    </span>
                    {lane === n && (
                      <>
                        <i />
                        <strong>笔</strong>
                      </>
                    )}
                  </button>
                ))}
              </div>
              <b>
                墨雨 {moves.length} / {sky.total}　金字 {sky.ink}　中墨{" "}
                {sky.hits}　学识抵消 {sky.shields} 次
              </b>
              {wave && (
                <div>
                  <button disabled={stepper} onClick={() => run(!running)}>
                    {running ? "暂歇" : "迎击墨雨"}
                  </button>{" "}
                  <button
                    aria-pressed={slow}
                    disabled={running}
                    onClick={() => assist(!slow)}
                  >
                    舒缓速度
                  </button>{" "}
                  <button
                    aria-pressed={stepper}
                    disabled={running}
                    onClick={() => pace(!stepper)}
                  >
                    逐波推演
                  </button>
                </div>
              )}
            </>
          ) : (
            q && (
              <>
                <h3>{q.title}</h3>
                {q.order && (
                  <div className="arrange">
                    {q.options.map((_, j) => (
                      <span key={j}>{q.options[moves[j]] || "·"}</span>
                    ))}
                  </div>
                )}
                <div className={q.order ? "bamboo" : "counsel"}>
                  {q.choices.map((n) => (
                    <button
                      key={n}
                      aria-pressed={moves.includes(n)}
                      onClick={() =>
                        set(
                          q.order
                            ? moves.includes(n)
                              ? moves.filter((v) => v !== n)
                              : [...moves, n]
                            : [n],
                        )
                      }
                    >
                      {q.options[n]}
                    </button>
                  ))}
                </div>
                {q.order && <small>按顺序点选竹简，再点一次可撤回。</small>}
              </>
            )
          )}
        </article>
      </div>
      <div className="paper-buttons">
        <button onClick={reset}>
          <Undo2 size={16} />
          重新作答
        </button>
        <button
          className="jade-act"
          disabled={!canSubmit}
          onClick={() => send(moves)}
        >
          {exam ? "交卷" : "研习完毕"} <Scroll size={17} />
        </button>
      </div>
    </section>
  );
}
