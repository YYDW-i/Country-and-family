import type { Faction, World } from "../core/types";

export const sides = ["sheng", "shuo"] as const;
const fields = ["money", "income"] as const;
const labels = { money: "初始金钱", income: "收入" };
type Draft = Record<Faction, Record<(typeof fields)[number], string>>;

export function fundsDraft(w?: World): Draft {
  const side = (id: Faction) => ({
    money: String(w?.economy?.accounts[id].money ?? 1000),
    income: String(w?.economy?.accounts[id].income ?? 60),
  });
  return { sheng: side("sheng"), shuo: side("shuo") };
}

export function readFunds(draft: Draft) {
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

export const fundsError = "双方初始金钱与收入须为 0–999999 的整数";

export function TrainingFunds({
  draft,
  onChange,
}: {
  draft: Draft;
  onChange: (draft: Draft) => void;
}) {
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
    </div>
  );
}
