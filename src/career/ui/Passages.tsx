import { HistoricalText } from "./HistoricalName";
import { fullOfficeName } from "../mandate";
import { nextGrade, gradeGoal, grade, salaryFor } from "../grades";
import { stamina, silver } from "../vitality";
import { useState, useEffect } from "react";
import { ChevronRight } from "lucide-react";
import { POSITIONS, FOCUSES, nextCivil, RANKS } from "../catalog";
import type { CareerState } from "../types";
import { displayMonth, worldMonth, here, plan } from "../journey";
import { missions } from "../frontier";
import { EXAMS, degrees, honours } from "../origins";
import { portraits, backgrounds } from "./assets";
import { Scenery } from "./Scenes";
import { promotionMerit } from "../military";

function goal(s: CareerState, overdue = 0) {
  if (s.expansion?.life.ending) return "本代生涯已落笔，返回城中查看终章。";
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
  const next = nextGrade(s),
    g = s.expansion!.government;
  return (
    (g.locationId !== g.officeLocationId
      ? "先返回任所。"
      : overdue
        ? "有 " + overdue + " 件旧卷逾期，清晨先核阅奏疏。"
        : "清晨上值，查阅奏疏或接见来人。") +
    (next
      ? "下阶目标 " +
        gradeGoal(s) +
        " · 任期 " +
        s.player.tenure +
        "/" +
        next.minTenure +
        " 月，政务 " +
        s.player.abilities.administration +
        "/" +
        next.minAbility +
        "，办结 " +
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
  stats?: { label: string; value: number; unit?: string; change?: number }[];
  season?: number;
  period?: string;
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
  const oldLevel = POSITIONS.findIndex((p) => p.id === old.player.positionId),
    level = POSITIONS.findIndex((p) => p.id === n.player.positionId);
  if (
    !p &&
    !old.prologue &&
    oldLevel >= 0 &&
    level >= 0 &&
    (level > oldLevel || grade(n) > grade(old))
  ) {
    const post = POSITIONS[level];
    if (n.expansion?.government.affairs?.praised === n.month)
      beats.push({
        type: "honour",
        title: "一心为公",
        eyebrow: "府台嘉奖　／　特旨加阶",
        line: "库簿之上，有一笔俸银从私宅送来。上官合卷而叹，守土者肯先倾己囊，当为天下表。",
        art: backgrounds.office,
      });
    beats.push({
      type: "commission",
      title: RANKS[grade(n)].name + " · " + fullOfficeName(n),
      eyebrow: "吏部奉敕　／　升迁委任书",
      line:
        "兹授 " +
        n.player.name +
        " 为" +
        fullOfficeName(n) +
        "，" +
        post.responsibilities.join("、") +
        "。月俸 " +
        salaryFor(n) +
        " 两。望夙夜在公，不负所托。",
      art: backgrounds.court,
    });
  }
  for (const h of n.history.slice(old.history.length)) {
    if (h.id.startsWith("rest-")) {
      const stories: Record<string, [string, string, string, string]> = {
        休息一会: [
          "小庭听竹",
          "茶烟拂案，竹影从窗纸上慢慢移过。小憩片刻，肩头也松快了。",
          backgrounds.home,
          "rest",
        ],
        睡一整天: [
          "一枕春酣",
          "掩了书卷，放下帐帘。梦里漏尽更残，醒时已闻邻家鸡鸣。",
          backgrounds.home,
          "sleep",
        ],
        用餐: [
          "炉边新炊",
          "跑堂端来一碗热汤，两碟时蔬。喝到碗底，风尘也散了。",
          backgrounds.inn,
          "meal",
        ],
        住店: [
          "客舍听雨",
          "掌柜提灯领你上楼。夜雨敲瓦，一盏孤灯渐渐熄了。",
          backgrounds.inn,
          "inn",
        ],
      };
      const [title, line, art, type] = stories[h.text.split(" · ")[0]];
      beats.push({ title, eyebrow: h.text, line, art, type });
    }
    if (h.text.startsWith("赈济"))
      beats.push({
        title: "四方驰援",
        eyebrow: "灾情急报　／　拨银",
        line: h.text + " 差役领命出城，第一批物资在日落前送到了。",
        art: backgrounds.river,
      });
    if (h.text.startsWith("御史弹劾") || h.text.startsWith("上官保奏"))
      beats.push({
        title: n.expansion?.life.ending
          ? "秋后问斩"
          : n.player.positionId
            ? "从宽议处"
            : "革职归田",
        eyebrow: "刑部结案",
        line: h.text,
        art: n.player.positionId ? backgrounds.court : backgrounds.home,
      });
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
    const trip = !!old.voyage?.to || here(old).id !== here(n).id;
    const overdue =
      n.monthlyLedger
        .filter((x) => x.month >= base.month)
        .reduce((sum, x) => sum + x.overdueTaskIds.length, 0) +
      (n.expansion?.government.dockets.filter(
        (d) =>
          d.status === "overdue" &&
          d.dueMonth >= base.month &&
          d.officeId === n.player.positionId,
      ).length ?? 0);
    const stats: NonNullable<Beat["stats"]> = [
      {
        label: "家财",
        value: n.treasury.household,
        unit: "两",
        change: n.treasury.household - base.treasury.household,
      },
      {
        label: "健康",
        value: n.player.health,
        change: n.player.health - base.player.health,
      },
      {
        label: "体力",
        value: stamina(n),
        change: stamina(n) - stamina(base),
      },
    ];
    if (!p) {
      const rows = n.monthlyLedger.filter((x) => x.month >= base.month);
      stats.push(
        {
          label: "俸禄",
          value: rows.reduce((a, r) => a + r.salary, 0),
          unit: "两",
        },
        n.player.positionId
          ? {
              label: "公款实支",
              value: rows.reduce(
                (a, r) =>
                  a +
                  (r.publicPaid ?? 0) +
                  r.countyExpense +
                  (r.nationalExpense ?? 0),
                0,
              ),
              unit: "两",
            }
          : { label: "军功", value: n.player.militaryMerit },
        n.player.positionId
          ? {
              label: "新办结",
              value: n.player.completedTasks - base.player.completedTasks,
              unit: "件",
            }
          : { label: "信任", value: n.player.trust },
      );
    } else {
      const topics =
        p.path === "civil"
          ? ["learning", "administration", "insight"]
          : ["leadership", "insight", "administration"];
      for (const id of topics) {
        const f = FOCUSES.find((x) => x.id === id)!;
        stats.push({
          label: f.name,
          value: n.player.abilities[f.id],
          change: n.player.abilities[f.id] - base.player.abilities[f.id],
        });
      }
    }
    beats.push({
      title: displayMonth(worldMonth(n)),
      season: Math.floor(((worldMonth(n) - 1) % 12) / 3),
      period: displayMonth(worldMonth(old)) + " · 月结",
      eyebrow: trip
        ? here(old).name + "　→　" + here(n).name
        : here(n).name + " · 清晨",
      type: trip ? "journey" : "month",
      line: trip
        ? "车轮辘辘，城关渐近。清晨抵达" + here(n).name + "。"
        : "更鼓歇，晓色入城。" +
          (worldMonth(n) - worldMonth(old) > 1
            ? "共过 " + (worldMonth(n) - worldMonth(old)) + " 个月。"
            : ""),
      stats,
      goal: goal(n, overdue),
      art: portraits["moon-calendar"],
    });
  }
  if (
    n.history
      .slice(old.history.length)
      .some((h) => h.text.startsWith("正式平调"))
  ) {
    const office = fullOfficeName(n);
    beats.push(
      {
        title: "奉旨平调",
        eyebrow: "上官宣敕　／　委任状",
        type: "commission",
        line:
          "奉吏部敕命，调 " +
          n.player.name +
          " 任 " +
          office +
          "，品秩照旧。交割清册，即日启行。",
        art: backgrounds.court,
      },
      {
        title: "领命谢恩",
        eyebrow: n.player.name + "　／　拜领官印",
        line: "臣谨领命。前任所托，已付案牍。此去必勤勉守土，不负所授。",
        art: backgrounds.office,
        type: "honour",
      },
      {
        title: office,
        eyebrow: "入境　／　履新",
        line: "驿马穿过晨雾，新任的属吏在城门外迎候。官署库钥、辖境图册，皆已点交。",
        art: backgrounds.town,
      },
    );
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
  if (beat.stats && beat.season !== undefined) {
    const k = beat.season;
    return (
      <section
        className={"career-film almanac " + beat.type}
        role="dialog"
        aria-label="月结回顾"
        key={i}
        data-season={k}
      >
        <div
          className="seasonscape"
          style={{
            backgroundImage: "url(" + beat.art + ")",
            backgroundPosition:
              (k % 2 ? "99.7%" : "0.3%") + " " + (k >= 2 ? "99.7%" : "0.3%"),
          }}
        />
        {beat.type === "journey" && <Scenery area={7} />}
        <div aria-hidden className="weather">
          {Array.from({ length: 28 }, (_, j) => (
            <i
              key={j}
              style={{
                left: ((j * 37) % 103) + "%",
                animationDelay: -((j * 1.73) % 6) + "s",
                animationDuration: (k === 1 ? 1 : 4) + (j % 4) * 0.7 + "s",
              }}
            />
          ))}
        </div>
        <div className="season-title">
          {["春水初生", "荷风入夏", "一叶知秋", "雪满长桥"][k]}{" "}
          <em>{beat.type === "journey" ? "行旅" : "岁时"}</em>
        </div>
        <section className="month-scroll">
          <header>
            <div>
              <small>{beat.period}</small>
              <h1>
                <HistoricalText text={beat.title} />
              </h1>
            </div>
            <strong>{"春夏秋冬"[k]}</strong>
          </header>
          <p>
            <HistoricalText text={beat.line} />
          </p>
          <dl>
            {beat.stats.map((x) => (
              <div key={x.label}>
                <dt>{x.label}</dt>
                <dd>
                  {x.unit === "两" ? silver(x.value) : x.value.toLocaleString()}
                  <span>{x.unit}</span>
                  {!!x.change && (
                    <em className={x.change < 0 ? "debit" : ""}>
                      {x.change > 0 ? "+" : ""}
                      {x.unit === "两" ? silver(x.change) : x.change}
                    </em>
                  )}
                </dd>
              </div>
            ))}
          </dl>
          <aside>
            <b>主线任务</b>
            <p>{beat.goal}</p>
          </aside>
          <footer>
            <HistoricalText text={beat.eyebrow} />
            <button onClick={next}>
              启程 <ChevronRight size={16} />
            </button>
          </footer>
        </section>
      </section>
    );
  }
  return (
    <section
      key={i}
      role="dialog"
      aria-label={beat.title}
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
        {beat.type === "commission" && (
          <span className="royal-stamp">
            敕命
            <br />
            之宝
          </span>
        )}
        <small>
          <HistoricalText text={beat.eyebrow} />
        </small>
        <h1>
          <HistoricalText text={beat.title} />
        </h1>
        <p>
          <HistoricalText text={beat.line} />
        </p>
        <button onClick={next}>
          {i + 1 < beats.length ? "继续" : "收下"}
          <ChevronRight size={17} />
        </button>
      </article>
    </section>
  );
}
