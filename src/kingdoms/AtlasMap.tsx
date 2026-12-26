import { useRef, useState } from "react";
import { Minus, Plus, RotateCcw } from "lucide-react";
import {
  codes,
  cities,
  coords,
  states,
  points,
  bounds,
  coast,
  rivers,
  roads,
  isCapital,
  xy,
  type City,
  type Coord,
} from "./atlas";
import type { Realm } from "./realm";

// Only the portion of an original region nearest a captured town changes hands.
// These strategic sectors are clipped to each kingdom's start boundary.
function sector(seat: City) {
  let polygon: Coord[] = [
    [0, 0],
    [1060, 0],
    [1060, 930],
    [0, 930],
  ];
  const [x, y] = coords(seat);
  for (const other of cities) {
    if (seat === other || other.nation !== seat.nation) continue;
    const [u, v] = coords(other);
    const side = ([px, py]: Coord) =>
      (px - (u + x) / 2) * (u - x) + (py - (v + y) / 2) * (v - y);
    const clipped: Coord[] = [];
    polygon.forEach((p, i) => {
      const q = polygon[(i + 1) % polygon.length],
        a = side(p),
        b = side(q);
      if (a <= 0) clipped.push(p);
      if ((a < 0 && b > 0) || (a > 0 && b < 0)) {
        const t = a / (a - b);
        clipped.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
      }
    });
    polygon = clipped;
  }
  return polygon.map((p) => p.join(",")).join(" ");
}
const sectors = cities.map(sector);
// Interpolate through the confluences so tributaries meet the main channel.
const channels = rivers.map((line) => {
  const vertices = line.map(xy);
  let path = "M" + vertices[0];
  for (let i = 1; i < vertices.length; i++) {
    const a = vertices[i - 1],
      b = vertices[i];
    const before = vertices[i - 2] ?? a,
      after = vertices[i + 1] ?? b;
    const c = a.map((v, j) => v + (b[j] - before[j]) / 6);
    const d = b.map((v, j) => v - (after[j] - a[j]) / 6);
    path += " C" + c + " " + d + " " + b;
  }
  return path;
});
const mountains: Coord[][] = [
  [
    [94.5, 39.3],
    [98.1, 38.55],
    [101.32, 37.4],
    [102.79, 36.99],
  ],
  [
    [103.5, 34.9],
    [105.3, 34.25],
    [107.2, 33.84],
    [109.95, 33.6],
    [111.69, 33.6],
  ],
  [
    [102.9, 33.76],
    [102.21, 31],
    [100, 28.2],
    [99.7, 26.6],
  ],
  [
    [105.45, 33.01],
    [106.43, 32.41],
    [107.66, 32.16],
    [108.5, 31.53],
    [109.45, 30.41],
  ],
  [
    [113.5, 40.7],
    [116.0, 40.68],
    [118.54, 41.01],
    [120.51, 41.23],
  ],
  [
    [111.32, 25.24],
    [113.45, 25.3],
    [115.08, 25.11],
    [117.42, 24.74],
  ],
  [
    [118.48, 29.77],
    [117.52, 28.65],
    [116.8, 26.61],
  ],
  [
    [111.67, 29.66],
    [109.95, 28.74],
    [108.7, 27.6],
  ],
  [
    [113.77, 38.73],
    [113.73, 36.16],
    [113.52, 35.58],
  ],
];
const peaks = mountains.flatMap((line) =>
  line.slice(1).flatMap((end, i) => {
    const [x, y] = xy(line[i]),
      [u, v] = xy(end);
    const n = Math.ceil(Math.hypot(u - x, v - y) / 11);
    return Array.from({ length: n }, (_, j) => ({
      x: x + ((u - x) * j) / n,
      y: y + ((v - y) * j) / n + Math.sin(j * 7) * 4,
      size: 0.55 + ((j * 7) % 5) / 9,
    }));
  }),
);
const inscriptions: [string, number, number, number][] = [
  ["祁 连 山", 99.4, 37.68, 13],
  ["秦　岭", 107.5, 34.04, 2],
  ["黄　河", 108.7, 39.92, 0],
  ["长　江", 117.54, 30.5, -37],
  ["南　岭", 112.8, 24.69, 0],
  ["东　海", 124.1, 28.3, 0],
  ["南　海", 114.8, 19.69, 0],
  ["渤 海", 120, 38.45, 0],
  ["大漠", 105.41, 40.91, 0],
  ["西域长史府 ←", 94.85, 41.55, 0],
  ["鲜 卑", 113.71, 42.05, 0],
  ["高句丽", 126, 41.54, 0],
];
const labels = {
  left: [-12, 5, "end"],
  right: [12, 5, "start"],
  top: [0, -14, "middle"],
  bottom: [0, 26, "middle"],
} as const;
const centers = Object.fromEntries(cities.map((c) => [c.name, coords(c)]));
const width = 1060,
  height = 927;
