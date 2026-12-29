import { useState } from "react";
import { FirstTown, type FocusRoom } from "./FirstTown";
import { insideSeries, seasonDate } from "../journey";
import { missions } from "../frontier";
import { ScholarDesk } from "./ScholarDesk";
import { ChevronRight, Menu, Save } from "lucide-react";
import type { CareerState } from "../types";
import { appoint, degrees, EXAMS, honours, type Origin } from "../origins";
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
  const [room, enter] = useState<FocusRoom | null>(null);
  const required = civil
    ? insideSeries(p.marks.length) || p.marks.length >= 11
    : !!p.battle || p.stage >= missions.length;
  function back() {
    const n = structuredClone(s);
    if (n.voyage) delete n.voyage.admitted;
    n.ui.scene = "town";
    enter(null);
    props.change(n);
  }
  if (!required && !room && s.voyage?.admitted === undefined)
    return <FirstTown {...props} enter={enter} />;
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
          <small>{seasonDate(s)}</small>
          <b>
            {s.player.name}　·　
            {award
              ? "金榜题名"
              : civil
                ? degrees(p.marks)
                : ranks[rankOf(p.stage)]}
          </b>
        </div>
        {!required && <button onClick={back}>返回城镇</button>}
        {!(!civil && p.battle) && (
          <button onClick={() => open("profile")}>个人属性</button>
        )}
        <button onClick={() => open("save")}>
          <Save size={16} />
          生涯卷宗
        </button>
        <button onClick={() => open("menu")}>
          <Menu size={18} />
          菜单
        </button>
      </header>
      {civil ? (
        <Academy
          {...props}
          p={p}
          books={room === "books"}
          exam={
            room === "exam" ||
            insideSeries(p.marks.length) ||
            s.voyage?.admitted !== undefined
          }
          back={back}
        />
      ) : (
        <Barracks {...props} p={p} practice={room === "practice"} />
      )}
    </main>
  );
}
function Academy({
  state: s,
  p,
  change,
  books,
  exam,
  back,
}: Props & {
  exam: boolean;
  back: () => void;
  books: boolean;
  p: Extract<Origin, { path: "civil" }>;
}) {
  const i = p.marks.length;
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
  return (
    <ScholarDesk
      exam={exam}
      back={back}
      books={books}
      state={s}
      p={p}
      change={change}
    />
  );
}
