import { useState, useEffect } from "react";
import { ChevronRight } from "lucide-react";
import { POSITIONS, FOCUSES } from "../catalog";
import type { CareerState } from "../types";
import { displayMonth, worldMonth, here, plan } from "../journey";
import { missions } from "../frontier";
import { EXAMS, degrees, honours } from "../origins";
import { portraits, backgrounds } from "./assets";
import { Scenery } from "./Scenes";
import { promotionMerit } from "../military";

function goal(s: CareerState) {
  const p = s.prologue;
  if (p?.path === "civil") {
    if (p.marks.length === 11) return "金榜题名，领旨赴任";
    const t = plan(s);
    return (
      EXAMS[t.i][0] +
      " · " +
      displayMonth(Math.floor(t.date / 30) + 1) +
      "，" +
      t.route[t.dest][0] +
      "。" +
      (t.travel
        ? "请提前一月动身。"
        : t.gap.some(Boolean)
          ? "到书斋补齐课业。"
          : t.ok
            ? "本月可入场。"
            : "已在考地，可继续研习。")
    );
  }
  if (p) return missions[p.stage]?.guide ?? "交还令箭，接受军职";
  const m = s.expansion!.military.office;
  if (!s.player.positionId)
    return m
      ? "军功 " +
          s.player.militaryMerit +
          " / " +
          promotionMerit(m.level) +
          "，清晨入帐整军。"
      : "在任用中查阅复职机会。";
  const next =
      POSITIONS[POSITIONS.findIndex((x) => x.id === s.player.positionId) + 1],
    g = s.expansion!.government;
  return (
    (g.locationId !== g.officeLocationId
      ? "先返回任所。"
      : "清晨到衙门处理请托与来文。") +
    (next
      ? "下任目标 " +
        next.name +
        " · 任期 " +
        s.player.tenure +
        "/" +
        next.minTenure +
        " 月，办结 " +
        s.player.completedTasks +
        "/" +
        next.minCompleted +
        " 件，信任 " +
        s.player.trust +
        "/" +
        next.minTrust +
        "。"
      : "核阅朝议，维持民心与朝局。")
  );
}
export type Beat = {
  title: string;
  eyebrow: string;
  line: string;
  art: string | number;
  type?: string;
  stats?: string[];
  goal?: string;
};
export function passages(old: CareerState, n: CareerState, base: CareerState) {
  const beats: Beat[] = [],
    p = n.prologue;
  if (
    p?.path === "civil" &&
    old.prologue?.path === "civil" &&
    p.marks.length > old.prologue.marks.length
  ) {
    const m = p.marks,
      count = m.length;
    if ([3, 7, 10].includes(count)) {
      const title =
        count === 3
          ? "秀才"
          : degrees(m)
              .split(" · ")
              .at(-1)!
              .replace("解元", "举人 · 解元")
              .replace("会元", "贡士 · 会元");
      beats.push({
        title,
        eyebrow: "捷报入门　／　获得称号",
        line:
          n.player.name +
          "　" +
          (count === 3
            ? "院试取中，录为生员。先生赠你一管新笔，嘱你早备科试。"
            : count === 7
              ? "秋榜有名，今为举人。备好行囊，来春赴京。"
              : "杏榜题名，擢为贡士。三月听传，入殿对策。"),
        type: "honour",
        art: count === 3 ? backgrounds.town : count === 7 ? 2 : 3,
      });
    }
    if (count === 11 && honours(m).triple)
      beats.push({
        title: "连中三元",
        eyebrow: "解元　◆　会元　◆　状元",
        type: "triple",
        line: "秋闱折桂，春闱夺魁，御笔又点第一。三榜同书一人之名，传胪声出午门，沿街花落如雨。",
        art: portraits["golden-procession"],
      });
  }
  for (const h of n.history.slice(old.history.length)) {
    const tag = h.text.match(/^【(有喜|喜脉|待产|添丁|游园|月下)】/);
    if (tag) {
      if (tag[1] === "添丁")
        beats.push({
          title: "灯火未眠",
          eyebrow: "后院　／　三更",
          line: "窗纸上映着稳婆来去的影子。天边露出一线白，屋里忽然传出一声清亮的啼哭。",
          art: 5,
        });
      beats.push({
        title: tag[1],
        eyebrow: "家书　／　" + n.player.name + "家",
        line: h.text.slice(tag[0].length),
        art: tag[1] === "添丁" ? 4 : tag[1] === "游园" ? 1 : 5,
      });
    }
  }
  if (worldMonth(n) > worldMonth(old)) {
    const trip = !!old.voyage?.to;
    const delta = (x: number) => (x > 0 ? "+" + x : String(x));
    const stats = [
      "家财 " +
        n.treasury.household +
        " 两（" +
        delta(n.treasury.household - base.treasury.household) +
        "）",
      "压力 " +
        n.player.stress +
        "（" +
        delta(n.player.stress - base.player.stress) +
        "）",
      ...FOCUSES.filter(
        (f) => n.player.abilities[f.id] !== base.player.abilities[f.id],
      ).map(
        (f) =>
          f.name +
          " " +
          delta(n.player.abilities[f.id] - base.player.abilities[f.id]),
      ),
    ];
    if (!p) {
      const rows = n.monthlyLedger.filter((x) => x.month >= base.month);
      stats.push(
        "俸禄 " + rows.reduce((a, r) => a + r.salary, 0) + " 两",
        "地方收入 " + rows.reduce((a, r) => a + r.countyIncome, 0) + " 两",
        "新办结 " +
          (n.player.completedTasks - base.player.completedTasks) +
          " 件",
        "信任 " + n.player.trust,
      );
    } else
      stats.push(
        p.path === "civil"
          ? "封卷 " + p.marks.length + " / 11"
          : "军功 " + n.player.militaryMerit,
      );
    beats.push({
      title: displayMonth(worldMonth(n)),
      eyebrow: trip
        ? here(old).name + "　→　" + here(n).name
        : "月结　／　" + here(n).name,
      type: trip ? "journey" : "month",
      line: trip
        ? "车轮辘辘，城关渐近。清晨抵达" + here(n).name + "。"
        : "更鼓歇，晓色入城。" +
          (worldMonth(n) - worldMonth(old) > 1
            ? "共过 " + (worldMonth(n) - worldMonth(old)) + " 个月。"
            : ""),
      stats,
      goal: goal(n),
      art: trip ? 7 : here(n).id === "capital" ? 3 : backgrounds.town,
    });
  }
  return beats;
}
export function Passage({
  beats,
  close,
}: {
  beats: Beat[];
  close: () => void;
}) {
  const [i, set] = useState(0),
    beat = beats[i];
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === "Escape" || e.key === "Enter") next();
    };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  });
  function next() {
    if (i + 1 < beats.length) set(i + 1);
    else close();
  }
  if (!beat) return null;
  return (
    <section
      key={i}
      role="dialog"
      aria-label={beat.stats ? "月结回顾" : beat.title}
      className={"career-film " + (beat.type ?? "story")}
    >
      {typeof beat.art === "number" ? (
        <Scenery area={beat.art} />
      ) : (
        <div
          className="film-art"
          style={{ backgroundImage: "url(" + beat.art + ")" }}
        />
      )}
      {beat.type === "triple" && (
        <div className="triple-rings">
          {["解元", "会元", "状元"].map((x) => (
            <strong key={x}>{x}</strong>
          ))}
        </div>
      )}
      <article>
        <small>{beat.eyebrow}</small>
        <h1>{beat.title}</h1>
        <p>{beat.line}</p>
        {beat.stats && (
          <>
            <div>
              {beat.stats.map((x) => (
                <span key={x}>{x}</span>
              ))}
            </div>
            <p>
              <b>主线任务　</b>
              {beat.goal}
            </p>
          </>
        )}
        <button onClick={next}>
          {i + 1 < beats.length ? "继续" : beat.stats ? "启程" : "收下"}
          <ChevronRight size={17} />
        </button>
      </article>
    </section>
  );
}
