import {
  convoyQuote,
  DEFAULT_RATIONS,
  validRations,
  type RationRules,
} from "../systems/rations";
import type { Faction, World } from "../core/types";
import { openingAccounts, type Recruitment } from "../systems/economy";

export const sides = ["sheng", "shuo"] as const;
const fields = ["money", "income"] as const;
const labels = { money: "初始金钱", income: "收入" };
type Draft = Record<Faction, Record<(typeof fields)[number], string>> & {
  rations: Record<keyof RationRules, string>;
  recruitment: Recruitment;
};

export function fundsDraft(w?: World): Draft {
  const accounts = openingAccounts(w);
  const side = (id: Faction) => ({
    money: String(accounts[id].money),
    income: String(accounts[id].income),
  });
  const rules = w?.economy?.rations ?? DEFAULT_RATIONS;
  return {
    sheng: side("sheng"),
    shuo: side("shuo"),
    recruitment: w?.economy?.recruitment ?? "standard",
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
  if (draft.recruitment !== "standard" && draft.recruitment !== "routed")
    return null;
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

export function RecruitmentRules({
  mode,
  onChange,
  historical = false,
  theater = false,
}: {
  mode: Recruitment;
  onChange: (mode: Recruitment) => void;
  historical?: boolean;
  theater?: boolean;
}) {
  return (
    <div className="recruitment-rules">
      <label>
        军费用途
        <select
          aria-label="军费用途"
          value={mode}
          onChange={(ev) => onChange(ev.target.value as Recruitment)}
        >
          <option value="standard">可招募士兵</option>
          <option value="routed">招募溃兵</option>
        </select>
      </label>
      <small>
        {mode === "routed"
          ? (theater
              ? "三国战役可购粮、筑垒和收拢溃兵。"
              : "双方只能购粮和收拢溃兵。") +
            "士气或组织崩溃时，幸存者的一半逃回主营，按原价 5 倍收拢。阵亡者不归队，主营失守时无法收拢。"
          : historical
            ? "双方可购粮、筑垒、重整，在大本营 8 格内给原建制补员。"
            : theater
              ? "可购粮、筑垒、重整。攻城调机动军，守城按本城民口征新兵，沿用当季剩余征额。"
              : "双方可购粮、筑垒、重整，在己方营寨选择兵种招募新兵。"}
      </small>
    </div>
  );
}

export function TrainingFunds({
  draft,
  onChange,
  historical,
  theater,
}: {
  draft: Draft;
  onChange: (draft: Draft) => void;
  historical?: boolean;
  theater?: boolean;
}) {
  const r = readRations(draft);
  return (
    <div className="training-funds">
      {sides
        .filter((side) => !theater || side === "sheng")
        .map((side) => {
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
      {!theater && (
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
      )}
      <RecruitmentRules
        mode={draft.recruitment}
        theater={theater}
        historical={historical}
        onChange={(recruitment) => onChange({ ...draft, recruitment })}
      />
    </div>
  );
}
