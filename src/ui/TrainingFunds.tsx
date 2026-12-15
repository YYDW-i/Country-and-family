import {
  convoyQuote,
  DEFAULT_RATIONS,
  validRations,
  type RationRules,
} from "../systems/rations";
import type { Faction, World } from "../core/types";

export const sides = ["sheng", "shuo"] as const;
const fields = ["money", "income"] as const;
const labels = { money: "初始金钱", income: "收入" };
type Draft = Record<Faction, Record<(typeof fields)[number], string>> & {
  rations: Record<keyof RationRules, string>;
};

export function fundsDraft(w?: World): Draft {
  const side = (id: Faction) => ({
    money: String(w?.economy?.accounts[id].money ?? 1000),
    income: String(w?.economy?.accounts[id].income ?? 60),
  });
  const rules = w?.economy?.rations ?? DEFAULT_RATIONS;
  return {
    sheng: side("sheng"),
    shuo: side("shuo"),
    rations: {
      capacity: String(rules.capacity),
      load: String(rules.load),
      price: String(rules.price),
    },
  };
}

export function readRations(draft: Draft) {
  const { capacity, load, price } = draft.rations;
  const r = {
    capacity: Number(capacity),
    load: Number(load),
    price: Number(price),
  };
  return validRations(r) ? r : null;
}
export function readFunds(draft: Draft) {
  if (!readRations(draft)) return null;
  for (const side of sides)
    for (const field of fields) {
      const raw = draft[side][field];
      const value = Number(raw);
      if (
        !raw.trim() ||
        !Number.isInteger(value) ||
        value < 0 ||
        value > 999999
      )
        return null;
    }
  const read = (id: Faction) => ({
    money: Number(draft[id].money),
    income: Number(draft[id].income),
  });
  return { sheng: read("sheng"), shuo: read("shuo") };
}

export const fundsError =
  "双方初始金钱与收入须为 0–999999 的整数。携粮上限 1–30 天，每车 0.1 天至上限，均可填一位小数。粮价为 1–9999 的整数。";

export function TrainingFunds({
  draft,
  onChange,
}: {
  draft: Draft;
  onChange: (draft: Draft) => void;
}) {
  const r = readRations(draft);
  return (
    <div className="training-funds">
      {sides.map((side) => {
        const label = side === "sheng" ? "我方" : "敌方";
        return (
          <div key={side} className={side}>
            <strong>{label}</strong>
            {fields.map((field) => (
              <label key={field}>
                {labels[field]}
                {field === "income" && " / 时"}
                <input
                  aria-label={label + labels[field]}
                  type="number"
                  min={0}
                  max={999999}
                  step={1}
                  value={draft[side][field]}
                  onChange={(e) =>
                    onChange({
                      ...draft,
                      [side]: { ...draft[side], [field]: e.target.value },
                    })
                  }
                />
              </label>
            ))}
          </div>
        );
      })}
      <div className="rations-config">
        <strong>粮草</strong>
        {(["capacity", "load", "price"] as const).map((k) => {
          const name = {
            capacity: "携粮上限",
            load: "每车补给",
            price: "粮价",
          }[k];
          return (
            <label key={k}>
              {name}
              <input
                aria-label={name}
                type="number"
                min={k === "load" ? 0.1 : 1}
                step={k === "price" ? 1 : 0.1}
                max={
                  k === "price"
                    ? 9999
                    : k === "load"
                      ? Number(draft.rations.capacity)
                      : 30
                }
                value={draft.rations[k]}
                onChange={(e) =>
                  onChange({
                    ...draft,
                    rations: { ...draft.rations, [k]: e.target.value },
                  })
                }
              />
              {k === "price" ? "钱 / 千人·天" : "天"}
            </label>
          );
        })}
        {r && (
          <small>
            双方通用 · 每 1000 人每天 {r.price} 钱，给 4000 人发一车需{" "}
            {convoyQuote(4000, r).cost} 钱
          </small>
        )}
      </div>
    </div>
  );
}
