import type { GameMap, Terrain } from "../core/types";
type PackedMap = GameMap & { cellRuns?: [Terrain, number][] };
const terrain = [
  "plain",
  "hill",
  "forest",
  "mountain",
  "marsh",
  "river",
  "bridge",
  "road",
];
export function packMap(map: GameMap): PackedMap {
  if (map.size === 128) return map;
  const runs: [Terrain, number][] = [];
  for (const t of map.cells) {
    const last = runs.at(-1);
    if (last?.[0] === t) last[1]++;
    else runs.push([t, 1]);
  }
  return { ...map, cells: [], cellRuns: runs };
}
export function unpackMap(map: PackedMap): GameMap {
  if (!map?.cellRuns) return map;
  if (
    ![128, 256, 384].includes(map.size) ||
    !Array.isArray(map.cellRuns) ||
    map.cellRuns.length > map.size * map.size ||
    map.cells?.length !== 0
  )
    throw new Error("压缩地图损坏");
  const cells: Terrain[] = [];
  for (const pair of map.cellRuns) {
    if (
      !Array.isArray(pair) ||
      pair.length !== 2 ||
      !terrain.includes(pair[0]) ||
      !Number.isSafeInteger(pair[1]) ||
      pair[1] < 1 ||
      cells.length + pair[1] > map.size * map.size
    )
      throw new Error("压缩地图计数无效");
    for (let i = 0; i < pair[1]; i++) cells.push(pair[0]);
  }
  if (cells.length !== map.size * map.size) throw new Error("压缩地图长度无效");
  const { cellRuns: _, ...rest } = map;
  return { ...rest, cells };
}
