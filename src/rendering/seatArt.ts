import type { GameMap } from "../core/types";
import { elevations, terrainBook } from "../kingdoms/seatMap";

// Names are tied to the same hand-plotted channels as the traversable grid.
const waters: Record<string, string> = {
  敦煌: "党河",
  张掖: "黑河",
  武威: "石羊河",
  金城: "黄河",
  天水: "渭水",
  长安: "渭水",
  洛阳: "洛水",
  上党: "浊漳水",
  太原: "汾水",
  蓟: "永定河",
  辽东: "太子河",
  乐浪: "大同江",
  邺: "漳水",
  许昌: "颍水",
  临淄: "淄水",
  下邳: "泗水",
  寿春: "淮水",
  合肥: "南淝河",
  襄阳: "汉水",
  上庸: "堵河",
  武都: "西汉水",
  汉中: "汉水",
  剑阁: "嘉陵江",
  成都: "岷江",
  江州: "长江",
  永安: "长江",
  牂牁: "黔中溪谷",
  建宁: "南盘江",
  永昌: "怒江",
  西陵: "长江",
  江陵: "荆江",
  武昌: "长江",
  柴桑: "长江",
  建业: "长江",
  吴: "太湖",
  会稽: "曹娥江",
  长沙: "湘水",
  武陵: "沅水",
  豫章: "赣江",
  建安: "建溪",
  苍梧: "西江",
  番禺: "珠江",
  交趾: "红河",
  九真: "马江",
  日南: "沿海水道",
};
export function relief(c: CanvasRenderingContext2D, map: GameMap) {
  if (!map.seat) return;
  const height = elevations(map.seat),
    mirror = map.facilities.some((f) => f.id === "west" && f.type === "city");
  const tile = document.createElement("canvas");
  tile.width = tile.height = 256;
  const ctx = tile.getContext("2d")!,
    data = ctx.createImageData(256, 256);
  for (let y = 0; y < 256; y++)
    for (let x = 0; x < 256; x++) {
      const u = mirror ? 255 - x : x;
      const d = height(u + 2, y + 2) - height(u - 2, y - 2);
      const band =
        Math.floor(height(u, y) / 100) !==
        Math.floor(height(u + 1, y + 1) / 100);
      const j = y * 256 + x;
      if (["river", "bridge", "road"].includes(map.cells[j])) continue;
      data.data.set(
        d > 0
          ? [255, 237, 185, Math.min(82, d * 0.52)]
          : [26, 56, 43, Math.min(87, -d * 0.52) + (band ? 19 : 0)],
        j * 4,
      );
    }
  ctx.putImageData(data, 0, 0);
  c.drawImage(tile, 0, 0, c.canvas.width, c.canvas.height);
}
export function inscriptions(c: CanvasRenderingContext2D, map: GameMap) {
  if (!map.seat) return;
  const town = map.seat;
  const s = c.canvas.width / map.size;
  c.save();
  c.textAlign = "center";
  c.textBaseline = "middle";
  const ink = (
    text: string,
    x: number,
    y: number,
    color: string,
    water = false,
  ) => {
    c.font = (water ? 32 : 38) + "px KaiTi,serif";
    c.lineJoin = "round";
    c.lineWidth = 5;
    c.strokeStyle = water ? "#a5c6c6cc" : "#efe3bf9c";
    c.fillStyle = color;
    const label = text.split("").join(" ");
    c.strokeText(label, x * s, y * s);
    c.fillText(label, x * s, y * s);
  };
  // Keep type off roads, crossings and the play area's five strongpoints.
  let best = -Infinity,
    at = 0;
  for (let i = 0; i < map.cells.length; i++) {
    if (map.cells[i] !== "river") continue;
    const x = i % 256,
      y = Math.floor(i / 256);
    if (x < 37 || x > 218 || y < 49 || y > 200) continue;
    const space = Math.min(
      ...map.facilities.map((f) =>
        Math.hypot(f.position.x - x, f.position.y - y),
      ),
    );
    const score =
      Math.min(31, space) - 0.26 * Math.abs(x - 117) - 0.08 * Math.abs(y - 122);
    if (score > best) {
      best = score;
      at = i;
    }
  }
  if (at) ink(waters[town], at % 256, Math.floor(at / 256), "#2a5867", true);
  const title = terrainBook[town][0],
    y = map.facilities.find((f) => f.id === "south")!.position.y;
  ink(title, y >= 185 ? 66 : 157, 205, "#4e5a3a");
  c.restore();
}
