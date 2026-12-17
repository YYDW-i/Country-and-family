import type { GameMap, TroopType } from "../core/types";
import { historicalArtwork } from "./historicalArt";
export function mapArtwork(map: GameMap): HTMLCanvasElement {
  if (map.battlefield) return historicalArtwork(map);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 2560;
  const c = canvas.getContext("2d")!;
  const s = 2560 / map.size;
  c.fillStyle = "#d6d3ad";
  c.fillRect(0, 0, 2560, 2560);
  const colors = {
    plain: "#d6d3ad",
    hill: "#bfc298",
    forest: "#a9b78c",
    mountain: "#a0ad94",
    marsh: "#a9bdac",
    river: "#74a3ad",
    road: "#c4a571",
    bridge: "#8eafb0",
  };
  for (let y = 0; y < map.size; y++)
    for (let x = 0; x < map.size; x++) {
      c.fillStyle = colors[map.cells[y * map.size + x]];
      c.fillRect(x * s, y * s, s, s);
    }
  const soft = document.createElement("canvas");
  soft.width = soft.height = 2560;
  soft.getContext("2d")!.drawImage(canvas, 0, 0);
  c.filter = "blur(16px)";
  c.drawImage(soft, 0, 0);
  c.filter = "none";
  // 本地原创程序化舆图：纤维、山脉、林木与等高线。
  let seed = 7429;
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  c.globalAlpha = 0.06;
  for (let i = 0; i < 48000; i++) {
    c.fillStyle = rand() > 0.5 ? "#fff9dd" : "#526144";
    c.fillRect(rand() * 2560, rand() * 2560, rand() * 3 + 1, rand() * 2 + 1);
  }
  c.globalAlpha = 1;
  for (let y = 2; y < map.size - 2; y += 2)
    for (let x = 2; x < map.size - 2; x += 2) {
      const t = map.cells[y * map.size + x],
        px = (x + rand()) * s,
        py = (y + rand()) * s;
      if (t === "forest") {
        for (let i = 0; i < 3; i++) {
          const tx = px + i * 8,
            ty = py + rand() * 10;
          c.fillStyle = "#536d55";
          c.globalAlpha = 0.35;
          c.beginPath();
          c.ellipse(tx, ty + 7, 9, 4, 0, 0, 7);
          c.fill();
          c.globalAlpha = 1;
          c.strokeStyle = "#69785a";
          c.lineWidth = 1.5;
          c.beginPath();
          c.moveTo(tx, ty + 8);
          c.lineTo(tx, ty - 8);
          c.stroke();
          c.fillStyle = ["#718466", "#829373", "#617c63"][i];
          c.beginPath();
          c.moveTo(tx, ty - 16);
          c.lineTo(tx - 8, ty + 3);
          c.lineTo(tx + 8, ty + 3);
          c.closePath();
          c.fill();
        }
      }
      if (t === "mountain" || t === "hill") {
        const h = t === "mountain" ? 35 : 12;
        c.strokeStyle = "#697663";
        c.lineWidth = 1.2;
        c.fillStyle = t === "mountain" ? "#a3ac91" : "#b9c09a";
        c.beginPath();
        c.moveTo(px - 24, py + 15);
        c.lineTo(px - 8, py - h * 0.5);
        c.lineTo(px, py - h);
        c.lineTo(px + 12, py - h * 0.3);
        c.lineTo(px + 27, py + 15);
        c.fill();
        c.stroke();
        c.fillStyle = "#798b77";
        c.globalAlpha = 0.35;
        c.beginPath();
        c.moveTo(px, py - h);
        c.lineTo(px + 2, py + 10);
        c.lineTo(px + 26, py + 15);
        c.fill();
        c.globalAlpha = 1;
      }
    }
  // 纸纹之上按通行格描出岸线、驿道和桥板，编辑地图也沿用同一底图。
  if (!map.id.startsWith("lm-")) {
    const n = map.size;
    map.cells.forEach((t, i) => {
      const x = (i % n) * s,
        y = Math.floor(i / n) * s;
      if (t === "marsh" && rand() < 0.32) {
        c.strokeStyle = "#719b8e";
        c.lineWidth = 1.5;
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(x + s * 0.67, y);
        c.stroke();
      }
      if (t === "river" || t === "road" || t === "bridge") {
        c.fillStyle =
          t === "river"
            ? "#78a8b2b0"
            : t === "bridge"
              ? "#8b6a44"
              : "#dabc86d9";
        c.fillRect(x, y, s, s);
        if (t === "bridge") {
          c.fillStyle = "#dcbe88";
          c.fillRect(x + 1, y + 1, s - 2, s - 2);
        } else {
          c.strokeStyle = t === "river" ? "#427886" : "#ae8856";
          c.lineWidth = 1.7;
          for (const [j, dx, dy, u, v] of [
            [i - 1, 0, 0, 0, 1],
            [i + 1, 1, 0, 1, 1],
            [i - n, 0, 0, 1, 0],
            [i + n, 0, 1, 1, 1],
          ]) {
            if (map.cells[j] === t || map.cells[j] === "bridge") continue;
            c.beginPath();
            c.moveTo(x + dx * s, y + dy * s);
            c.lineTo(x + u * s, y + v * s);
            c.stroke();
          }
        }
      }
    });
  }
  if (map.id.startsWith("lm-")) {
    for (const f of map.facilities.filter((f) => f.type === "bridge")) {
      c.fillStyle = "#ac9467";
      c.fillRect((f.position.x - 9) * s, (f.position.y - 2) * s, 18 * s, 4 * s);
    }
  }
  // 边缘渐暗，保持沙盘纸张质感。
  const gradient = c.createRadialGradient(1280, 1280, 650, 1280, 1280, 1720);
  gradient.addColorStop(0, "#393e2500");
  gradient.addColorStop(1, "#323e2955");
  c.fillStyle = gradient;
  c.fillRect(0, 0, 2560, 2560);
  return canvas;
}
export function soldierArtwork(
  type: TroopType,
  enemy: boolean,
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = 48;
  canvas.height = 64;
  const c = canvas.getContext("2d")!;
  if (
    ["rifleInfantry", "machineGunners", "engineers", "mountedRifles"].includes(
      type,
    )
  ) {
    if (type === "mountedRifles") {
      c.fillStyle = "#574936";
      c.beginPath();
      c.ellipse(24, 46, 19, 9, 0, 0, Math.PI * 2);
      c.fill();
      c.fillRect(6, 45, 4, 17);
      c.fillRect(36, 45, 4, 17);
      c.beginPath();
      c.ellipse(40, 33, 5, 13, -0.3, 0, Math.PI * 2);
      c.fill();
    }
    c.fillStyle = "#17231e55";
    c.beginPath();
    c.ellipse(25, 56, 16, 5, 0, 0, 7);
    c.fill();
    c.fillStyle = "#2c3938";
    c.fillRect(15, 38, 7, 18);
    c.fillRect(27, 38, 7, 18);
    c.fillStyle = enemy ? "#80745a" : "#70837a";
    c.fillRect(12, 24, 25, 24);
    c.fillStyle = "#b69c7e";
    c.beginPath();
    c.arc(24, 18, 7, 0, 7);
    c.fill();
    c.fillStyle = enemy ? "#69634c" : "#657d77";
    c.fillRect(16, 9, 17, 8);
    c.fillRect(13, 15, 23, 3);
    if (!enemy) {
      c.fillStyle = "#ad4435";
      c.fillRect(23, 11, 3, 3);
    }
    c.fillStyle = "#564631";
    c.fillRect(12, 33, 26, 4);
    c.fillStyle = "#252e2b";
    c.fillRect(30, 31, type === "machineGunners" ? 17 : 14, 3);
    c.fillStyle = "#514c39";
    c.fillRect(17, 37, 18, 3);
    if (type === "engineers") {
      c.fillStyle = "#a79162";
      c.fillRect(4, 28, 8, 17);
      c.strokeStyle = "#c6bd97";
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(7, 22);
      c.lineTo(10, 48);
      c.stroke();
    }
    return canvas;
  }
  const red = enemy ? "#9a5145" : "#365f65",
    light = enemy ? "#d59c7c" : "#8caeb0",
    cavalry = type.includes("Cavalry");
  c.fillStyle = "#1c292550";
  c.beginPath();
  c.ellipse(24, 55, 17, 6, -0.3, 0, 7);
  c.fill();
  if (cavalry) {
    c.fillStyle = "#4b4033";
    c.beginPath();
    c.ellipse(23, 43, 10, 17, -0.25, 0, 7);
    c.fill();
    c.fillStyle = "#2e3029";
    c.fillRect(14, 46, 4, 15);
    c.fillRect(28, 47, 4, 14);
    c.beginPath();
    c.ellipse(19, 26, 6, 10, -0.4, 0, 7);
    c.fill();
    c.fillStyle = "#af9a77";
    c.fillRect(17, 35, 13, 9);
  }
  c.fillStyle = "#293c3a";
  c.fillRect(15, 40, 6, cavalry ? 10 : 16);
  c.fillRect(26, 40, 6, cavalry ? 10 : 16);
  c.fillStyle = "#1d2828";
  c.fillRect(13, 53, 9, 4);
  c.fillRect(26, 53, 9, 4);
  c.fillStyle = red;
  c.beginPath();
  c.moveTo(13, 24);
  c.lineTo(34, 24);
  c.lineTo(37, 46);
  c.lineTo(11, 46);
  c.closePath();
  c.fill();
  c.fillStyle = "#758582";
  c.fillRect(17, 26, 14, 15);
  c.strokeStyle = "#384f4e";
  c.lineWidth = 1;
  for (let y = 27; y < 42; y += 4) {
    c.beginPath();
    c.moveTo(17, y);
    c.lineTo(31, y);
    c.stroke();
  }
  c.fillStyle = light;
  c.fillRect(10, 25, 7, 5);
  c.fillRect(31, 25, 7, 5);
  c.fillStyle = "#b49c7c";
  c.beginPath();
  c.arc(24, 18, 6, 0, 7);
  c.fill();
  c.fillStyle = "#405552";
  c.beginPath();
  c.arc(24, 16, 8, Math.PI, Math.PI * 2);
  c.lineTo(33, 18);
  c.lineTo(15, 18);
  c.fill();
  c.fillStyle = red;
  c.fillRect(23, 5, 3, 9);
  c.strokeStyle = "#b3b5a1";
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(39, 9);
  c.lineTo(39, 49);
  c.stroke();
  c.fillStyle = "#e1dac0";
  c.beginPath();
  c.moveTo(39, 0);
  c.lineTo(35, 13);
  c.lineTo(42, 13);
  c.fill();
  if (type === "archers") {
    c.clearRect(35, 0, 10, 45);
    c.strokeStyle = "#bba16f";
    c.lineWidth = 2;
    c.beginPath();
    c.arc(34, 29, 14, -1.2, 1.2);
    c.stroke();
    c.strokeStyle = "#e1d6b4";
    c.beginPath();
    c.moveTo(39, 16);
    c.lineTo(39, 42);
    c.stroke();
  }
  if (type.includes("Infantry")) {
    c.fillStyle = red;
    c.strokeStyle = "#bca97c";
    c.lineWidth = 2;
    c.beginPath();
    c.ellipse(12, 36, 8, 12, -0.2, 0, 7);
    c.fill();
    c.stroke();
    c.fillStyle = "#c8b581";
    c.fillRect(10, 29, 2, 14);
  }
  return canvas;
}
