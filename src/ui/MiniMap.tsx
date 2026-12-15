import { useMemo } from "react";
import type { Observation } from "../core/types";
import { FORT_HALF_LENGTH } from "../systems/structures";
import { strength } from "../core/world";
import type { SupplyView } from "../rendering/supplyArt";
export function MiniMap({
  snapshot: s,
  supply,
}: {
  snapshot: Observation;
  supply?: SupplyView;
}) {
  const background = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const ctx = c.getContext("2d")!;
    const colors: Record<string, string> = {
      plain: "#b7bb96",
      hill: "#919d78",
      forest: "#486c51",
      mountain: "#64725d",
      marsh: "#748e83",
      river: "#67979f",
      bridge: "#c9b482",
      road: "#d2c298",
    };
    for (let y = 0; y < 128; y++)
      for (let x = 0; x < 128; x++) {
        ctx.fillStyle =
          colors[
            s.map.cells[
              Math.floor((y * s.map.size) / 128) * s.map.size +
                Math.floor((x * s.map.size) / 128)
            ]
          ];
        ctx.fillRect(x, y, 1, 1);
      }
    return c.toDataURL();
  }, [s.map.id, s.map.size, s.map.battlefield?.revision]);
  const focus = (x: number, y: number) =>
    window.dispatchEvent(
      new CustomEvent("battle-camera", { detail: { x, y } }),
    );
  return (
    <div className="mini-map">
      <svg
        viewBox={`0 0 ${s.map.size} ${s.map.size}`}
        role="application"
        aria-label="战场缩略图，点击定位"
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          focus(
            ((e.clientX - r.left) / r.width) * s.map.size,
            ((e.clientY - r.top) / r.height) * s.map.size,
          );
        }}
      >
        <image href={background} width={s.map.size} height={s.map.size} />
        {supply && supply.route.length > 0 && (
          <polyline
            fill="none"
            stroke="#ffda67"
            strokeWidth="2.5"
            vectorEffect="non-scaling-stroke"
            points={supply.route.map((p) => p.x + "," + p.y).join(" ")}
          />
        )}
        {s.map.battlefield &&
          [
            ...s.map.battlefield.checkpoints,
            ...s.map.battlefield.objectives,
          ].map((z) => (
            <polygon
              key={z.id}
              points={z.polygon.map((p) => `${p.x},${p.y}`).join(" ")}
              fill="#e8ba5233"
              stroke="#f3d49b"
              strokeWidth="1.5"
              strokeDasharray="4 3"
            />
          ))}
        {s.map.facilities.map((f) => (
          <rect
            key={f.id}
            x={f.position.x - 3}
            y={f.position.y - 3}
            width="6"
            height="6"
            fill="#eed68c"
          />
        ))}
        {s.armies
          .filter((a) => strength(a))
          .map((a) => (
            <circle
              key={a.id}
              cx={a.position.x}
              cy={a.position.y}
              r="3"
              fill="#51e0c3"
              stroke="#183c35"
            />
          ))}
        {supply?.forts.map((f, i) => {
          const dx = FORT_HALF_LENGTH * Math.cos(f.angle),
            dy = FORT_HALF_LENGTH * Math.sin(f.angle);
          return (
            <line
              key={i}
              x1={f.position.x - dx}
              y1={f.position.y - dy}
              x2={f.position.x + dx}
              y2={f.position.y + dy}
              stroke={f.factionId === "sheng" ? "#143b33" : "#982713"}
              strokeWidth="2"
              vectorEffect="non-scaling-stroke"
            />
          );
        })}
        {supply?.convoys.map((c) => (
          <circle
            key={c.id}
            cx={c.position.x}
            cy={c.position.y}
            r={s.map.size / 78}
            stroke="#482f1a"
            strokeWidth="1.5"
            fill={c.factionId === "sheng" ? "#ffe182" : "#ff9870"}
          />
        ))}
        {s.contacts
          .filter((c) => c.current)
          .map((c) => (
            <circle
              key={c.id}
              cx={c.position.x}
              cy={c.position.y}
              r="3"
              fill="#d66c58"
            />
          ))}
      </svg>
      <span>
        {s.map.size} × {s.map.size} · 点击定位
      </span>
      <button
        onClick={() => {
          const a = s.armies.find((a) => strength(a));
          if (a) focus(a.position.x, a.position.y);
        }}
      >
        返回军团
      </button>
    </div>
  );
}
