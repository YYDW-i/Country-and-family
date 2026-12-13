import type { GameMap, Point } from "../core/types";
export function historicalArtwork(map: GameMap): HTMLCanvasElement {
  const meta = map.battlefield!,
    canvas = document.createElement("canvas");
  canvas.width = canvas.height = 2560;
  const c = canvas.getContext("2d")!,
    s = 2560 / map.size;
  const palette =
    meta.palette === "loess"
      ? {
          plain: "#cfbd8e",
          hill: "#bca578",
          mountain: "#9c8861",
          forest: "#87916a",
          marsh: "#8f9f8d",
          river: "#7eafb2",
          road: "#e1d2a6",
          bridge: "#91b5af",
        }
      : meta.palette === "highland"
        ? {
            plain: "#c9d1bb",
            hill: "#acb9a3",
            mountain: "#849591",
            forest: "#768b74",
            marsh: "#87a9a0",
            river: "#75a4ad",
            road: "#d8d5b6",
            bridge: "#91b5af",
          }
        : {
            plain: "#d4d2aa",
            hill: "#b5be94",
            mountain: "#90a085",
            forest: "#7e9b76",
            marsh: "#a0b8a2",
            river: "#79a6ad",
            road: "#dfd6af",
            bridge: "#91b5af",
          };
  for (let y = 0; y < map.size; y++)
    for (let x = 0; x < map.size; x++) {
      c.fillStyle = palette[map.cells[y * map.size + x]];
      c.fillRect(x * s, y * s, s + 0.5, s + 0.5);
    }
  const soft = document.createElement("canvas");
  soft.width = soft.height = 2560;
  soft.getContext("2d")!.drawImage(canvas, 0, 0);
  c.filter = "blur(5px)";
  c.drawImage(soft, 0, 0);
  c.filter = "none";
  let seed = 1739;
  for (const ch of map.id) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  c.globalAlpha = 0.07;
  for (let k = 0; k < 28000; k++) {
    c.fillStyle = random() > 0.5 ? "#fff8da" : "#344c3a";
    c.fillRect(
      random() * 2560,
      random() * 2560,
      1 + random() * 3,
      1 + random() * 2,
    );
  }
  c.globalAlpha = 1;
  // Sparse contour hachures follow the playable cells, including snowy ridges
  // and loess gullies. They never draw a ridge across a marked road or river.
  for (let y = 4; y < map.size - 3; y += 4)
    for (let x = 4; x < map.size - 3; x += 4) {
      const t = map.cells[y * map.size + x],
        px = (x + random()) * s,
        py = (y + random()) * s;
      c.save();
      c.translate(px, py);
      if (t === "mountain" || t === "hill") {
        const h = t === "mountain" ? 17 : 6,
          w = t === "mountain" ? 18 : 13;
        c.beginPath();
        c.moveTo(-w, 7);
        c.lineTo(-4, -h * 0.45);
        c.lineTo(0, -h);
        c.lineTo(w, 7);
        c.strokeStyle = meta.palette === "loess" ? "#806c4d88" : "#52685c88";
        c.lineWidth = 1.2;
        c.stroke();
        c.beginPath();
        c.moveTo(0, -h);
        c.lineTo(4, 7);
        c.lineTo(w, 7);
        c.fillStyle = meta.palette === "loess" ? "#836f4f44" : "#5f7a7044";
        c.fill();
        if (t === "mountain" && meta.palette === "highland") {
          c.beginPath();
          c.moveTo(-7, -h * 0.25);
          c.lineTo(0, -h);
          c.lineTo(7, -h * 0.25);
          c.fillStyle = "#e7ede4";
          c.fill();
        }
      } else if (t === "forest") {
        c.fillStyle = "#496c5599";
        c.beginPath();
        c.moveTo(0, -11);
        c.lineTo(-7, 5);
        c.lineTo(7, 5);
        c.fill();
        c.strokeStyle = "#516750";
        c.beginPath();
        c.moveTo(0, 0);
        c.lineTo(0, 10);
        c.stroke();
      } else if (t === "marsh") {
        c.strokeStyle = "#4f807b66";
        c.beginPath();
        c.moveTo(-8, 3);
        c.lineTo(8, 3);
        c.moveTo(-2, 0);
        c.lineTo(-4, -5);
        c.moveTo(1, 0);
        c.lineTo(4, -7);
        c.stroke();
      }
      c.restore();
    }
  const path = (pts: Point[]) => {
    c.beginPath();
    pts.forEach((p, i) =>
      i ? c.lineTo(p.x * s, p.y * s) : c.moveTo(p.x * s, p.y * s),
    );
  };
  for (const r of meta.rivers) {
    path(r.points);
    c.strokeStyle = "#456f7f77";
    c.lineWidth = 1.3;
    c.stroke();
  }
  const label = (text: string, p: Point, color = "#3c5345", font = 23) => {
    c.save();
    c.font = `${font}px "KaiTi","Microsoft YaHei",serif`;
    c.textAlign = "center";
    c.lineWidth = 5;
    c.strokeStyle = "#e8e2c5cc";
    c.strokeText(text, p.x * s, p.y * s);
    c.fillStyle = color;
    c.fillText(text, p.x * s, p.y * s);
    c.restore();
  };
  for (const r of meta.rivers) {
    const p = r.points[Math.floor(r.points.length / 2)];
    label(r.name, { x: p.x + 8, y: p.y - 8 }, "#365e71", 27);
  }
  for (const cr of meta.crossings) {
    const [a, b] = cr.banks,
      m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
      angle = Math.atan2(b.y - a.y, b.x - a.x),
      length = Math.hypot(b.x - a.x, b.y - a.y) * s;
    c.save();
    c.translate(m.x * s, m.y * s);
    c.rotate(angle);
    if (cr.kind === "bridge") {
      c.fillStyle = "#8e7752";
      c.fillRect(-length / 2, -9, length, 18);
      c.strokeStyle = "#dbc89b";
      c.lineWidth = 2;
      for (let x = -length / 2 + 3; x < length / 2; x += 8) {
        c.beginPath();
        c.moveTo(x, -9);
        c.lineTo(x, 9);
        c.stroke();
      }
      c.strokeStyle = "#544f3b";
      c.strokeRect(-length / 2, -11, length, 22);
    } else {
      c.setLineDash(cr.kind === "ford" ? [4, 6] : [9, 8]);
      c.strokeStyle = cr.kind === "ford" ? "#e0d7ad" : "#e6d8b7";
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(-length / 2, 0);
      c.lineTo(length / 2, 0);
      c.stroke();
      c.setLineDash([]);
      if (cr.kind === "ferry") {
        c.beginPath();
        c.ellipse(0, 0, 20, 7, 0, 0, Math.PI * 2);
        c.fillStyle = "#70644a";
        c.fill();
        c.strokeStyle = "#d0be94";
        c.stroke();
        c.fillStyle = "#a89673";
        c.fillRect(-7, -4, 14, 8);
      }
    }
    c.restore();
    label(
      cr.name + { bridge: "·桥", ferry: "·渡", ford: "·涉" }[cr.kind],
      { x: m.x + 12, y: m.y - 8 },
      "#5a513a",
      20,
    );
  }
  for (const z of [...meta.checkpoints, ...meta.objectives]) {
    path([...z.polygon, z.polygon[0]]);
    c.fillStyle = meta.objectives.includes(z) ? "#a47c3620" : "#904c3f16";
    c.fill();
    c.strokeStyle = meta.objectives.includes(z) ? "#947344b0" : "#92564399";
    c.lineWidth = 2;
    c.setLineDash([10, 8]);
    c.stroke();
    c.setLineDash([]);
    label(
      z.name,
      { x: (z.polygon[0].x + z.polygon[2].x) / 2, y: z.polygon[0].y + 5 },
      "#785137",
      23,
    );
  }
  for (const l of meta.landmarks) {
    if (l.kind === "town") {
      c.fillStyle = "#756b4d";
      c.fillRect(l.position.x * s - 5, l.position.y * s - 5, 10, 10);
    }
    label(
      l.name,
      { x: l.position.x, y: l.position.y - 3 },
      l.kind === "battle"
        ? "#8c4337"
        : l.kind === "ridge"
          ? "#4c6655"
          : "#3b5145",
      l.kind === "town" ? 25 : 22,
    );
  }
  c.strokeStyle = "#b3554199";
  c.lineWidth = 3;
  c.beginPath();
  c.arc(meta.entry.x * s, meta.entry.y * s, 20, 0, Math.PI * 2);
  c.stroke();
  label("集结", { x: meta.entry.x, y: meta.entry.y + 8 }, "#864a3c", 20);
  const vignette = c.createRadialGradient(1280, 1280, 900, 1280, 1280, 1800);
  vignette.addColorStop(0, "#263c2900");
  vignette.addColorStop(1, "#263c293d");
  c.fillStyle = vignette;
  c.fillRect(0, 0, 2560, 2560);
  return canvas;
}
