import { useState } from "react";
import { BookOpen, ChevronRight, Menu, Save, Undo2 } from "lucide-react";
import type { CareerState } from "../types";
import {
  appoint,
  degrees,
  EXAMS,
  foundation,
  honours,
  paper,
  STUDIES,
  submitPaper,
  threshold,
  type Origin,
} from "../origins";
import { ranks, rankOf } from "../frontier";
import { Barracks } from "./FrontierView";
import { backgrounds, portraits } from "./assets";

export type Props = {
  state: CareerState;
  open: (panel: string) => void;
  change: (s: CareerState, checkpoint?: string) => void;
};
export function OriginView(props: Props) {
  const { state: s, open } = props,
    p = s.prologue!,
    civil = p.path === "civil";
  const scene = civil
    ? p.marks.length >= 10
      ? backgrounds.court
      : p.marks.length >= 7
        ? backgrounds.office
        : p.marks.length >= 4
          ? backgrounds.town
          : backgrounds.home
    : portraits.watchfire;
  const award = civil && p.marks.length === EXAMS.length;
  return (
    <main
      className={"origin-screen " + p.path + (award ? " laureate" : "")}
      inert={!!s.ui.panel}
      style={{
        backgroundImage:
          "url(" + (award ? portraits["golden-procession"] : scene) + ")",
      }}
    >
      <header>
        <div>
          <small>大晟　/　启程</small>
          <b>
            {s.player.name}　·　
            {award
              ? "金榜题名"
              : civil
                ? degrees(p.marks)
                : ranks[rankOf(p.stage)]}
          </b>
        </div>
        <button onClick={() => open("save")}>
          <Save size={16} />
          生涯卷宗
        </button>
        <button onClick={() => open("menu")}>
          <Menu size={18} />
          菜单
        </button>
      </header>
      {civil ? <Academy {...props} p={p} /> : <Barracks {...props} p={p} />}
    </main>
  );
}
function Academy({
  state: s,
  p,
  change,
}: Props & { p: Extract<Origin, { path: "civil" }> }) {
  const [study, setStudy] = useState<number | null>(null),
    [picks, setPicks] = useState<number[]>([]);
  const i = p.marks.length,
    base = foundation(s);
  if (i === EXAMS.length) {
    const h = honours(p.marks);
    return (
      <section className="gold-list">
        <div className="spring-rain" aria-hidden>
          {Array.from({ length: 36 }, (_, i) => (
            <i
              key={i}
              style={{
                left: ((i * 37) % 100) + "%",
                animationDelay: -i * 0.43 + "s",
                animationDuration: 6 + (i % 6) + "s",
              }}
            />
          ))}
        </div>
        <div className="edict">
          <div className="proclaim">琼 林 春 宴　◆　传 胪 唱 名</div>
          <div className="winner">
            {s.player.name}
            <span>{h.award}</span>
          </div>
          <h2 className={h.first ? "" : "jinshi"}>
            {h.first ? h.title : h.title.split(" · ")[1]}
            <em>
              {h.title === "状元" &&
              degrees(p.marks).includes("解元") &&
              degrees(p.marks).includes("会元")
                ? "连中三元"
                : h.first
                  ? "御笔钦点"
                  : h.title.slice(0, 2)}
            </em>
          </h2>
          <p>{h.first ? "敕授从六品　郡属功曹" : "敕授正七品　临川县令"}</p>
          <button
            className="edict-go"
            onClick={() => change(appoint(s), "金榜赴任")}
          >
            领旨赴任 <ChevronRight size={22} />
          </button>
          <details>
            <summary>展阅金榜与御批</summary>
            <strong>
              {degrees(p.marks)}　·　总评 {h.score} 分
            </strong>
            <p>{p.feedback}</p>殿试六成，会试二成半，乡试一成半。
          </details>
        </div>
      </section>
    );
  }
  const q = paper(p, study),
    [exam, place, note] = EXAMS[i];
  function switchTo(n: number | null) {
    setStudy(n);
    setPicks([]);
  }
  const group = [3, 4, 7, 10].filter((n) => i >= n).length;
  return (
    <section className="academy">
      <aside>
        <small>功 名 路　/　{String(i + 1).padStart(2, "0")} · 11</small>
        <h1>{exam}</h1>
        <p>{place}</p>
        <ol>
          {["童试", "科试", "乡试", "会试", "殿试"].map((title, j) => (
            <li
              key={title}
              aria-current={group === j ? "step" : undefined}
              data-done={j < group}
            >
              <span>{j < group ? "✓" : j + 1}</span>
              {title}
              <small>
                {["县 · 府 · 院", "取资格", "举人", "贡士", "进士"][j]}
              </small>
            </li>
          ))}
        </ol>
        <p>{note}</p>
      </aside>
      <article>
        <div className="study-row">
          <button aria-pressed={study === null} onClick={() => switchTo(null)}>
            <BookOpen size={18} />
            应试 <small>底分 {base} / 40</small>
          </button>
          {STUDIES.map(([title, label, key], j) => (
            <button
              key={title}
              aria-pressed={study === j}
              onClick={() => switchTo(j)}
            >
              {title}
              <small>
                {label} {s.player.abilities[key]}
              </small>
            </button>
          ))}
        </div>
        <small>
          {study !== null
            ? "书斋 · 答对属性 +7，研习 +3，不耗行动"
            : i === 10
              ? "御前对策 · 一甲总评 92 分起，榜眼 95 分，状元 98 分"
              : (i >= 4 ? "三场均分" : "本场") +
                "须达 " +
                threshold[i] +
                " 分　·　答题最高 60 分，可先读书提高底分"}
        </small>
        <h3>{q.title}</h3>
        {q.order ? (
          <>
            <p>依次点选下方竹简，排好后交卷。点已选的竹简可撤回。</p>
            <div className="slip-line">
              {q.options.map((_, j) => (
                <span key={j}>{q.options[picks[j]] || "·"}</span>
              ))}
            </div>
          </>
        ) : (
          <p>从三策中择其一。留意题中要同时解决的难处。</p>
        )}
        <div className={q.order ? "slip-options" : "policy-options"}>
          {q.choices.map((n) => (
            <button
              key={n}
              aria-pressed={picks.includes(n)}
              onClick={() =>
                setPicks(
                  q.order
                    ? picks.includes(n)
                      ? picks.filter((v) => v !== n)
                      : [...picks, n]
                    : [n],
                )
              }
            >
              {q.options[n]}
            </button>
          ))}
        </div>
        <div className="career-button-row">
          <button
            className="career-primary"
            disabled={picks.length !== (q.order ? 4 : 1)}
            onClick={() => {
              change(
                submitPaper(s, study, picks),
                study !== null ? "书斋" : exam,
              );
              switchTo(null);
            }}
          >
            {study === null ? "交卷" : "研习完毕"}
          </button>
          <button onClick={() => switchTo(null)}>
            <Undo2 size={14} /> {study === null ? "重新作答" : "返回应试"}
          </button>
        </div>
        <div className="academy-note" role="status">
          {p.feedback ||
            "先生寄语　读书与做题都能增长才学。三门功课中，学识对底分的影响最大。"}
        </div>
        {i > 0 && (
          <small>
            封卷成绩　
            {p.marks.map((v, k) => (
              <span key={k} title={EXAMS[k][0]}>
                {v}　
              </span>
            ))}
          </small>
        )}
      </article>
    </section>
  );
}
