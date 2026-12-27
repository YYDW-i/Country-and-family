import { gameStorage } from "../persistence/player";
import type { GameMap, Point, Terrain } from "../core/types";
import { distance, makeMap, passable } from "./map";

export const terrainNames: Record<Terrain, string> = {
  plain: "平原",
  hill: "丘陵",
  forest: "森林",
  mountain: "山峰",
  marsh: "沼泽",
  river: "河流",
  bridge: "桥梁",
  road: "驿道",
};
const tiles = Object.keys(terrainNames) as Terrain[];
const key = "shanhe.maps.v1";
export const sites: Record<string, string> = {
  west: "我营",
  city: "敌城",
  campA: "我方分营",
  campB: "敌方分营",
  gate: "关隘",
  remove: "移除",
};
export function placeSite(map: GameMap, tool: string, p: Point) {
  const list = map.facilities;
  if (tool === "west" || tool === "city") {
    list.find((f) => f.id === tool)!.position = p;
    return;
  }
  if (tool === "remove") {
    const i = list.findIndex(
      (f) => !["west", "city"].includes(f.id) && distance(f.position, p) < 4,
    );
    if (i >= 0) list.splice(i, 1);
    return;
  }
  if (list.length >= 32) throw Error("最多可设 32 座据点");
  let n = 1;
  while (list.some((f) => f.id === "site-" + n)) n++;
  const owner = tool === "campA" ? "sheng" : tool === "campB" ? "shuo" : null;
  list.push({
    id: "site-" + n,
    name: sites[tool] + n,
    type: owner ? "camp" : "pass",
    owner,
    origin: owner,
    position: p,
    capture: 0,
    food: owner ? 60000 : 0,
  });
}
export function template(id = "") {
  const map = makeMap(id || "linchuan");
  if (!id) map.cells.fill("plain");
  map.id = "linchuan";
  const gates = map.facilities.filter((f) => f.type === "pass");
  map.facilities = map.facilities.filter((f) =>
    ["west", "city"].includes(f.id),
  );
  for (const f of map.facilities) {
    f.name = sites[f.id];
    f.origin = f.owner;
    f.position = { x: Math.floor(f.position.x), y: Math.floor(f.position.y) };
  }
  if (id)
    for (const f of gates)
      placeSite(map, "gate", {
        x: Math.floor(f.position.x),
        y: Math.floor(f.position.y),
      });
  return map;
}
// 从两营沿可通行格向外展开，落点和据点必须处在同一片连通区域。
export function startingPositions(map: GameMap) {
  const n = map.size,
    k = n / 128;
  const wave = (west: boolean) => {
    const home = map.facilities.find(
      (f) => f.id === (west ? "west" : "city"),
    )!.position;
    if (
      !passable(map, home) ||
      (west ? home.x > 48 * k : home.x < 80 * k) ||
      home.y < 12 * k ||
      home.y > 116 * k
    )
      throw Error("两营须放在可通行的部署区内（左、右色带）");
    const slots: Point[] = [],
      queue = [home],
      seen = new Set([home.y * n + home.x]);
    for (let i = 0; i < queue.length; i++) {
      const p = queue[i];
      if (
        slots.length < 6 &&
        (west ? p.x <= 48 * k : p.x >= 80 * k) &&
        p.y >= 12 * k &&
        p.y <= 116 * k &&
        distance(home, p) >= 5 * k &&
        slots.every((q) => distance(p, q) >= 5 * k)
      )
        slots.push(p);
      if (west || slots.length < 6)
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]) {
          const q = { x: p.x + dx, y: p.y + dy },
            index = q.y * n + q.x;
          if (!seen.has(index) && passable(map, q)) {
            seen.add(index);
            queue.push(q);
          }
        }
    }
    if (slots.length !== 6) throw Error("两营附近需要留出六支军团的展开空间");
    if (west)
      for (const f of map.facilities) {
        if (!seen.has(f.position.y * n + f.position.x))
          throw Error(f.name + "不可达，请移开山峰或为河流架桥");
        if (
          map.facilities.some(
            (g) => f !== g && distance(f.position, g.position) < 8 * k,
          )
        )
          throw Error("据点间距须至少 8 格");
      }
    return slots;
  };
  return { sheng: wave(true), shuo: wave(false) };
}

export function loadMaps(): GameMap[] {
  try {
    const raw: unknown = JSON.parse(gameStorage().getItem(key) ?? "[]");
    if (!Array.isArray(raw)) return [];
    return raw.flatMap((r) => {
      try {
        if (
          typeof r.name !== "string" ||
          !r.name.trim() ||
          r.name.length > 16 ||
          !/^([0-7]){16384}$/.test(r.grid) ||
          !Array.isArray(r.sites) ||
          r.sites.length < 2 ||
          r.sites.length > 32
        )
          return [];
        const m = template();
        m.customName = r.name;
        m.cells = Array.from(r.grid as string, (d) => tiles[Number(d)]);
        const legacy =
          r.sites.length === 5 &&
          r.sites.every((s: unknown) => Array.isArray(s) && s.length === 2);
        const data = legacy
          ? [r.sites[0], r.sites[3], [...r.sites[4], "gate"]]
          : r.sites;
        for (const [i, [x, y, tool, id]] of data.entries()) {
          if (
            !Number.isInteger(x) ||
            !Number.isInteger(y) ||
            x < 0 ||
            y < 0 ||
            x >= 128 ||
            y >= 128
          )
            throw Error();
          if (i >= 2 && !["campA", "campB", "gate"].includes(tool))
            throw Error();
          placeSite(m, i === 0 ? "west" : i === 1 ? "city" : tool, { x, y });
          if (i >= 2 && id !== undefined) {
            if (
              !Number.isInteger(id) ||
              id < 1 ||
              id > 30 ||
              m.facilities.slice(0, -1).some((f) => f.id === "site-" + id)
            )
              throw Error();
            const f = m.facilities.at(-1)!;
            f.id = "site-" + id;
            f.name = sites[tool] + id;
          }
        }
        startingPositions(m);
        return [m];
      } catch {
        return [];
      }
    });
  } catch {
    return [];
  }
}
export function storeMaps(maps: GameMap[]) {
  gameStorage().setItem(
    key,
    JSON.stringify(
      maps.map((m) => ({
        name: m.customName,
        grid: m.cells.map((t) => tiles.indexOf(t)).join(""),
        sites: m.facilities.map((f) => [
          f.position.x,
          f.position.y,
          f.type === "pass" ? "gate" : f.owner === "sheng" ? "campA" : "campB",
          f.id.startsWith("site-") ? Number(f.id.slice(5)) : null,
        ]),
      })),
    ),
  );
}
