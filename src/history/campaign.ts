import { compactHistoricalGroups } from "./reorganization";
import type { Army, GameMap, World, Terrain } from "../core/types";
import { createWorld, strength } from "../core/world";
import {
  longMarchStages,
  marchStage,
  marchScenarioId,
  type MarchStage,
} from "./catalog";

export function marchMap(s: MarchStage): GameMap {
  const size = 384,
    cells: Terrain[] = new Array(size * size).fill("plain");
  const stage = longMarchStages.indexOf(s),
    isSnow = s.goal === "endure";
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const wave = Math.sin(x * 0.09 + stage) * Math.cos(y * 0.08 - stage);
      let t: Terrain = wave > 0.58 ? "forest" : wave < -0.55 ? "hill" : "plain";
      if (isSnow) t = wave > 0.3 ? "marsh" : wave < -0.48 ? "mountain" : "hill";
      // Valleys provide north, central and south approaches. Ridges are impassable.
      if (x > 95 && x < 285 && Math.abs(Math.sin(y * 0.035 + stage)) > 0.96)
        t = "mountain";
      if ([96, 192, 288].some((c) => Math.abs(y - c) < 7)) t = "road";
      const rx = 192 + Math.sin(y * 0.022 + stage) * 6;
      if (!isSnow && Math.abs(x - rx) < 4) t = "river";
      if ((x >= 55 && x <= 90) || (x >= 300 && x <= 325)) t = "plain";
      if (x < 12 || y < 8 || x > 372 || y > 375) t = "mountain";
      cells[y * size + x] = t;
    }
  const crossings = [96, 192, 288].map((y) => ({
    x: 192 + Math.sin(y * 0.022 + stage) * 6,
    y,
  }));
  crossings.forEach((p, i) => {
    // Dadu and Luding have only one crossing; the other routes remain on shore.
    if (["dadu", "luding"].includes(s.id) && i !== 0) return;
    for (let y = Math.floor(p.y) - 3; y <= p.y + 3; y++)
      for (let x = Math.floor(p.x) - 12; x <= p.x + 12; x++)
        cells[y * size + x] = "bridge";
  });
  const homeX = s.westward ? 310 : 70,
    goalX = s.westward ? 74 : 310;
  const facilities: GameMap["facilities"] = [
    {
      id: "west",
      name: "行军集结地",
      type: "camp",
      position: { x: homeX, y: 192 },
      owner: "sheng",
      food: isSnow ? 800 : 7000,
      capture: 0,
    },
    {
      id: "north",
      name: s.crossings[0],
      type: "bridge",
      position: crossings[0],
      owner: null,
      food: 0,
      capture: 0,
    },
    {
      id: "south",
      name: s.crossings[1],
      type: ["dadu", "luding"].includes(s.id) ? "pass" : "bridge",
      position: ["dadu", "luding"].includes(s.id)
        ? { x: homeX, y: 240 }
        : crossings[1],
      owner: null,
      food: 0,
      capture: 0,
    },
    {
      id: "city",
      name:
        s.goal === "assault"
          ? s.id === "luding"
            ? "泸定桥东岸"
            : s.id === "dadu"
              ? "安顺场桥头"
              : s.name
          : "主力接应区",
      type: "pass",
      position: { x: goalX, y: 96 },
      owner: "shuo",
      food: 1500,
      capture: 0,
    },
    {
      id: "pass",
      name: s.crossings[2],
      type: "pass",
      position: { x: goalX, y: 288 },
      owner: null,
      food: isSnow ? 500 : 1200,
      capture: 0,
    },
  ];
  // Ensure all deployment/reception cells and their short approach are legal.
  for (const f of facilities.filter((f) => f.type !== "bridge"))
    for (let y = Math.floor(f.position.y) - 8; y <= f.position.y + 8; y++)
      for (let x = Math.floor(f.position.x) - 8; x <= f.position.x + 8; x++)
        cells[y * size + x] = "plain";
  return { id: marchScenarioId(s), size, cells, facilities };
}
const definitions = [
  ["red1", "红一军团", 2200],
  ["red3", "红三军团", 2000],
  ["red5", "红五军团", 1600],
  ["red8", "红八军团", 1200],
  ["red9", "红九军团", 1400],
  ["column1", "军委第一野战纵队", 800],
  ["column2", "军委第二野战纵队", 800],
] as const;
function roster(s: MarchStage): (typeof definitions)[number][] {
  const i = longMarchStages.indexOf(s);
  return definitions.filter(
    (d) =>
      (i < 2 || d[0] !== "red8") &&
      (i < 11 || !["red5", "red9", "column2"].includes(d[0])),
  );
}
export function configureLongMarch(w: World, s: MarchStage): World {
  const index = longMarchStages.indexOf(s);
  const base = structuredClone(w.armies[0]);
  const build = (
    key: string,
    name: string,
    n: number,
    i: number,
    enemy = false,
  ): Army => {
    const a: Army = {
      ...structuredClone(base),
      id: `lm-${key}`,
      name,
      factionId: enemy ? "shuo" : "sheng",
      position: {
        x: enemy ? (s.westward ? 100 : 284) : s.westward ? 310 : 70,
        y: 152 + i * 13,
      },
      cohorts: [
        {
          id: `lm-${key}-cohort`,
          origin: enemy ? undefined : key,
          troopType: key.startsWith("column")
            ? "engineers"
            : enemy && i % 3 === 1
              ? "machineGunners"
              : "rifleInfantry",
          count: n,
          training: enemy ? 58 : 72,
          experience: enemy ? 35 : 60,
          equipment: enemy ? 78 : 62,
          engagement: 0,
          battleStartCount: n,
          battleStartExperience: enemy ? 35 : 60,
        },
      ],
      orders: [],
      history: [],
      honors: [],
      initialStrength: n,
      formationStrength: n,
      status: "idle",
      morale: enemy ? 76 : 90,
      organization: 85,
      stamina: 90,
      food: index === 10 ? 55 : 75,
      supplied: false,
      founded: "1934年 · 战术代表",
    };
    delete a.charge;
    delete a.ambush;
    delete a.combat;
    delete a.ai;
    return a;
  };
  const friends = roster(s).map((d, i) => build(d[0], d[1], d[2], i));
  if (index === 10)
    for (const a of friends) {
      a.name = a.id === "lm-red9" ? "红三十二军" : a.name.replace("军团", "军");
    }
  if (index >= 11) {
    friends[0].name = "陕甘支队第一纵队";
    friends[1].name = "陕甘支队第二纵队";
    friends[2].name = "陕甘支队第三纵队";
  }
  if (s.id === "dadu") friends[0].name = "红一师一团（先遣代表）";
  if (s.id === "luding" || s.id === "lazikou")
    friends[0].name = "红二师四团（先遣代表）";
  if (s.id === "jinsha") {
    const nine = friends.find((a) => a.id === "lm-red9")!;
    nine.position.y = 288;
    nine.position.x = s.westward ? 310 : 70;
    nine.name = "红九军团（独立牵制）";
  }
  const enemyPrefix =
    s.id === "xiangjiang"
      ? ["湘军阻击部队", "桂军阻击部队", "中央军追击部队"]
      : ["dadu", "luding"].includes(s.id)
        ? ["川军守备部队", "川军增援部队", "追击部队"]
        : ["堵截部队", "追击部队", "侧翼警戒部队"];
  const foes =
    s.goal === "endure"
      ? []
      : Array.from({ length: index === 1 ? 6 : 4 }, (_, i) =>
          build(
            `enemy${i}`,
            `${enemyPrefix[i % 3]}${i >= 3 ? "支队" : ""}`,
            index === 1 ? 2400 : 1800,
            i,
            true,
          ),
        );
  w.scenarioId = marchScenarioId(s);
  w.map = marchMap(s);
  w.armies = [...friends, ...foes];
  for (const a of w.armies)
    for (let y = Math.floor(a.position.y) - 2; y <= a.position.y + 2; y++)
      for (let x = Math.floor(a.position.x) - 2; x <= a.position.x + 2; x++)
        w.map.cells[y * 384 + x] = "plain";
  w.longMarch = {
    stage: index,
    completed: [],
    initialStrength: friends.reduce((n, a) => n + strength(a), 0),
    detachedStrength: 0,
  };
  w.resources = {
    sheng: { food: 10000, equipment: 1000, recruits: 0 },
    shuo: { food: 30000, equipment: 4000, recruits: 0 },
  };
  w.events = [
    {
      tick: 0,
      text: `${s.date} · ${s.name}。${s.lesson} 人数及地形距离为战术模拟，不等于史料实数。`,
    },
  ];
  w.phase = "battle";
  return w;
}
export function marchProgress(w: World) {
  const s = marchStage(w.scenarioId)!;
  const own = w.armies.filter((a) => a.factionId === "sheng");
  const viable = own.filter((a) => strength(a) > 0 && a.status !== "routed");
  const across = (a: Army) =>
    s.westward ? a.position.x < 150 : a.position.x > 234;
  const ready = viable.filter(across).reduce((n, a) => n + strength(a), 0);
  const baseline =
    w.longMarch?.initialStrength ??
    own.reduce((n, a) => n + a.initialStrength, 0);
  const columnsSafe = ["column1", "column2"].every((origin) =>
    own.some(
      (a) =>
        across(a) &&
        a.status !== "routed" &&
        a.cohorts.some((c) => c.origin === origin && c.count > 0),
    ),
  );
  const target = w.map.facilities.find((f) => f.id === "city")!;
  return {
    ready,
    baseline,
    ratio: ready / Math.max(1, baseline),
    columnsSafe,
    target,
    text:
      s.goal === "assault"
        ? `目标控制：${target.owner === "sheng" ? "已夺取" : "未夺取"} · 保存主力至少40%`
        : s.goal === "escort"
          ? `过河主力 ${ready}/${Math.ceil(baseline * 0.6)} · 纵队${columnsSafe ? "已安全过河" : "尚需掩护"}`
          : `通过险境 ${ready}/${Math.ceil(baseline * 0.7)}`,
  };
}
export function marchOutcome(
  w: World,
): { winner: "sheng" | "shuo"; reason: string } | null {
  const s = marchStage(w.scenarioId)!;
  const p = marchProgress(w);
  const own = w.armies.filter((a) => a.factionId === "sheng");
  if (
    s.id === "snow" &&
    !own.some(
      (a) =>
        a.status !== "routed" &&
        a.cohorts.some(
          (c) =>
            c.count > 0 &&
            ["red1", "red3", "column1", "column2"].includes(c.origin ?? ""),
        ),
    )
  )
    return {
      winner: "shuo",
      reason:
        "北上主线已无存活作战骨干，不能在其他部队分路后继续；本局长征推演结束。",
    };
  const remaining = own
    .filter((a) => a.status !== "routed")
    .reduce((n, a) => n + strength(a), 0);
  const lostColumn =
    s.goal === "escort" &&
    ["column1", "column2"].some(
      (origin) =>
        !own.some((a) =>
          a.cohorts.some((c) => c.origin === origin && c.count > 0),
        ),
    );
  if (lostColumn || remaining < p.baseline * 0.4)
    return {
      winner: "shuo",
      reason: lostColumn
        ? "关键纵队覆灭，护送失败。"
        : "主力损失过重，无法继续战略转移。",
    };
  const success =
    s.goal === "assault"
      ? p.target.owner === "sheng"
      : s.goal === "escort"
        ? p.ratio >= 0.6 && p.columnsSafe
        : p.ratio >= 0.7;
  if (success)
    return {
      winner: "sheng",
      reason:
        s.id === "wuqi"
          ? "抵达吴起镇：中央红军长征结束（1935年）。本局保存的骨干将留在战史中。"
          : `${s.name}任务完成。${p.text}；请确认后继续下一阶段。`,
    };
  if (w.tick >= 43200)
    return {
      winner: "shuo",
      reason: "未能在本章战术时限内打开前路。历史日期不随本局模拟时钟改变。",
    };
  return null;
}
export function nextLongMarch(w: World): World {
  const stage = w.longMarch!.stage,
    nextStage = longMarchStages[stage + 1];
  if (!nextStage) throw new Error("中央红军长征主线已完成");
  if (
    stage === 10 &&
    !w.armies.some(
      (a) =>
        a.factionId === "sheng" &&
        a.status !== "routed" &&
        a.cohorts.some(
          (c) =>
            c.count > 0 &&
            ["red1", "red3", "column1", "column2"].includes(c.origin ?? ""),
        ),
    )
  )
    throw new Error("北上主线无存活骨干，无法继续；请读取之前的卷宗");
  const next = createWorld(marchScenarioId(nextStage), w.rng);
  let own = w.armies
    .filter((a) => a.factionId === "sheng" && strength(a) > 0)
    .map((a) => structuredClone(a));
  let detached = w.longMarch!.detachedStrength;
  if (stage === 1) {
    const red8: typeof own = [];
    // Cohort origins survive player renaming, splitting and merging.
    for (const a of own) {
      const moving = a.cohorts.filter((c) => c.origin === "red8");
      if (moving.length) {
        const fraction =
          moving.reduce((n, c) => n + c.count, 0) / Math.max(1, strength(a));
        const initial = Math.round(
          (a.formationStrength ?? a.initialStrength) * fraction,
        );
        red8.push({
          ...a,
          cohorts: moving,
          formationStrength: initial,
          lossCarry: a.lossCarry * fraction,
        });
        a.formationStrength =
          (a.formationStrength ?? a.initialStrength) - initial;
        a.lossCarry *= 1 - fraction;
        a.cohorts = a.cohorts.filter((c) => c.origin !== "red8");
      }
    }
    let five = own.find((a) => a.cohorts.some((c) => c.origin === "red5"));
    if (!five && red8.length) {
      five = {
        ...red8[0],
        id: "lm-red5",
        name: "红五军团",
        cohorts: [],
        formationStrength: 0,
        lossCarry: 0,
      };
      own.push(five);
    }
    if (five) {
      const before = strength(five),
        incoming = red8.reduce((n, a) => n + strength(a), 0),
        total = before + incoming;
      for (const key of [
        "morale",
        "organization",
        "stamina",
        "food",
        "equipmentReserve",
      ] as const)
        five[key] =
          (five[key] * before +
            red8.reduce((n, a) => n + a[key] * strength(a), 0)) /
          Math.max(1, total);
      five.formationStrength =
        (five.formationStrength ?? five.initialStrength) +
        red8.reduce(
          (n, a) => n + (a.formationStrength ?? a.initialStrength),
          0,
        );
      five.lossCarry += red8.reduce((n, a) => n + a.lossCarry, 0);
      for (const a of red8)
        for (const c of a.cohorts) five.cohorts.push({ ...c, origin: "red5" });
      five.history = [
        ...new Map(
          [...five.history, ...red8.flatMap((a) => a.history)].map((h) => [
            JSON.stringify(h),
            h,
          ]),
        ).values(),
      ];
      five.honors = [
        ...new Set([...five.honors, ...red8.flatMap((a) => a.honors)]),
      ];
    }
    own = own.filter((a) => strength(a) > 0);
  }
  if (stage === 10) {
    for (const a of own) {
      detached += a.cohorts
        .filter((c) => ["red5", "red9"].includes(c.origin ?? ""))
        .reduce((n, c) => n + c.count, 0);
      a.cohorts = a.cohorts.filter(
        (c) => !["red5", "red9"].includes(c.origin ?? ""),
      );
    }
    own = own.filter((a) => strength(a) > 0);
    const groups = [
      { key: "red1", name: "陕甘支队第一纵队", origins: ["red1"] },
      { key: "red3", name: "陕甘支队第二纵队", origins: ["red3"] },
      {
        key: "column1",
        name: "陕甘支队第三纵队",
        origins: ["column1", "column2"],
      },
    ];
    const remaining = own;
    own = groups.flatMap((group) => {
      const members = remaining
        .map((a) => ({
          army: a,
          cohorts: a.cohorts.filter((c) =>
            group.origins.includes(c.origin ?? ""),
          ),
        }))
        .filter((m) => m.cohorts.some((c) => c.count > 0));
      if (!members.length) return [];
      const cohorts = members.flatMap((m) => m.cohorts),
        count = cohorts.reduce((n, c) => n + c.count, 0);
      const army: Army = {
        ...structuredClone(members[0].army),
        id: `lm-${group.key}`,
        name: group.name,
        cohorts,
        formationStrength: members.reduce(
          (n, m) =>
            n +
            Math.round(
              ((m.army.formationStrength ?? m.army.initialStrength) *
                m.cohorts.reduce((n, c) => n + c.count, 0)) /
                Math.max(1, strength(m.army)),
            ),
          0,
        ),
      };
      for (const key of [
        "morale",
        "organization",
        "stamina",
        "food",
        "equipmentReserve",
      ] as const)
        army[key] =
          members.reduce(
            (n, m) =>
              n + m.army[key] * m.cohorts.reduce((n, c) => n + c.count, 0),
            0,
          ) / count;
      army.history = members.flatMap((m) => m.army.history);
      return [army];
    });
  }
  if (["dadu", "luding"].includes(nextStage.id)) {
    const point = own.find((a) =>
      a.cohorts.some((c) => c.origin === "red1" && c.count > 0),
    );
    if (point)
      point.name =
        nextStage.id === "dadu"
          ? "红一师一团（先遣代表）"
          : "红二师四团（先遣代表）";
  }
  if (stage + 1 === 10)
    for (const a of own) {
      if (a.id === "lm-red9") a.name = "红三十二军";
      else if (["lm-red1", "lm-red3", "lm-red5"].includes(a.id))
        a.name = a.name.replace("军团", "军");
    }
  own.forEach((a, i) => {
    a.cohorts = compactHistoricalGroups(a.cohorts);
    a.position = { x: nextStage.westward ? 310 : 70, y: 32 + (i % 24) * 13 };
    // >24 player detachments fan out onto parallel columns.
    a.position.x += (nextStage.westward ? -1 : 1) * Math.floor(i / 24) * 5;
    a.orders = [];
    a.status = "idle";
    delete a.charge;
    delete a.ambush;
    delete a.combat;
    delete a.ai;
    a.food = Math.max(0, a.food - 8);
    a.stamina = Math.max(0, a.stamina - 6);
    a.initialStrength = strength(a);
    a.formationStrength ??= a.initialStrength;
    delete a.strengthRoutTriggered;
    delete a.rallyBlockedSupportIds;
    a.cohorts.forEach((c) => {
      c.engagement = 0;
      c.battleStartCount = c.count;
      c.battleStartExperience = c.experience;
    });
  });
  if (nextStage.id === "jinsha") {
    let n = 0;
    for (const a of own.filter((a) =>
      a.cohorts.some((c) => c.origin === "red9" && c.count > 0),
    )) {
      a.name = "红九军团（独立牵制）";
      a.position = { x: 70 + Math.floor(n / 6) * 5, y: 280 + (n % 6) * 5 };
      n++;
    }
  }
  next.armies = [...own, ...next.armies.filter((a) => a.factionId === "shuo")];
  next.longMarch = {
    stage: stage + 1,
    completed: [...new Set([...w.longMarch!.completed, w.scenarioId])],
    initialStrength: own.reduce((n, a) => n + strength(a), 0),
    detachedStrength: detached,
  };
  next.nextOrder = w.nextOrder;
  next.difficulty = w.difficulty;
  next.resources.sheng = { ...w.resources.sheng, recruits: 0 };
  next.events.push({
    tick: 0,
    text: `连续行军：保存实际伤亡/经验；转场携粮-8、体力-6。转入其他路线的存活兵员累计${detached}，不计战亡。`,
  });
  return next;
}
