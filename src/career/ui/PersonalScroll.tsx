import { HistoricalName } from "./HistoricalName";
import { Backpack } from "lucide-react";
import { Bag } from "./Bag";
import { kinship } from "../household";
import { stamina, silver } from "../vitality";
import { fullOfficeName } from "../mandate";
import { Chronicle } from "./Years";
import { useListSort } from "../../ui/SortableTable";
import { officeFunds, seatName } from "../mandate";
import { Factions, CourtOffices, type CourtUpdate } from "./Factions";
import { timeOf, phases, worldMonth } from "../journey";
import { useState, type ReactNode } from "react";
import {
  BookOpen,
  BookUser,
  Castle,
  ChevronRight,
  CircleHelp,
  Coins,
  Crown,
  Flag,
  Heart,
  Landmark,
  Menu,
  Save,
  ScrollText,
  Shield,
  Users,
  UserRound,
} from "lucide-react";
import type { CareerState } from "../types";
import { BACKGROUNDS, FOCUSES, POSITIONS, RANKS } from "../catalog";
import { jointLevel, seniorCivil } from "../authority";
import { degrees } from "../origins";
import { ranks, rankOf } from "../frontier";
import { lands } from "../journey";
import { getLife, endingOptions } from "../life";
import { backgrounds, portraits } from "./assets";
import { strength } from "../../core/world";
import { PersonPortrait } from "./PersonPortrait";
import { dateLabel } from "./Primitives";

export function courtAccess(s: CareerState) {
  return (
    !s.prologue &&
    !!s.expansion &&
    (seniorCivil(s) || (s.expansion.military.office?.level ?? -1) >= jointLevel)
  );
}
export function identityOf(s: CareerState) {
  const p = s.prologue,
    army = s.expansion?.military.office;
  const pos = POSITIONS.find((v) => v.id === s.player.positionId);
  const rank = RANKS.find((v) => v.id === s.player.rankId)?.name;
  const identity = p
    ? p.path === "civil"
      ? degrees(p.marks).replace("生员", "秀才").split(" · ").at(-1)
      : ranks[rankOf(p.stage)]
    : [rank, fullOfficeName(s)].filter(Boolean).join(" · ");
  const martial = p ? p.path === "martial" : !!army && !pos;
  const portrait =
    portraits[
      s.player.gender === "female"
        ? "ordinary-scholar"
        : martial
          ? "huo-qubing"
          : "ordinary-clerk"
    ];
  return { identity, portrait, martial, army, pos };
}

export function SceneHeader({
  state: s,
  open,
  date,
  place,
  children,
}: {
  state: CareerState;
  open: (panel: string) => void;
  date: string;
  place: string;
  children?: ReactNode;
}) {
  const { identity, portrait } = identityOf(s);
  return (
    <header className="scene-head" inert={!!s.ui.panel}>
      <div className="player-tablet">
        <button
          className="portrait-seal"
          aria-label="个人属性"
          title="查看个人属性"
          onClick={() => open("profile")}
        >
          <img src={portrait} alt="" />
          <UserRound size={17} />
        </button>
        <div className="tablet-text">
          <small data-testid="career-date">
            {date}
            <i />
            {place}
          </small>
          <div>
            <strong>{s.player.name}</strong>
            <span>{identity}</span>
            <b>
              <Coins size={15} />
              {silver(s.treasury.household)} 两
            </b>
          </div>
        </div>
      </div>
      <div
        className="watch-clock"
        data-testid="career-ap"
        data-watch={s.ap}
        title={phases.join(" → ")}
      >
        <b>{timeOf(s)}</b>
        <span>
          {phases.map((name, i) => (
            <i aria-label={name} key={name} data-lit={4 - i <= s.ap} />
          ))}
        </span>
      </div>
      <div className="scene-tools">
        {children}
        {courtAccess(s) && (
          <button className="court-access" onClick={() => open("court")}>
            <Crown />
            局势
          </button>
        )}
        {!s.prologue && (
          <button onClick={() => open("help")}>
            <CircleHelp />
            指引
          </button>
        )}
        <button onClick={() => open("save")} title="存档与读档 · Ctrl S">
          <Save />
          {s.prologue ? "生涯卷宗" : "存档"}
        </button>
        <button aria-label="生涯菜单" onClick={() => open("menu")}>
          <Menu />
          菜单
        </button>
      </div>
    </header>
  );
}

