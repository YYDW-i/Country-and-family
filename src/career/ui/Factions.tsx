import { courtDirectory, categories, rankedPost } from "../courtDirectory";
import { recruitChance, patronageCost, proteges } from "../parties";
import { useState } from "react";
import type { CareerState } from "../types";
import {
  allegiance,
  courtAction,
  courtPeople,
  courtPost,
  eligibleLeader,
  favorOf,
  foundParty,
  partyNames,
  partyStats,
  planks,
  targetOf,
  type Plank,
} from "../parties";
import { PersonPortrait } from "./PersonPortrait";
import { HistoricalName, HistoricalText } from "./HistoricalName";
import { useListSort } from "../../ui/SortableTable";
import { backgrounds } from "./assets";

export type CourtUpdate = (
  fn: (s: CareerState) => CareerState,
  message: string,
) => void;
export function Factions({
  s,
  update,
}: {
  s: CareerState;
  update: CourtUpdate;
}) {
  const [name, setName] = useState(s.player.name.slice(0, 1) + "氏学社");
  const [plank, setPlank] = useState<Plank>("兴农");
  const [filter, choose] = useState(1);
  const a = s.expansion!.government.parties;
  const stats = partyStats(s);
  const parties = useListSort(
    stats,
    {
      派系: (x) => x.name,
      领袖: (x) => x.leader,
      声望: (x) => x.level,
      人数: (x) => x.list.length,
      权势: (x) => x.power,
    },
    "派系",
  );
  const power = stats[2].power + s.player.abilities.social;
  const opp = Math.max(stats[0].power, stats[1].power);
  return (
    <section className="party-book">
      {parties.controls}
      <div className="party-tiles">
        {parties.rows.map(({ id, name, power, level, leader, plank, list }) => (
          <button
            key={id}
            onClick={() => choose(id)}
            aria-pressed={filter === id}
            style={{
              backgroundImage:
                "linear-gradient(105deg,#28130dfc,#291810af),url(" +
                [
                  backgrounds.court,
                  backgrounds.river,
                  backgrounds.camp,
                  backgrounds.court,
                ][id] +
                ")",
            }}
          >
            <small>
              <HistoricalName name={leader} />
              　/　{plank ?? "待定"}
            </small>
            <strong>{name}</strong>
            <span>
              声望 {level} 级　·　{list.length} 人
            </span>
            <div>
              <meter
                max={Math.max(100, ...stats.map((x) => x.power))}
                value={power}
              />{" "}
              权势 {power}
            </div>
          </button>
        ))}
      </div>
      {!eligibleLeader(s) ? (
        <p>须任正三品巡抚或更高文职方能结社。</p>
      ) : !a ? (
        <div className="party-bar">
          <input
            aria-label="社名"
            maxLength={8}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <select
            aria-label="主张"
            value={plank}
            onChange={(e) => setPlank(e.target.value as Plank)}
          >
            {planks.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
          <button
            onClick={() => {
              update(
                (w) => foundParty(w, name, plank),
                "派系已立，亲自举荐的属员随同入社",
              );
              choose(3);
            }}
          >
            创建派系
          </button>
          <span>亲自举荐或提拔的官吏随你入社。</span>
        </div>
      ) : (
        <>
          <div className="party-bar">
            <b>{a.name}</b>
            <span>
              朝堂资源 {a.resources}　·　本月交际 {3 - a.actions}/3
            </span>
            <span>
              己方权势与交际 {power} / 对手 {opp}
            </span>
            <button
              disabled={a.council >= Math.ceil(s.month / 3) || a.resources < 15}
              onClick={() => update((w) => courtAction(w, "议政"), "廷议已毕")}
            >
              {a.council >= Math.ceil(s.month / 3)
                ? "本季已议"
                : "提议" + a.plank + " · 15"}
            </button>
          </div>
          <p className="party-news" role="status">
            <HistoricalText text={a.record} />
          </p>
          <details>
            <summary>拉拢与议政规则</summary>
            <p>
              每月有三次交际，每次用资源 5。先拜访提升交情，在野官员达到
              65、他派官员达到 90
              后可拉拢。每月对手也会延揽一人。才干、名臣与实职提高权势，每 60
              权势升一级，每月获 12
              加上等级三倍的资源。每季可提案一次，权势加交际达到较强对手的权势即通过。成功增加朝廷支持、稳定和信任，失利支持
              −2。
            </p>
          </details>
        </>
      )}
      <CourtOffices key={filter} s={s} update={update} faction={filter} />
    </section>
  );
}

export function CourtOffices({
  s,
  update,
  faction,
}: {
  s: CareerState;
  update: CourtUpdate;
  faction?: number;
}) {
  const all = courtDirectory(s),
    names = partyNames(s),
    a = s.expansion!.government.parties;
  const members = faction
    ? all.filter((x) => x.person && allegiance(s, x.person) === faction)
    : all;
  const [section, choose] = useState(""),
    [office, select] = useState(""),
    [search, find] = useState(""),
    [vacancy, setVacancy] = useState("");
  const tabs = categories.filter((c) => members.some((x) => x.category === c));
  const active = tabs.find((t) => t === section) ?? tabs[0];
  const departments = Array.from(
    new Set(
      members.filter((x) => x.category === active).map((x) => x.department),
    ),
  );
  const current = departments.includes(office) ? office : departments[0];
  const rows = members.filter((x) =>
    search.trim()
      ? (
          x.title +
          x.location +
          x.department +
          (x.person?.name ?? (x.player ? s.player.name : "代理官员"))
        ).includes(search.trim())
      : x.category === active && x.department === current,
  );
  const allies = proteges(s, all),
    can = a && eligibleLeader(s);
  const offices = useListSort(
    rows,
    {
      官职: (x) => x.title,
      品级: (x) => (x.rank < 0 ? null : x.rank),
      姓名: (x) => x.person?.name ?? (x.player ? s.player.name : null),
      驻地: (x) => x.location,
      派系: (x) =>
        x.person ? names[allegiance(s, x.person)] : x.player ? a?.name : null,
      交情: (x) => (x.person ? favorOf(s, x.person) : null),
    },
    "官职",
    current,
  );
  const groups = offices.sorted
    ? [{ title: "全部职务", seats: offices.rows }]
    : [true, false].map((core) => ({
        title: core ? "核心职务" : "基础职务",
        seats: rows.filter((x) => x.core === core),
      }));
  return (
    <section className="court-book">
      <div className="party-bar party-filter">
        <strong>
          {faction ? names[faction] + " · 成员" : "朝廷官职"}　{members.length}{" "}
          席
        </strong>
        {tabs.map((t) => (
          <button
            key={t}
            aria-pressed={t === active && !search}
            onClick={() => {
              choose(t);
              select("");
              find("");
            }}
          >
            {t}
          </button>
        ))}
        <input
          aria-label="搜寻百官"
          placeholder="姓名、职务、驻地"
          value={search}
          onChange={(e) => find(e.target.value)}
        />
      </div>
      {!faction && a && (
        <p role="status">
          朝堂资源 {a.resources}　交际 {3 - a.actions}/3　
          <HistoricalText text={a.record} />
        </p>
      )}
      <div className="court-lists">
        <nav>
          {departments.map((d) => (
            <button
              key={d}
              aria-pressed={current === d && !search}
              onClick={() => {
                select(d);
                find("");
              }}
            >
              {d}
            </button>
          ))}
        </nav>
        <div className="official-cards">
          {offices.controls}
          {groups.map(({ title, seats: tier }) => {
            return tier.length ? (
              <section key={title} className="court-tier">
                <h3>
                  {title}　·　
                  {tier.filter((x) => x.person || x.player).length}/
                  {tier.length} 在任
                </h3>
                {tier.map((seat) => {
                  const p = seat.person,
                    id = p ? allegiance(s, p) : 0,
                    favor = p ? favorOf(s, p) : 0,
                    target = p ? targetOf(s, p) : 0;
                  return (
                    <article key={(p?.id ?? "") + seat.title}>
                      <PersonPortrait
                        person={
                          p ??
                          (seat.player
                            ? {
                                id: "player",
                                name: s.player.name,
                                age: s.player.age,
                              }
                            : { id: "scribe", name: "代理官员", age: 41 })
                        }
                      />
                      <div>
                        <small>
                          {offices.sorted &&
                            (seat.core ? "核心 · " : "基础 · ")}
                          {rankedPost(seat)}
                        </small>
                        <h4>
                          {p ? (
                            <HistoricalName person={p} />
                          ) : seat.player ? (
                            s.player.name
                          ) : (
                            "代理官员"
                          )}
                          　
                          <em>{seat.player ? a?.name : id ? names[id] : ""}</em>
                        </h4>
                        {p && (
                          <small>
                            {seat.location}　交情 {favor} / {target}
                          </small>
                        )}
                        {p && can && id !== 3 && (
                          <button
                            disabled={a.actions >= 3 || a.resources < 5}
                            onClick={() =>
                              update(
                                (w) =>
                                  courtAction(
                                    w,
                                    favor >= target ? "拉拢" : "拜访",
                                    p.id,
                                  ),
                                "",
                              )
                            }
                          >
                            {favor >= target
                              ? "拉拢 " + recruitChance(s, seat) + "%"
                              : "拜访"}{" "}
                            · 5
                          </button>
                        )}
                        {!p &&
                          !seat.player &&
                          can &&
                          seat.category !== "府属" && (
                            <button
                              disabled={
                                a.resources < patronageCost || !allies.length
                              }
                              onClick={() => setVacancy(seat.title)}
                            >
                              扶植 · {patronageCost}
                            </button>
                          )}
                      </div>
                    </article>
                  );
                })}
              </section>
            ) : null;
          })}
          {!rows.length && <p>暂无相符官员。</p>}
        </div>
      </div>
      {vacancy && (
        <div role="dialog" aria-label="扶植本派官员" className="court-nominate">
          <h3>出任{vacancy}</h3>
          <p>消耗 {patronageCost} 点朝堂资源，原职将交由代理官员接任。</p>
          <button onClick={() => setVacancy("")}>取消</button>
          {allies.map((p) => (
            <button
              key={p.id}
              onClick={() => {
                update(
                  (w) => courtAction(w, "扶植", p.id, vacancy),
                  "已颁任书",
                );
                setVacancy("");
              }}
            >
              <HistoricalName person={p} /> ·{" "}
              {all.find((x) => x.person?.id === p.id)?.title}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