export function AtlasMap({
  realm,
  selected,
  from,
  choose,
}: {
  realm: Realm;
  selected: string;
  from?: string;
  choose: (name: string) => void;
}) {
  const [view, set] = useState({ x: 0, y: 0, z: 1 });
  const drag = useRef<{
    x: number;
    y: number;
    u: number;
    v: number;
    scaled: number;
    moved: boolean;
  } | null>(null);
  const move = (x: number, y: number, z: number) =>
    set({
      x: Math.max(0, Math.min(width - width / z, x)),
      y: Math.max(0, Math.min(height - height / z, y)),
      z,
    });
  const zoom = (step: number, at?: Coord) => {
    const z = Math.max(1, Math.min(3, view.z + step));
    const [x, y] =
      at ?? (selected ? centers[selected] : [width / 2, height / 2]);
    move(x - width / (2 * z), y - height / (2 * z), z);
  };
  return (
    <div className="atlas">
      <svg
        viewBox={[view.x, view.y, width / view.z, height / view.z].join(" ")}
        aria-label="景元三年三国形势图"
        className="kingdom-atlas"
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          drag.current = {
            x: e.clientX,
            y: e.clientY,
            u: view.x,
            v: view.y,
            scaled: e.currentTarget.getScreenCTM()?.a ?? 1,
            moved: false,
          };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d || !e.buttons || view.z <= 1) return;
          const dx = e.clientX - d.x,
            dy = e.clientY - d.y;
          if (Math.hypot(dx, dy) > 5) {
            d.moved = true;
            e.currentTarget.setPointerCapture(e.pointerId);
            move(d.u - dx / d.scaled, d.v - dy / d.scaled, view.z);
          }
        }}
        onWheel={(e) => {
          const m = e.currentTarget.getScreenCTM();
          if (m && e.deltaY) {
            const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(
              m.inverse(),
            );
            zoom(e.deltaY < 0 ? 0.5 : -0.5, [p.x, p.y]);
          }
        }}
      >
        <defs>
          <linearGradient id="sea" x2="1" y2="1">
            <stop stopColor="#b0b99f" />
            <stop offset="1" stopColor="#759d9a" />
          </linearGradient>
          <pattern
            id="wave"
            width="20"
            height="12"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M-5 5 Q0 -1 5 5 T15 5 T25 5"
              fill="none"
              stroke="#f9efd6"
              strokeOpacity=".24"
            />
          </pattern>
          <pattern
            id="grain"
            width="183"
            height="131"
            patternUnits="userSpaceOnUse"
          >
            <filter id="paper">
              <feTurbulence
                type="fractalNoise"
                baseFrequency=".36"
                numOctaves="3"
                stitchTiles="stitch"
              />
            </filter>
            <rect
              width="100%"
              height="100%"
              filter="url(#paper)"
              opacity=".30"
            />
          </pattern>
          {codes.map((id) => (
            <clipPath key={id} id={"boundary-" + id}>
              <polygon points={points(bounds[id])} />
            </clipPath>
          ))}
        </defs>
        <rect width="1060" height="927" fill="#e7d8b6" />
        <path
          d={"M" + points(coast) + " L500 927 H1060 V170 L1040 190 Z"}
          fill="url(#sea)"
        />
        <path
          d={"M" + points(coast) + " L500 927 H1060 V170 L1040 190 Z"}
          fill="url(#wave)"
        />
        <path
          d="M500 772l18 5 10 20-17 21-24 -4-6 -23z M848 610q16 -34 23 -26l-4 44-14 21-7 -9z"
          fill="#ddcfae"
          stroke="#777964"
        />
        {codes.map((id) => (
          <g key={id}>
            <polygon
              points={points(bounds[id])}
              fill={states[id].wash}
              stroke={states[id].ink}
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
            <g clipPath={"url(#boundary-" + id + ")"}>
              {cities.map((c, i) =>
                c.nation === id && realm.owner[c.name] !== id ? (
                  <polygon
                    key={c.name}
                    points={sectors[i]}
                    fill={states[realm.owner[c.name]].wash}
                    stroke={states[realm.owner[c.name]].ink}
                    strokeWidth="1.6"
                  />
                ) : null,
              )}
            </g>
          </g>
        ))}
        {peaks.map((p, i) => (
          <g
            key={i}
            transform={`translate(${p.x} ${p.y}) scale(${p.size})`}
            opacity=".52"
          >
            <path
              d="M-15 9L-8 3 -6 -2 1 -12 6 -7 8 -2 16 8 2 4Z"
              fill="#776949"
              stroke="#524834"
            />
            <path d="M0 -11 L-2 -2 -11 6 -4 1 -5 6 3 -1Z" fill="#f3e4b7" />
          </g>
        ))}
        {channels.map((path, i) => (
          <path
            key={i}
            d={path}
            stroke="#376f7a"
            strokeWidth={i === 0 ? 5 : i === 1 ? 4 : 2.5}
            fill="none"
            strokeLinejoin="round"
          />
        ))}
        <rect
          width="1060"
          height="927"
          fill="url(#grain)"
          style={{ mixBlendMode: "multiply" }}
        />
        {inscriptions.map(([name, x, y, a]) => (
          <text
            key={name}
            className="place"
            transform={`translate(${xy([x, y])}) rotate(${a})`}
          >
            {name}
          </text>
        ))}
        {roads.map(({ from: a, to: b }) => {
          const focus = a === selected || b === selected;
          const current = focus && (a === from || b === from);
          return (
            <line
              key={a + b}
              x1={centers[a][0]}
              y1={centers[a][1]}
              x2={centers[b][0]}
              y2={centers[b][1]}
              stroke={current ? "#ac2612" : focus ? "#fff1bd" : "#3d3629"}
              strokeWidth={current ? 5 : focus ? 3 : 1.6}
              opacity={focus ? 1 : 0.52}
              strokeDasharray={current ? "" : focus ? "8 4" : "4 5"}
            />
          );
        })}
        {cities.map((c) => {
          const n = c.name,
            [x, y, anchor] = labels[c.label];
          const nation = states[realm.owner[n]],
            cap = isCapital(n),
            target = selected === n;
          return (
            <g
              role="button"
              tabIndex={0}
              aria-label={nation.name + " · " + n}
              key={n}
              transform={`translate(${centers[n]})`}
              className={
                "seat" + (target ? " selected" : "") + (cap ? " capital" : "")
              }
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  choose(n);
                }
              }}
              onClick={(e) => {
                if (!drag.current?.moved) choose(n);
                e.stopPropagation();
              }}
            >
              <title>
                {n} · {nation.title} · 城防 {realm.walls[n]}
              </title>
              <circle r="15" fill="transparent" />
              <circle
                r={target ? 16 : 12}
                fill="none"
                strokeWidth="3.5"
                className="cursor"
              />
              {cap ? (
                <path
                  d="M-11 -11H11V11H-11ZM-4 -4v8h8v-8Z"
                  fill={nation.ink}
                  fillRule="evenodd"
                  stroke="#fff2d1"
                  strokeWidth="2.4"
                />
              ) : (
                <circle
                  r="7"
                  fill={nation.ink}
                  stroke="#fff1ce"
                  strokeWidth="2.5"
                />
              )}
              <text x={x} y={y} textAnchor={anchor} fill={nation.ink}>
                {n}
              </text>
            </g>
          );
        })}
      </svg>
      <div className="atlas-zoom">
        <button
          aria-label="放大舆图"
          onClick={() => zoom(0.5)}
          disabled={view.z === 3}
        >
          <Plus />
        </button>
        <button
          aria-label="缩小舆图"
          onClick={() => zoom(-0.5)}
          disabled={view.z === 1}
        >
          <Minus />
        </button>
        <button aria-label="复原舆图" onClick={() => move(0, 0, 1)}>
          <RotateCcw />
        </button>
      </div>
      <div className="atlas-legend">
        <span>▣ 国都　● 城镇</span>
        <small>滚轮缩放 · 拖动画面</small>
      </div>
    </div>
  );
}
