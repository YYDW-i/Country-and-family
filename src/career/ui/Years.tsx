import { HistoricalText } from "./HistoricalName";
import { useState } from "react";
import type { CareerState } from "../types";
import { displayMonth, worldMonth } from "../journey";
import { useListSort } from "../../ui/SortableTable";
export function useYear<T extends { month: number }>(
  s: CareerState,
  rows: T[],
) {
  const yearAt = (m: number) => Math.ceil(worldMonth(s, m) / 12);
  const years = Array.from(new Set(rows.map((x) => yearAt(x.month)))).sort(
    (a, b) => b - a,
  );
  const [year, choose] = useState(0),
    current = years.includes(year) ? year : years[0];
  return {
    entries: rows
      .filter((x) => yearAt(x.month) === current)
      .sort((a, b) => a.month - b.month),
    tabs: years.length ? (
      <nav className="year-tabs" aria-label="按年查阅">
        {years.map((y) => (
          <button
            key={y}
            aria-pressed={y === current}
            onClick={() => choose(y)}
          >
            景和{y}年
          </button>
        ))}
      </nav>
    ) : null,
  };
}
export function Chronicle({ s }: { s: CareerState }) {
  const { tabs, entries } = useYear(s, s.history);
  const records = useListSort(
    entries,
    { 月份: (h) => h.month, 事由: (h) => h.text },
    "履历",
  );
  return (
    <>
      {tabs}
      {records.controls}
      <ol className="career-timeline">
        {records.rows.map((h) => (
          <li key={h.id}>
            <small>{displayMonth(worldMonth(s, h.month))}</small>
            <p>
              <HistoricalText text={h.text} />
            </p>
          </li>
        ))}
      </ol>
    </>
  );
}
