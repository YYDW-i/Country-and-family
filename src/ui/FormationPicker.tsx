import { Minus, Plus } from "lucide-react";
import { OPENING_LIMIT } from "../systems/formations";

export function FormationPicker({
  count,
  onChange,
  label = "军团数量",
  min = 1,
  max = OPENING_LIMIT,
}: {
  count: number | null;
  onChange: (n: number) => void;
  label?: string;
  min?: number;
  max?: number;
}) {
  return (
    <div className="formation-picker" aria-label={label} role="group">
      <button
        type="button"
        aria-label="减少军团"
        disabled={count !== null && count <= min}
        onClick={() => onChange((count ?? 6) - 1)}
      >
        <Minus size={16} />
      </button>
      <select
        aria-label={label}
        value={count ?? ""}
        onChange={(e) => onChange(Number(e.target.value))}
      >
        {count === null && (
          <option disabled value="">
            按剧本
          </option>
        )}
        {Array.from({ length: max - min + 1 }, (_, i) => (
          <option key={i + min} value={i + min}>
            {i + min} 支军团
          </option>
        ))}
      </select>
      <button
        type="button"
        aria-label="增加军团"
        disabled={count !== null && count >= max}
        onClick={() => onChange((count ?? 6) + 1)}
      >
        <Plus size={16} />
      </button>
    </div>
  );
}