const relation = {
  father: "父亲",
  mother: "母亲",
  spouse: "配偶",
  child: "子女",
};
export function PersonalScroll({
  state: s,
  family = false,
  commit,
}: {
  state: CareerState;
  family?: boolean;
  commit: (s: CareerState) => void;
}) {
  const [page, tab] = useState(family ? 1 : 0);
  const p = s.player,
    o = s.prologue,
    { identity, portrait, army, pos } = identityOf(s);
  const l = s.expansion?.life;
  const relatives = useListSort(
    l?.family ?? [],
    {
      姓名: (r) => r.name,
      年龄: (r) => (r.alive ? r.age : null),
      亲情: (r) => (r.alive ? r.affection : null),
      健康: (r) => (r.alive ? Math.round(r.health) : null),
    },
    "家书",
    page,
  );
  const facts = [
    ["姓名", p.name],
    ["年龄", p.age + " 岁"],
    ["身份", identity],
    [
      "功名",
      o?.path === "civil"
        ? degrees(o.marks).replace("生员", "秀才")
        : (s.history
            .find((h) => h.id === "civil-debut")
            ?.text.split("题名 · ")[1]
            ?.split("，授")[0]
            ?.replace("生员", "秀才") ?? "无"),
    ],
    ["出身", BACKGROUNDS.find((v) => v.id === p.background)?.name],
    ["家财", silver(s.treasury.household) + " 两"],
    [
      o ? "籍贯" : "任期",
      o
        ? lands[o.path === "civil" ? o.calendar.home : o.camp.home][0]
        : p.tenure + " 月",
    ],
  ];
  const record = [
    ["信任", p.trust],
    ["健康", Math.round(p.health)],
    ["体力", stamina(s)],
    ["政绩", p.merit],
    ["军功", p.militaryMerit],
    ["过失", p.discipline],
  ];
  const tabs = [
    ["属性", BookUser],
    ["家人", Heart],
    ["履历", ScrollText],
    ["任职", Flag],
    ["背包", Backpack],
  ] as const;
  return (
    <section className="personal-scroll">
      <nav>
        {tabs.map(([label, Icon], i) => (
          <button key={label} aria-pressed={page === i} onClick={() => tab(i)}>
            <Icon />
            {label}
          </button>
        ))}
      </nav>
      <article>
        {page === 4 ? (
          <Bag s={s} commit={commit} />
        ) : page === 0 ? (
          <>
            <h3>基本资料</h3>
            <div className="profile-facts">
              {facts.map(([key, v]) => (
                <span key={key}>
                  {key}
                  <b>{v}</b>
                </span>
              ))}
            </div>
            <h3>五维能力</h3>
            {FOCUSES.map(({ id, name }, i) => (
              <div className="stat-line" key={id}>
                <span>
                  {o?.path === "civil"
                    ? i === 0
                      ? "学识"
                      : i === 4
                        ? "洞察"
                        : name
                    : name}
                </span>
                <meter value={p.abilities[id]} max={100} />
                <b>{p.abilities[id]}</b>
              </div>
            ))}
            <h3>近况</h3>
            <div className="profile-facts">
              {record.map(([key, v]) => (
                <span key={key}>
                  {key}
                  <b>{v}</b>
                </span>
              ))}
            </div>
          </>
        ) : page === 1 ? (
          <>
            <h3>家书与亲属</h3>
            {relatives.controls}
            {relatives.rows.map((r) => (
              <p key={r.id}>
                <b>
                  {kinship(r)} · <HistoricalName name={r.name} />
                </b>
                　
                {r.alive
                  ? r.age +
                    " 岁　亲情 " +
                    r.affection +
                    "　健康 " +
                    Math.round(r.health)
                  : "已故"}
              </p>
            ))}
            <h3>往来故人</h3>
            <p>
              {s.people
                .filter((x) => x.met)
                .map((x) => x.name)
                .join("　") || "暂无相识"}
            </p>
          </>
        ) : page === 2 ? (
          <>
            <h3>生涯足迹</h3>
            {o?.path === "civil" && (
              <p>
                已交 {o.marks.length} 卷　{degrees(o.marks)}　研习{" "}
                {o.study.reduce((n, v) => n + v, 0)} 课
              </p>
            )}
            {o?.path === "martial" && (
              <p>
                {lands[o.camp.post][4]}营　胜 {o.stage} 战　同袍情谊{" "}
                {o.camp.bond}
              </p>
            )}
            {s.history.length ? (
              <Chronicle s={s} />
            ) : (
              <p>新卷初开，等待落笔。</p>
            )}
          </>
        ) : (
          <>
            <h3>任书与职掌</h3>
            {o ? (
              <p>
                {o.path === "civil"
                  ? "循考历赴试，殿试后按甲第授官。"
                  : "历经四章十二战，受印后指挥军团。"}
              </p>
            ) : (
              <>
                <p>文职　{pos ? fullOfficeName(s) : "未授文职"}</p>
                <p>武职　{army?.title ?? "未授军职"}</p>
                <p>办结公务　{p.completedTasks} 件</p>
                <p>授令军团　{army?.authorizedArmyIds.length ?? 0} 支</p>
                <p>现任正三品及以上文武官，可从右上角「局势」查阅朝廷形势。</p>
              </>
            )}
          </>
        )}
      </article>
      <figure style={{ backgroundImage: "url(" + backgrounds.home + ")" }}>
        <img src={portrait} alt={p.name + "立绘"} />
        <figcaption>
          {p.name}
          <small>{identity}</small>
        </figcaption>
      </figure>
    </section>
  );
}

