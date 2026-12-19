import { useEffect, useRef, useState, type PointerEvent } from "react";
import { ArrowLeft, Undo2, Redo2, Save } from "lucide-react";
import type { GameMap, Terrain, Point } from "../core/types";
import {
  template,
  sites,
  placeSite,
  terrainNames,
  startingPositions,
} from "../systems/customMaps";
import scenarios from "../../data/scenarios.json";
import "./studio.css";

const palette: Record<Terrain, string> = {
  plain: "#dfd3a8",
  hill: "#b9a26c",
  forest: "#62815a",
  mountain: "#554f49",
  marsh: "#8faca0",
  river: "#4485ac",
  bridge: "#99512e",
  road: "#ffedc4",
};
function paint(c: HTMLCanvasElement, map: GameMap, editor = false) {
  const ctx = c.getContext("2d")!,
    s = c.width / map.size;
  map.cells.forEach((t, i) => {
    ctx.fillStyle = palette[t];
    ctx.fillRect((i % map.size) * s, Math.floor(i / map.size) * s, s, s);
  });
  if (editor) {
    ctx.fillStyle = "#117c6729";
    ctx.fillRect(0, 12 * s, 48 * s, 104 * s);
    ctx.fillStyle = "#bb4d3526";
    ctx.fillRect(80 * s, 12 * s, 48 * s, 104 * s);
    ctx.strokeStyle = "#39352433";
    ctx.lineWidth = 1;
    for (let i = 0; i < 128; i += 8) {
      ctx.beginPath();
      ctx.moveTo(i * s, 0);
      ctx.lineTo(i * s, c.height);
      ctx.moveTo(0, i * s);
      ctx.lineTo(c.width, i * s);
      ctx.stroke();
    }
  }
  for (const f of map.facilities) {
    const x = (f.position.x + 0.5) * s,
      y = (f.position.y + 0.5) * s;
    ctx.fillStyle =
      f.owner === "sheng"
        ? "#124b46"
        : f.owner === "shuo"
          ? "#972f28"
          : "#4c3c26";
    ctx.strokeStyle = "#fff6cc";
    ctx.lineWidth = s * 0.6;
    ctx.beginPath();
    ctx.arc(x, y, editor ? s * 1.3 : (c.width * 2.7) / 128, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    if (editor) {
      ctx.font = "bold 19px Microsoft YaHei";
      ctx.textAlign = "center";
      ctx.lineWidth = 5;
      const tx = Math.max(25, Math.min(c.width - 25, x)),
        ty = y < 40 ? y + 34 : y - 17;
      ctx.strokeText(f.name, tx, ty);
      ctx.fillText(f.name, tx, ty);
    }
  }
}
export function MapPreview({ map }: { map: GameMap }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => paint(ref.current!, map), [map]);
  return (
    <canvas
      aria-label="地形预览"
      className="map-mini"
      ref={ref}
      width={256}
      height={256}
    />
  );
}
export function MapStudio({
  initial,
  onSave,
  onExit,
}: {
  initial?: GameMap;
  onSave: (m: GameMap) => void;
  onExit: () => void;
}) {
  const [map, setMap] = useState(() =>
      initial ? structuredClone(initial) : template(),
    ),
    [name, setName] = useState(initial?.customName ?? ""),
    [tool, setTool] = useState("forest"),
    [radius, setRadius] = useState(3),
    [error, setError] = useState(""),
    [cursor, setCursor] = useState<Point>();
  const undo = useRef<GameMap[]>([]),
    redo = useRef<GameMap[]>([]),
    ref = useRef<HTMLCanvasElement>(null),
    last = useRef<Point | null>(null);
  useEffect(() => paint(ref.current!, map, true), [map]);
  function remember() {
    undo.current.push(structuredClone(map));
    if (undo.current.length > 40) undo.current.shift();
    redo.current = [];
    setError("");
  }
  function draw(e: PointerEvent<HTMLCanvasElement>, start = false) {
    const c = e.currentTarget,
      b = c.getBoundingClientRect();
    const cell = (v: number) => Math.max(0, Math.min(127, Math.floor(v * 128)));
    const p = {
      x: cell((e.clientX - b.left) / b.width),
      y: cell((e.clientY - b.top) / b.height),
    };
    setCursor(p);
    if (start) {
      c.setPointerCapture(e.pointerId);
      remember();
      setMap({ ...map });
      last.current = p;
    }
    if (!last.current || !c.hasPointerCapture(e.pointerId)) return;
    if (tool in sites) {
      if (start || tool === "west" || tool === "city")
        try {
          placeSite(map, tool, p);
        } catch (err) {
          setError((err as Error).message);
        }
    } else {
      const prev = last.current,
        dx = p.x - prev.x,
        dy = p.y - prev.y,
        steps = Math.max(1, Math.abs(dx), Math.abs(dy));
      for (let i = 0; i <= steps; i++) {
        const cx = prev.x + Math.round((dx * i) / steps),
          cy = prev.y + Math.round((dy * i) / steps);
        for (
          let y = Math.max(0, cy - radius + 1);
          y <= Math.min(127, cy + radius - 1);
          y++
        )
          for (
            let x = Math.max(0, cx - radius + 1);
            x <= Math.min(127, cx + radius - 1);
            x++
          )
            if ((x - cx) ** 2 + (y - cy) ** 2 < radius ** 2)
              map.cells[y * 128 + x] = tool as Terrain;
      }
    }
    last.current = p;
    paint(c, map, true);
  }
  return (
    <section className="map-studio">
      <header>
        <button className="frame-back" onClick={onExit}>
          <ArrowLeft size={17} />
          返回选图
        </button>
        <h2>绘制战场</h2>
        <input
          aria-label="地图名称"
          placeholder="地图名称（最多16字）"
          value={name}
          maxLength={16}
          onChange={(e) => setName(e.target.value)}
        />
        <button
          className="primary-button"
          onClick={() => {
            try {
              const customName = name.trim();
              if (!customName) throw Error("请为地图命名");
              startingPositions(map);
              onSave({ ...map, customName });
            } catch (e) {
              setError(
                e instanceof DOMException
                  ? "本地空间不足，未能保存地图"
                  : (e as Error).message,
              );
            }
          }}
        >
          <Save size={17} />
          保存地图
        </button>
      </header>
      <div className="map-desk">
        <div className="cartography">
          <canvas
            width={768}
            height={768}
            ref={ref}
            aria-label="战场画布"
            onPointerDown={(e) => draw(e, true)}
            onPointerMove={(e) => draw(e)}
            onPointerUp={(e) => {
              draw(e);
              last.current = null;
            }}
            onLostPointerCapture={() => {
              last.current = null;
            }}
            onPointerLeave={() => setCursor(undefined)}
          />
          {cursor && (
            <i
              style={{
                left: (cursor.x + 0.5) / 1.28 + "%",
                top: (cursor.y + 0.5) / 1.28 + "%",
                width: ((tool in sites ? 1 : radius) * 2 - 1) / 1.28 + "%",
              }}
            />
          )}
        </div>
        <aside>
          <div className="map-tools">
            <button
              disabled={!undo.current.length}
              onClick={() => {
                redo.current.push(map);
                setMap(undo.current.pop()!);
                setError("");
              }}
            >
              <Undo2 size={16} />
              撤销
            </button>
            <button
              disabled={!redo.current.length}
              onClick={() => {
                undo.current.push(map);
                setMap(redo.current.pop()!);
                setError("");
              }}
            >
              <Redo2 size={16} />
              重做
            </button>
          </div>
          <select
            aria-label="选用底图"
            value="choose"
            onChange={(e) => {
              remember();
              setMap(template(e.target.value));
            }}
          >
            <option disabled value="choose">
              更换底图 · 可撤销
            </option>
            <option value="">空白平原</option>
            {scenarios.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <h4>
            绘制地形 <small>拖动画笔 · 平原可擦除</small>
          </h4>
          <div className="map-tools">
            {Object.entries(terrainNames).map(([k, v]) => (
              <button
                key={k}
                aria-pressed={tool === k}
                onClick={() => setTool(k)}
              >
                <i style={{ background: palette[k as Terrain] }} />
                {v}
              </button>
            ))}
          </div>
          <label>
            笔宽 {2 * radius - 1} 格
            <input
              aria-label="笔宽"
              type="range"
              min={1}
              max={9}
              value={radius}
              onChange={(e) => setRadius(+e.target.value)}
            />
          </label>
          <h4>
            布设据点 <small>点击添加或移动主营</small>
          </h4>
          <div className="map-tools sites">
            {Object.entries(sites).map(([k, v]) => (
              <button
                key={k}
                aria-pressed={tool === k}
                onClick={() => setTool(k)}
              >
                {v}
              </button>
            ))}
          </div>
          {error ? (
            <strong role="alert">{error}</strong>
          ) : (
            <p>
              绿区设我营，红区设敌城。分营与关隘可重复放置。桥梁需贯穿两岸，据点相距至少
              8 格。
            </p>
          )}
        </aside>
      </div>
    </section>
  );
}
