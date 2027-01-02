import { useState } from "react";
import { Check } from "lucide-react";
import { FOCUSES, POSITIONS } from "../catalog";
import {
  bureau,
  civilLevel,
  doneThisMonth,
  eligibleRecruit,
  orders,
  recommendations,
  staffLimit,
  type Directive,
} from "../departments";
import type { CareerState } from "../types";
import { HistoricalName } from "./HistoricalName";
import { PersonPortrait } from "./PersonPortrait";

type Props = {
  s: CareerState;
  act: (a: Directive) => boolean;
  visit: (page: string) => void;
};
const [cost, minimum] = orders.请调官吏;

export function Nomination({ s, act, visit }: Props) {
  const total = bureau(s).staff.length;
  const remaining = Math.max(0, staffLimit(s) - total);
  const military = !!s.expansion?.military.office;
  const reason = doneThisMonth(s, "请调官吏")
    ? "本月已办"
    : !remaining
      ? "名册已满"
      : !military && civilLevel(s) < minimum
        ? POSITIONS[minimum].name + "起"
        : "";
  return (
    <div className="nomination">
      <PersonPortrait person={{ id: "examiner", age: 42, name: "举荐人" }} />
      <div>
        <h3>吏房书吏　禀</h3>
        <p>
          现有属员 {total} 人，尚余 {remaining}{" "}
          个名额。每月可从五人中择一人到署，
          文武各职均可委任。若有名臣来投，姓名以朱笔标明。
        </p>
        <p>查阅荐册不花银两，选定招募时支银 {cost} 两。</p>
        <div className="desk-actions">
          <button disabled={!!reason} onClick={() => act({ kind: "查阅荐册" })}>
            {reason || "确认举荐"}
          </button>
          <button onClick={() => visit("属员任免")}>查看名册</button>
        </div>
      </div>
    </div>
  );
}

export function Recommendations({ s, act, visit }: Props) {
  const list = recommendations(s);
  const [id, select] = useState(
    () => list.find((p) => eligibleRecruit(s, p))?.id,
  );
  const chosen = list.find((p) => p.id === id);
  return (
    <div className="recommendations">
      <div className="candidate-row" role="group" aria-label="本月人选">
        {list.map((p) => {
          const available = eligibleRecruit(s, p);
          return (
            <button
              key={p.id}
              aria-label={p.name}
              aria-pressed={p === chosen}
              disabled={!available}
              onClick={() => select(p.id)}
            >
              <PersonPortrait person={p} />
              {p.historical && <span className="notable-seal">名臣</span>}
              <span className="candidate-label">
                {p === chosen && <Check size={16} aria-hidden="true" />}
                <HistoricalName person={p} />
                {!available && "已离册"}
              </span>
            </button>
          );
        })}
      </div>
      {chosen ? (
        <section
          className="candidate-detail"
          aria-label="人选属性"
          aria-live="polite"
        >
          <h3>
            <HistoricalName person={chosen} />
            <span>
              {chosen.age} 岁　{chosen.location}　{chosen.personality} ·{" "}
              {chosen.stance}
            </span>
            <span>专长　{chosen.specialty.split("：")[0]}</span>
          </h3>
          <dl>
            {FOCUSES.map(({ id, name }) => (
              <div key={id}>
                <dt>{name}</dt>
                <dd>{chosen.abilities[id]}</dd>
              </div>
            ))}
          </dl>
        </section>
      ) : (
        <p>本月人选均已离册，下月再行举荐。</p>
      )}
      <div className="desk-actions">
        <button onClick={() => visit("推荐人才")}>暂不招募</button>
        <button
          disabled={!chosen || !eligibleRecruit(s, chosen)}
          onClick={() =>
            chosen && act({ kind: "请调官吏", candidateId: chosen.id })
          }
        >
          确认招募
        </button>
      </div>
    </div>
  );
}