export function CourtSituation({
  update,
  state: s,
  open,
}: {
  update: CourtUpdate;
  state: CareerState;
  open: (panel: string) => void;
}) {
  const [page, tab] = useState(0);
  const [selected, show] = useState(0);
  if (!courtAccess(s)) return <p>正三品及以上文武实职可阅朝廷局势。</p>;
  const l = getLife(s),
    p = s.player,
    m = s.expansion!.military;
  const { pos, army } = identityOf(s);
  const metrics = [
    {
      name: "朝廷",
      icon: Landmark,
      subtitle: "政治支持",
      value: l.politicalSupport,
      rows: [
        ["要职任期", l.importantMonths + " 个月"],
        ["朝廷信任", p.trust],
        ["个人过失", p.discipline],
      ],
      detail:
        "任书、施政抉择与朝中支持都会影响王朝转折。当前" +
        (l.powerful ? "已掌实权。" : "尚未掌握实权。"),
    },
    {
      name: "州县",
      icon: BookOpen,
      subtitle: "民生",
      value: s.county.livelihood,
      rows: [
        ["地方治安", s.county.security],
        ["水利工事", s.county.waterworks],
        ["地方文教", s.county.education],
      ],
      detail:
        seatName(s) +
        "库银 " +
        silver(officeFunds(s)) +
        " 两，已办结 " +
        p.completedTasks +
        " 件公务。",
    },
    {
      name: "军府",
      icon: Shield,
      subtitle: "统率",
      value: p.abilities.leadership,
      rows: [
        ["军功", p.militaryMerit],
        ["授权军团", (army?.authorizedArmyIds.length ?? 0) + " 支"],
        ["任所府库", silver(officeFunds(s)) + " 两"],
      ],
      detail:
        (army?.title ?? "无军职") +
        "。获授权军团共有 " +
        m.armies
          .filter((a) => army?.authorizedArmyIds.includes(a.id))
          .reduce((n, a) => n + strength(a), 0)
          .toLocaleString() +
        " 人。",
    },
  ];
  const tabs = [
    ["朝局", Castle],
    ["官职", Users],
    ["权柄", Crown],
    ["派系", Landmark],
  ] as const;
  const requirements = [
    [
      "正二品及以上要职",
      POSITIONS.findIndex((v) => v.id === p.positionId) >= 15 ||
      (army?.role === "command" && army.level >= 15)
        ? "已任"
        : "未任",
    ],
    ["要职历练", l.importantMonths + " / 12 月"],
    ["政治支持", Math.round(l.politicalSupport) + " / 65"],
    ["朝廷信任", p.trust + " / 60"],
    ["政绩或军功", Math.max(p.merit, p.militaryMerit) + " / 60"],
    ["过失", p.discipline + " · 须少于 3"],
  ];
  return (
    <section className="court-situation">
      <nav>
        {tabs.map(([name, Icon], i) => (
          <button key={name} aria-pressed={page === i} onClick={() => tab(i)}>
            <Icon />
            {name}
          </button>
        ))}
      </nav>
      <article>
        <header
          className={page === 3 || page === 1 ? "party-head" : ""}
          style={{
            backgroundImage:
              "linear-gradient(90deg,#291916d4,#29191647,#291916d4),url(" +
              backgrounds.court +
              ")",
          }}
        >
          <span>
            王朝稳定 <b>{Math.round(l.dynastyStability)}</b>
          </span>
          <div>
            <Crown />
            <strong>大晟朝廷</strong>
            <small>{dateLabel(worldMonth(s))}</small>
          </div>
          <span>
            帝心 <b>{s.player.trust}</b>
          </span>
        </header>
        {page === 3 ? (
          <Factions s={s} update={update} />
        ) : page === 0 ? (
          <>
            <div className="court-columns">
              {metrics.map(({ name, icon: Icon, rows, value, subtitle }, i) => (
                <button
                  key={name}
                  onClick={() => show(i)}
                  aria-pressed={i === selected}
                >
                  <strong>
                    <Icon />
                    {name}
                  </strong>
                  {rows.map(([k, v]) => (
                    <span key={k}>
                      {k}
                      <b>{v}</b>
                    </span>
                  ))}
                  <meter max={100} value={value} />
                  <span>
                    {subtitle} {Math.round(value)}
                    <ChevronRight size={17} />
                  </span>
                </button>
              ))}
            </div>
            <p className="court-note">{metrics[selected].detail}</p>
          </>
        ) : page === 1 ? (
          <>
            <CourtOffices s={s} update={update} />
            <button onClick={() => open(pos ? "appointments" : "military")}>
              查阅任书与升迁
            </button>
          </>
        ) : (
          <>
            <h3>朝中实权 · {l.powerful ? "已掌实权" : "尚缺资历"}</h3>
            <div className="profile-facts">
              {requirements.map(([k, v]) => (
                <span key={k}>
                  {k}
                  <b>{v}</b>
                </span>
              ))}
            </div>
            <p>
              掌握实权后，王朝稳定降至 45 或以下，才会出现王朝转折。当前稳定为{" "}
              {Math.round(l.dynastyStability)}。
            </p>
            {endingOptions(s).includes("new-dynasty") && (
              <button onClick={() => open("ending")}>审视王朝转折</button>
            )}
          </>
        )}
      </article>
    </section>
  );
}
