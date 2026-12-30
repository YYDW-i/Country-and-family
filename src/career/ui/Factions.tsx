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
  const [filter, choose] = useState(-1),
    [query, search] = useState("");
  const a = s.expansion!.government.parties;
  const names = partyNames(s);
  const all = courtPeople(s);
  const visible = all.filter(
    (p) =>
      (filter < 0 || filter === allegiance(s, p)) &&
      (p.name + courtPost(s, p) + p.location).includes(query.trim()),
  );
  const stats = partyStats(s);
  const power = stats[2].power + s.player.abilities.social;
  const opp = Math.max(stats[0].power, stats[1].power);
  return (
    <section className="party-book">
      <div className="party-tiles">
        {stats.map(({ id, name, power, level, leader, plank, list }) => (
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
              {leader}　/　{plank ?? "待定"}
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
              choose(-1);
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
            {a.record}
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
      <div className="party-bar party-filter">
        {[-1, 0, 1, 2, 3].map((i) => (
          <button key={i} onClick={() => choose(i)} aria-pressed={filter === i}>
            {i === -1 ? "百官" : names[i]}
          </button>
        ))}
        <input
          value={query}
          aria-label="搜寻百官"
          placeholder="姓名、职务、驻地"
          onChange={(e) => search(e.target.value)}
        />
      </div>
      <div className="party-roster">
        {visible.map((p) => {
          const id = allegiance(s, p),
            favor = favorOf(s, p),
            target = targetOf(s, p);
          return (
            <div key={p.id}>
              <PersonPortrait person={p} />
              <span>
                <strong>{p.name}</strong>　{courtPost(s, p)}
                <small>
                  {p.location}　·　{names[id]}
                </small>
              </span>
              {a && id !== 3 && eligibleLeader(s) ? (
                <>
                  <span>
                    交情 {favor} / {target}
                  </span>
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
                    {favor >= target ? "拉拢" : "拜访"}
                  </button>
                </>
              ) : (
                <span>{p.stance}</span>
              )}
            </div>
          );
        })}
        {!visible.length && <p>暂未找到相应官员。</p>}
      </div>
    </section>
  );
}
