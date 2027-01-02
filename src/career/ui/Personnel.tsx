import { useState } from "react";
import { FOCUSES, POSITIONS, RANKS } from "../catalog";
import { bureau, type Directive } from "../departments";
import { officeJobs, type Job } from "../officePosts";
import { allegiance, partyNames } from "../parties";
import { commanderBusy } from "../campaign";
import { silver } from "../vitality";
import type { CareerState, CareerPerson } from "../types";
import { HistoricalName } from "./HistoricalName";
import { SortableTable } from "../../ui/SortableTable";
import "./personnel.css";

type Props = {
  s: CareerState;
  page: string;
  act: (a: Directive) => boolean;
  visit: (k: string) => void;
};
const scores = (p?: CareerPerson, job?: Job) =>
  FOCUSES.map(({ id }) => (
    <td key={id} className={id === job?.ability ? "job-ability" : undefined}>
      {p?.abilities[id] ?? "—"}
    </td>
  ));
const columns = (job?: Job) =>
  FOCUSES.map(({ id, name }) => (
    <th key={id} className={id === job?.ability ? "job-ability" : undefined}>
      {name}
    </th>
  ));
const benefit = (j: Job) =>
  j.effect + " +" + (j.bonus === "food" ? 10 : j.bonus === "school" ? 0.1 : 1);
const tenure = (months: number) =>
  (months >= 12 ? Math.floor(months / 12) + " 年 " : "") +
  (months % 12) +
  " 月";
