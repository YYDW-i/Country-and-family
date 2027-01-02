import type { ReactNode } from "react";
import { HISTORICAL_PEOPLE } from "../eventCatalog";
import "./historicalName.css";

const names = new Set(HISTORICAL_PEOPLE.map((p) => p.name));
const pattern = new RegExp("(" + [...names].join("|") + ")");

type Props = {
  person?: { name: string; historical?: boolean } | null;
  name?: string;
  children?: ReactNode;
};

export function HistoricalName({ person, name, children }: Props) {
  const label = name ?? person?.name ?? "";
  const text = children ?? label;
  return (person?.historical ?? names.has(label)) ? (
    <span className="historical-name" title="名臣">
      {text}
    </span>
  ) : (
    <>{text}</>
  );
}

// 回执与旧卷中的履历只存整段文字，没有人物编号。
export function HistoricalText({ text }: { text: string }) {
  return text
    .split(pattern)
    .map((part, i) => (i % 2 ? <HistoricalName key={i} name={part} /> : part));
}
