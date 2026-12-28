import type { GameMap, Point, Terrain, World } from "../core/types";
import samples from "../../data/seats-elevation.json";

// River centre lines (in a 0–100 square around each seat, north up) are
// intentionally schematic. The three pairs locate playable passes, not monuments.
type Layout = [string, string, number, number, number, number, number, number];
export const terrainBook: Record<string, Layout> = {
  敦煌: [
    "鸣沙山与党河绿洲",
    "26 100 38 76 48 54 45 35 32 0",
    95,
    58,
    142,
    132,
    112,
    184,
  ],
  张掖: [
    "祁连山北麓 · 黑河",
    "56 100 62 71 49 53 43 34 36 0",
    146,
    66,
    101,
    107,
    125,
    181,
  ],
  武威: [
    "石羊河冲积扇",
    "31 100 46 68 54 55 54 33 67 0",
    108,
    52,
    135,
    119,
    86,
    165,
  ],
  金城: [
    "黄河穿兰州谷地",
    "0 68 18 59 33 62 49 46 64 49 74 24 88 0",
    139,
    59,
    106,
    139,
    155,
    198,
  ],
  天水: [
    "陇山与渭河谷",
    "0 23 26 31 40 42 59 40 76 51 100 47",
    115,
    49,
    151,
    116,
    92,
    183,
  ],
  长安: [
    "北渭南秦 · 灞水东来",
    "0 48 18 45 35 41 53 43 76 36 100 39;80 100 72 77 59 55 60 41",
    119,
    57,
    152,
    138,
    93,
    185,
  ],
  洛阳: [
    "邙山南麓 · 伊洛河谷",
    "0 71 27 60 45 54 66 56 100 43;35 100 48 78 70 54",
    134,
    62,
    100,
    123,
    152,
    188,
  ],
  上党: [
    "太行山间 · 浊漳河",
    "18 100 33 75 42 52 44 32 70 19 100 24",
    92,
    76,
    157,
    109,
    121,
    205,
  ],
  太原: [
    "汾河纵贯晋阳盆地",
    "33 0 47 23 52 44 55 64 45 80 36 100",
    118,
    55,
    91,
    112,
    145,
    178,
  ],
  蓟: [
    "燕山余脉 · 永定河",
    "0 19 24 31 39 54 48 77 70 100",
    147,
    58,
    111,
    125,
    135,
    202,
  ],
  辽东: [
    "辽东平原 · 太子河",
    "100 12 78 27 57 43 42 47 26 66 0 73",
    116,
    72,
    141,
    152,
    93,
    201,
  ],
  乐浪: [
    "大同江曲流",
    "77 0 65 19 58 38 43 49 52 61 24 80 0 88",
    132,
    56,
    92,
    114,
    157,
    177,
  ],
  邺: [
    "太行山东麓 · 漳水",
    "0 31 26 39 49 46 71 41 100 26",
    106,
    71,
    141,
    128,
    112,
    193,
  ],
  许昌: [
    "颍川平畴 · 颍水",
    "0 8 22 19 31 46 41 62 69 73 93 100",
    138,
    48,
    98,
    146,
    156,
    204,
  ],
  临淄: [
    "鲁中丘陵 · 淄水",
    "32 100 49 76 53 53 49 30 59 0",
    126,
    61,
    104,
    130,
    148,
    178,
  ],
  下邳: [
    "泗水与沂水汇流",
    "12 0 29 23 47 55 70 71 82 100;67 0 58 24 47 55",
    117,
    50,
    150,
    143,
    96,
    186,
  ],
  寿春: [
    "淮水南岸 · 淝水",
    "0 53 20 38 38 47 56 38 72 43 100 16;28 100 48 67 48 43",
    139,
    64,
    87,
    122,
    146,
    185,
  ],
  合肥: [
    "江淮分水岭 · 南淝河",
    "6 18 32 33 45 46 53 57 68 73 100 84",
    112,
    77,
    152,
    103,
    89,
    159,
  ],
  襄阳: [
    "汉水南岸 · 岘山",
    "0 5 19 21 34 43 54 46 67 58 66 77 87 100",
    147,
    51,
    123,
    125,
    93,
    190,
  ],
  上庸: [
    "秦巴深谷 · 堵河",
    "0 82 30 69 50 55 43 36 70 23 81 0",
    99,
    51,
    149,
    152,
    128,
    191,
  ],
  武都: [
    "西汉水与白龙江山道",
    "0 32 26 48 43 44 57 63 58 82 78 100",
    116,
    59,
    90,
    118,
    142,
    169,
  ],
  汉中: [
    "汉水横贯秦巴盆地",
    "0 44 17 56 39 51 52 56 74 46 100 66",
    145,
    71,
    113,
    114,
    157,
    191,
  ],
  剑阁: [
    "剑门蜀道 · 嘉陵江",
    "58 0 65 26 81 34 69 62 79 86 92 100",
    103,
    57,
    148,
    103,
    92,
    179,
  ],
  成都: [
    "岷江分汊 · 川西平原",
    "0 0 17 19 45 49 58 60 61 100;17 19 24 58 38 100",
    128,
    46,
    95,
    134,
    141,
    201,
  ],
  江州: [
    "两江交汇 · 山城",
    "0 43 19 68 41 61 53 50 70 58 100 39;32 0 28 27 53 50",
    150,
    56,
    114,
    128,
    147,
    191,
  ],
  永安: [
    "瞿塘峡口 · 白帝城",
    "0 44 25 63 48 53 63 58 85 39 100 48",
    103,
    74,
    143,
    136,
    116,
    176,
  ],
  牂牁: [
    "黔中高原 · 峰丛洼地",
    "4 100 37 78 47 51 66 27 63 0",
    132,
    68,
    87,
    119,
    150,
    186,
  ],
  建宁: [
    "滇东高原 · 南盘江",
    "51 0 37 24 47 54 63 67 50 100",
    109,
    51,
    138,
    116,
    103,
    192,
  ],
  永昌: [
    "高黎贡山东麓 · 怒江",
    "20 0 12 22 21 37 14 64 23 100",
    133,
    70,
    94,
    148,
    147,
    211,
  ],
  西陵: [
    "西陵峡东口 · 大江",
    "0 34 31 48 46 55 62 58 84 85 100 82",
    93,
    58,
    136,
    132,
    114,
    189,
  ],
  江陵: [
    "荆江曲流 · 江汉平原",
    "0 33 24 53 50 59 70 70 59 84 79 100",
    144,
    66,
    97,
    111,
    151,
    190,
  ],
  武昌: [
    "江南低丘 · 大江",
    "0 7 24 31 46 46 58 40 69 54 100 66",
    122,
    53,
    143,
    115,
    90,
    167,
  ],
  柴桑: [
    "庐山北麓 · 彭蠡水口",
    "0 57 24 41 48 38 75 45 100 24;85 100 69 74 75 44",
    148,
    62,
    92,
    149,
    129,
    192,
  ],
  建业: [
    "钟山西麓 · 秦淮入江",
    "0 96 24 69 43 43 61 34 81 25 100 28;98 87 72 76 54 55 42 47",
    98,
    61,
    150,
    146,
    112,
    184,
  ],
  吴: [
    "太湖东岸 · 江南水网",
    "15 0 30 20 38 42 30 64 32 100;0 45 39 47 64 60 100 62",
    128,
    73,
    87,
    133,
    146,
    196,
  ],
  会稽: [
    "会稽山北麓 · 曹娥江",
    "83 100 62 74 67 51 58 26 74 0",
    139,
    57,
    103,
    118,
    149,
    181,
  ],
  长沙: [
    "湘江两岸 · 岳麓山",
    "64 100 50 76 46 51 53 38 45 13 50 0",
    115,
    73,
    146,
    145,
    90,
    197,
  ],
  武陵: [
    "沅水出山 · 洞庭西缘",
    "0 88 21 65 44 62 54 52 81 47 100 17",
    149,
    50,
    117,
    123,
    95,
    181,
  ],
  豫章: [
    "赣江下游 · 彭蠡南缘",
    "17 100 41 63 47 48 59 28 88 0;47 48 73 37 100 33",
    132,
    62,
    92,
    128,
    152,
    203,
  ],
  建安: [
    "闽北丘陵 · 建溪",
    "23 0 35 15 46 42 55 52 42 74 46 100",
    90,
    47,
    143,
    127,
    114,
    207,
  ],
  苍梧: [
    "西江与桂江汇流",
    "0 40 26 50 47 54 65 66 100 50;33 0 46 27 47 54",
    98,
    69,
    145,
    116,
    122,
    182,
  ],
  番禺: [
    "珠江三角洲 · 江汊",
    "0 13 23 34 51 54 73 61 98 83;23 34 28 69 48 100",
    131,
    48,
    99,
    120,
    147,
    169,
  ],
  交趾: [
    "红河三角洲",
    "0 11 25 28 54 51 61 73 88 100;54 51 83 39 100 42",
    102,
    72,
    146,
    142,
    114,
    200,
  ],
  九真: [
    "马江下游 · 沿海平原",
    "0 27 29 37 42 50 59 45 100 63",
    144,
    70,
    107,
    130,
    129,
    191,
  ],
  日南: [
    "长山山脉与滨海狭道",
    "3 96 36 69 49 45 64 40 83 0",
    107,
    58,
    138,
    109,
    96,
    179,
  ],
};
const N = 256;
export function elevations(name: string) {
  const raw = atob(samples[name as keyof typeof samples]);
  const height = Array.from(
    { length: 72 * 72 },
    (_, i) =>
      ((raw.charCodeAt(i * 2) + raw.charCodeAt(i * 2 + 1) * 256) << 16) >> 16,
  );
  const at = (x: number, y: number) =>
    height[Math.max(0, Math.min(71, y)) * 72 + Math.max(0, Math.min(71, x))];
  const low = height.slice().sort((a, b) => a - b)[520];
  return (x: number, y: number) => {
    const u = 35.5 + (x - 184) * 0.193,
      v = 35.5 + (y - 128) * 0.278;
    const i = Math.floor(u),
      j = Math.floor(v),
      dx = u - i,
      dy = v - j;
    return (
      ((1 - dx) * at(i, j) + dx * at(i + 1, j)) * (1 - dy) +
      ((1 - dx) * at(i, j + 1) + dx * at(i + 1, j + 1)) * dy -
      low
    );
  };
}
function smooth(points: Point[]) {
  const path = [points[0]];
  for (let j = 1; j < points.length; j++) {
    const a = points[j - 1],
      b = points[j];
    for (const t of [0.25, 0.75])
      path.push({ x: a.x * (1 - t) + b.x * t, y: a.y * (1 - t) + b.y * t });
  }
  path.push(points.at(-1)!);
  return path;
}
export function seatMap(name: string, defense: boolean): GameMap {
  const [title, rivers, x1, y1, x2, y2, x3, y3] = terrainBook[name];
  const cells: Terrain[] = [],
    elevation = elevations(name);
  const phase = name.charCodeAt(0) + name.length * x2;
  const desert = ["敦煌", "张掖", "武威"].includes(name);
  const humid =
    title.includes("江") || title.includes("水") || title.includes("河");
  // The seat lies east of the assault camp. Mirror for a west-side human defender.
  const idx = (x: number, y: number) => y * N + (defense ? 255 - x : x);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const rise = elevation(x, y);
      const slope = Math.max(
        Math.abs(elevation(x + 4, y) - elevation(x - 4, y)),
        Math.abs(elevation(x, y + 4) - elevation(x, y - 4)),
      );
      const grove =
        Math.sin(x * 0.12 + y * 0.048 + phase) +
        Math.cos(y * 0.158 - x * 0.016 + phase * 0.6) +
        Math.sin(x * 0.061 - y * 0.075);
      cells[idx(x, y)] =
        slope > 310 || rise > 920
          ? "mountain"
          : slope > 90 || rise > 230
            ? "hill"
            : !desert && (grove > 1.43 || (slope > 58 && grove > -0.48))
              ? "forest"
              : humid && rise < 5 && grove < -0.96
                ? "marsh"
                : "plain";
    }
  function dab(p: Point, r: number, kind: Terrain) {
    for (let j = -r; j <= r; j++)
      for (let i = -r; i <= r; i++) {
        const x = Math.round(p.x) + i,
          y = Math.round(p.y) + j;
        if (x < 0 || y < 0 || x >= N || y >= N || i * i + j * j > r * r)
          continue;
        const id = idx(x, y);
        cells[id] =
          kind === "road" && ["river", "bridge"].includes(cells[id])
            ? "bridge"
            : kind;
      }
  }
  function trace(points: Point[], kind: Terrain, r: number) {
    for (let j = 1; j < points.length; j++) {
      const p = points[j - 1],
        q = points[j],
        steps = Math.max(Math.abs(q.x - p.x), Math.abs(q.y - p.y)) * 2;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const bend =
          kind === "river"
            ? Math.sin(Math.PI * t) *
              Math.sin((p.x + q.y) * 0.138 + phase) *
              Math.min(4, steps / 30)
            : 0;
        dab(
          { x: p.x + (q.x - p.x) * t + bend, y: p.y + (q.y - p.y) * t - bend },
          r,
          kind,
        );
      }
    }
  }
  for (const [i, line] of rivers.split(";").entries()) {
    const nums = line.split(" ").map(Number),
      path = [];
    for (let j = 0; j < nums.length; j += 2)
      path.push({
        x: 184 + (nums[j] - 50) * 3.68,
        y: 128 + (nums[j + 1] - 50) * 2.8,
      });
    trace(smooth(path), "river", i || desert ? 2 : 3);
  }
  // Side waters and coastlines fall outside the main river centre lines.
  const waters: Record<string, number[][]> = {
    吴: [
      [114, 175, 47, 78],
      [142, 34, 23, 19],
    ],
    合肥: [[235, 215, 58, 53]],
    柴桑: [[233, 179, 33, 85]],
    豫章: [[241, 30, 48, 46]],
    建业: [[211, 99, 11, 19]],
    会稽: [[165, 3, 128, 39]],
    番禺: [[213, 255, 48, 44]],
    九真: [[278, 163, 56, 160]],
    日南: [[256, 24, 51, 124]],
    乐浪: [[0, 232, 54, 65]],
    武陵: [[265, 92, 44, 39]],
    武昌: [[145, 183, 18, 29]],
  };
  for (const [cx, cy, rx, ry] of waters[name] ?? [])
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const d =
          Math.hypot((x - cx) / rx, (y - cy) / ry) +
          0.08 * Math.sin(x * 0.174 + y * 0.11) +
          0.03 * Math.cos(0.33 * y);
        if (d < 1) cells[idx(x, y)] = "river";
        else if (d < 1.13) cells[idx(x, y)] = "marsh";
      }
  const penalty = (x: number, y: number) => {
    const t = cells[idx(x, y)];
    return t === "river"
      ? 85
      : t === "mountain"
        ? 55
        : t === "hill"
          ? 10
          : t === "forest"
            ? 5
            : t === "marsh"
              ? 9
              : 0;
  };
  const homeY = Math.round((y1 + y3) / 2);
  const stagingCost = (y: number) =>
    Math.abs(y - homeY) +
    [26, 40, 50].reduce(
      (s, x) => s + [-12, 0, 12].reduce((v, d) => v + penalty(x, y + d), 0),
      0,
    );
  const camp = {
      x: 26,
      y: Array.from({ length: 39 }, (_, i) => homeY + (i - 19) * 2).sort(
        (a, b) => stagingCost(a) - stagingCost(b),
      )[0],
    },
    city = { x: 184, y: 128 };
  const gates = [
    { x: x1, y: y1 },
    { x: x2, y: y2 },
    { x: x3, y: y3 },
  ];
  // Trace a low-cost corridor along each approach. A narrow pass may cut a
  // ridge, but long stretches of cliffs and repeated fords are expensive.
  const road = (a: Point, b: Point) => {
    const length = Math.hypot(b.x - a.x, b.y - a.y),
      count = Math.ceil(length / 6);
    let rows = [{ cost: 0, offset: 0, path: [a] }];
    for (let i = 1; i <= count; i++) {
      const t = i / count;
      const next: typeof rows = [];
      const width = i === count ? 0 : Math.min(30, 8 * Math.min(i, count - i));
      for (let offset = -width; offset <= width; offset += 2) {
        const x = Math.round(
          a.x + (b.x - a.x) * t + (offset * (b.y - a.y)) / length,
        );
        const y = Math.round(
          a.y + (b.y - a.y) * t - (offset * (b.x - a.x)) / length,
        );
        if (x < 4 || x > N - 5 || y < 4 || y > N - 5) continue;
        let best = Infinity,
          prior = rows[0];
        for (const row of rows) {
          const d = Math.abs(offset - row.offset);
          if (d > 8) continue;
          const p = row.path.at(-1)!;
          const cost =
            row.cost +
            d * d * 0.16 +
            penalty(Math.round((p.x + x) / 2), Math.round((p.y + y) / 2)) * 0.7;
          if (cost < best) {
            best = cost;
            prior = row;
          }
        }
        const meander =
          12 *
          Math.sin(phase * 0.405 + x * 0.06 + y * 0.08) *
          Math.sin(Math.PI * t);
        next.push({
          cost:
            best +
            penalty(x, y) +
            Math.max(0, elevation(x, y)) * 0.024 +
            Math.abs(offset - meander) * 0.29,
          offset,
          path: [...prior.path, { x, y }],
        });
      }
      rows = next;
    }
    return smooth(smooth(rows[0].path));
  };
  const paths = gates.flatMap((gate) => [road(camp, gate), road(gate, city)]);
  for (const path of paths) trace(path, "road", 1);
  for (const p of gates) dab(p, 4, "road");
  for (const p of [camp, city]) {
    dab(p, 6, "plain");
    for (let i = 0; i < 6; i++) {
      const slot = {
        x: p.x + (p === camp ? 1 : -1) * (14 + 10 * (i % 2)),
        y: p.y + (Math.floor(i / 2) - 1) * 12,
      };
      trace([p, slot], "road", 1);
      dab(slot, 3, "plain");
    }
  }
  const site = (position: Point) => ({
    x: (defense ? 255 - position.x : position.x) + 0.5,
    y: position.y + 0.5,
  });
  const owner = defense ? "sheng" : "shuo";
  return {
    id: "linchuan",
    seat: name,
    size: N,
    cells,
    facilities: [
      {
        id: "west",
        type: defense ? "city" : "camp",
        position: site(defense ? city : camp),
        name: defense ? name : "行营",
        owner: "sheng",
        food: 60000,
        capture: 0,
      },
      {
        id: "city",
        type: defense ? "camp" : "city",
        position: site(defense ? camp : city),
        name: defense ? "敌营" : name,
        owner: "shuo",
        food: 60000,
        capture: 0,
      },
      ...gates.map((p, i) => ({
        id: ["north", "pass", "south"][i],
        type: "pass" as const,
        position: site(p),
        name: name + ["北关", "前关", "南关"][i],
        owner: owner as "sheng" | "shuo",
        food: 0,
        capture: 0,
      })),
    ],
  };
}
export function stationForces(w: World) {
  for (const side of ["sheng", "shuo"] as const) {
    const base = w.map.facilities.find(
      (f) => f.id === (side === "sheng" ? "west" : "city"),
    )!;
    w.armies
      .filter((a) => a.factionId === side)
      .forEach((a, i) => {
        a.position = {
          x:
            base.position.x + (side === "sheng" ? 1 : -1) * (14 + 10 * (i % 2)),
          y: base.position.y + (Math.floor(i / 2) - 1) * 12,
        };
      });
  }
}