export function Personnel({ s, page, act, visit }: Props) {
  const b = bureau(s),
    posts = officeJobs(s),
    names = partyNames(s);
  const [job, selectJob] = useState<Job>();
  const [id, select] = useState("");
  const [confirm, ask] = useState(false);
  const [query, search] = useState("");
  const discharge = page === "调离下属";
  const roster = page === "官职表";
  const member = (id: string) => s.people.find((p) => p.id === id);
  const holder = (name: string) =>
    member(b.staff.find((r) => r.job === name)?.id ?? "");
  const match = (value: string) => value.includes(query.trim());
  const waiting = b.staff.filter((r) => !r.job);
  const rows = waiting
    .map((r) => ({ ...r, p: member(r.id)! }))
    .filter((r) => r.p && match(r.p.name + "候调"));
  const selected = rows.find((r) => r.id === id);
  function reset() {
    selectJob(undefined);
    select("");
    search("");
    ask(false);
  }
  if (page === "任职说明")
    return (
      <>
        <p>
          每满 20
          点所需能力，可取得一级加成。调换时原任回候调册，新任当月生效。代理官员只维持日常事务。
        </p>
        <SortableTable>
          <thead>
            <tr>
              <th>职位</th>
              <th>品级</th>
              <th>考察</th>
              <th>每级加成</th>
              <th>现任</th>
            </tr>
          </thead>
          <tbody>
            {posts.map((j) => (
              <tr key={j.name}>
                <td>{j.name}</td>
                <td>{RANKS[j.rank].name}</td>
                <td>{FOCUSES.find((f) => f.id === j.ability)?.name}</td>
                <td>{benefit(j)}</td>
                <td data-sort-value={holder(j.name)?.name ?? "代理官员"}>
                  <HistoricalName
                    person={holder(j.name)}
                    name={holder(j.name)?.name ?? "代理官员"}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </SortableTable>
        <div className="desk-actions">
          <button onClick={() => visit("属员任免")}>返回名册</button>
        </div>
      </>
    );
  if (job || discharge)
    return (
      <>
        <h3>候调官员表{job && " · " + job.name}</h3>
        {job && (
          <p className="staff-effect">
            每满 20 点{" "}
            <strong className="job-ability">
              {FOCUSES.find((f) => f.id === job.ability)?.name}
            </strong>
            ，{benefit(job)}
          </p>
        )}
        <div className="desk-actions">
          <button onClick={() => (job ? reset() : visit("属员任免"))}>
            返回属员任免
          </button>
          <input
            type="search"
            aria-label="搜索候调官员"
            placeholder="搜索姓名"
            value={query}
            onChange={(e) => {
              search(e.target.value);
              select("");
            }}
          />
        </div>
        <SortableTable className="staff-list">
          <thead>
            <tr>
              <th>姓名</th>
              <th>年岁</th>
              {columns(job)}
              <th>派系</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const busy = commanderBusy(s, r.id);
              return (
                <tr key={r.id} aria-selected={selected === r}>
                  <td data-sort-value={r.p.name}>
                    <HistoricalName person={r.p} />
                  </td>
                  <td>{r.p.age}</td>
                  {scores(r.p, job)}
                  <td>{names[allegiance(s, r.p)]}</td>
                  <td>
                    <button
                      disabled={busy}
                      aria-pressed={discharge ? selected === r : undefined}
                      onClick={() => {
                        if (discharge) select(r.id);
                        else if (
                          act({ kind: "任命", id: r.id, post: job!.name })
                        )
                          reset();
                      }}
                    >
                      {busy
                        ? "出征中"
                        : discharge
                          ? selected === r
                            ? "已选中"
                            : "选中"
                          : "上任"}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </SortableTable>
        {!rows.length && (
          <p>
            {query
              ? "未查到相应官员。"
              : "暂无相应候调官员，可请人举荐或直接延请路人到署。"}
          </p>
        )}
        <div className="desk-actions">
          {discharge ? (
            <button disabled={!selected} onClick={() => ask(true)}>
              调离
            </button>
          ) : (
            <>
              {job && holder(job.name) && (
                <button
                  onClick={() => {
                    if (act({ kind: "免职", id: holder(job.name)!.id }))
                      reset();
                  }}
                >
                  由代理官员接任
                </button>
              )}
              <button onClick={() => visit("推荐人才")}>推荐人才</button>
            </>
          )}
        </div>
        {confirm && selected && (
          <div className="dismiss-curtain">
            <section role="alertdialog" aria-label="确认调离" aria-modal="true">
              <h3>
                确定调离
                <HistoricalName person={selected.p} />？
              </h3>
              <p>调离后，此人将从本署候调册中除名。</p>
              <div className="desk-actions">
                <button autoFocus onClick={() => ask(false)}>
                  取消
                </button>
                <button
                  onClick={() => {
                    if (act({ kind: "清退", id: selected.id })) reset();
                  }}
                >
                  确认调离
                </button>
              </div>
            </section>
          </div>
        )}
      </>
    );

  const shown = posts.filter((j) =>
    match(j.name + (holder(j.name)?.name ?? "代理官员")),
  );
  return (
    <>
      <div className="desk-actions staff-search">
        <strong>
          在任 {b.staff.length - waiting.length} 人　候调 {waiting.length} 人
        </strong>
        <input
          type="search"
          aria-label="搜索属员"
          placeholder="姓名或职务"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        <button onClick={() => visit(roster ? "属员任免" : "任职说明")}>
          {roster ? "属员任免" : "任职说明"}
        </button>
      </div>
      <SortableTable className="staff-list">
        <thead>
          <tr>
            <th>任职</th>
            <th>姓名</th>
            <th>年岁</th>
            {columns()}
            {roster ? (
              <>
                <th>品级</th>
                <th>月俸</th>
                <th>年资</th>
                <th>派系</th>
              </>
            ) : (
              <th>任免</th>
            )}
          </tr>
        </thead>
        <tbody>
          {shown.map((j) => {
            const p = holder(j.name);
            const months = p
              ? s.month -
                (b.appointed?.[p.id] ?? s.expansion!.government.termStartMonth)
              : 0;
            return (
              <tr key={j.name}>
                <td>{j.name}</td>
                <td
                  className={p ? "" : "vacant"}
                  data-sort-value={p?.name ?? "代理官员"}
                >
                  {p ? <HistoricalName person={p} /> : "代理官员"}
                </td>
                <td>{p?.age ?? "—"}</td>
                {scores(p)}
                {roster ? (
                  <>
                    <td>{RANKS[j.rank].name}</td>
                    <td>{silver(POSITIONS[j.rank].salary)} 两</td>
                    <td>{p ? tenure(months) : "—"}</td>
                    <td>{p ? names[allegiance(s, p)] : "—"}</td>
                  </>
                ) : (
                  <td>
                    <button
                      disabled={!!p && commanderBusy(s, p.id)}
                      onClick={() => {
                        selectJob(j);
                        search("");
                      }}
                    >
                      调换
                    </button>
                  </td>
                )}
              </tr>
            );
          })}
          {roster &&
            rows.map(({ p }) => (
              <tr key={p.id}>
                <td>{commanderBusy(s, p.id) ? "出征中" : "候调"}</td>
                <td data-sort-value={p.name}>
                  <HistoricalName person={p} />
                </td>
                <td>{p.age}</td>
                {scores(p)}
                <td>待任</td>
                <td>—</td>
                <td>—</td>
                <td>{names[allegiance(s, p)]}</td>
              </tr>
            ))}
        </tbody>
      </SortableTable>
      {!shown.length && !(roster && rows.length) && (
        <p>
          {query
            ? "没有相应官员或岗位。"
            : "尚无属员任免权，主簿佐起可任书吏。"}
        </p>
      )}
    </>
  );
}
