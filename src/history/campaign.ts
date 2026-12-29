import {
  buildHistoricalMap,
  deployHistoricalFriends,
  historicalReady,
} from "./cartography";
import { historicalBattlefields } from "./battlefields";
import { deployMarchEnemies } from "./enemyDeployment";
import { updateIntelligence } from "../systems/intelligence";
import {
  canAwaitFood,
  initEconomy,
  recoverableReturnees,
  updateFoodStatus,
} from "../systems/economy";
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
  return buildHistoricalMap(s.id);
}

export function prepareMarch(w: World, days: number) {
  if (
    !w.longMarch ||
    !w.map.battlefield ||
    w.tick ||
    w.result ||
    w.longMarch.completed.length
  )
    throw new Error("只能在长征新开局时设置时限");
  if (!Number.isInteger(days) || days < 1 || days > 365)
    throw new Error("每章时限须为1至365整日");
  w.longMarch.limit = days * 1440;
  w.phase = "deployment";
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
export function roster(s: MarchStage): (typeof definitions)[number][] {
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
    delete a.supplyPaused;
    delete a.marchUntil;
    delete a.skill;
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
  const foes = historicalBattlefields[s.id].enemySites.map((site, i) =>
    build(
      `enemy${i}`,
      s.id === "snow"
        ? `松潘封锁支队${i + 1}`
        : s.id === "wuqi"
          ? `尾追骑兵${i + 1}`
          : `${enemyPrefix[i % 3]}${i >= 3 ? "支队" : ""}`,
      index === 1 ? 2400 : s.id === "ruijin" ? 700 : 1800,
      i,
      true,
    ),
  );
  if (s.id === "wuqi")
    for (const a of foes)
      for (const c of a.cohorts) c.troopType = "mountedRifles";
  w.scenarioId = marchScenarioId(s);
  w.map = marchMap(s);
  w.armies = [...friends, ...foes];
  deployHistoricalFriends(w);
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
  deployMarchEnemies(w, historicalBattlefields[s.id].enemySites);
  updateIntelligence(w);
  return w;
}
export function marchProgress(w: World) {
  const s = marchStage(w.scenarioId)!;
  const own = w.armies.filter((a) => a.factionId === "sheng");
  const viable = own.filter((a) => strength(a) > 0 && a.status !== "routed");
  const across = (a: Army) =>
    w.map.battlefield
      ? historicalReady(w, a)
      : s.westward
        ? a.position.x < 150
        : a.position.x > 234;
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
      s.goal === "defend" && w.map.battlefield
        ? `吴起守备 ${Math.floor((w.longMarch?.holdTicks ?? 0) / 10)}/60秒（1×）`
        : s.goal === "assault"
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
  const northbound = (a: Army) =>
    a.cohorts.some(
      (c) =>
        c.count > 0 &&
        ["red1", "red3", "column1", "column2"].includes(c.origin ?? ""),
    );
  const noCore =
    s.id === "snow" && !own.some((a) => a.status !== "routed" && northbound(a));
  if (
    noCore &&
    !own.some((a) => northbound(a) && canAwaitFood(w, "sheng", a)) &&
    !recoverableReturnees(w, "sheng", ["red1", "red3", "column1", "column2"])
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
        ) && !recoverableReturnees(w, "sheng", [origin]),
    );
  const belowMinimum = remaining < p.baseline * 0.4;
  const recoverable = belowMinimum
    ? own
        .filter((a) => canAwaitFood(w, "sheng", a))
        .reduce((n, a) => n + strength(a), 0) + recoverableReturnees(w, "sheng")
    : 0;
  if (lostColumn || remaining + recoverable < p.baseline * 0.4)
    return {
      winner: "shuo",
      reason: lostColumn
        ? "关键纵队覆灭，护送失败。"
        : "主力损失过重，无法继续战略转移。",
    };
  const checkpointsDone =
    !w.map.battlefield ||
    w.map.battlefield.checkpoints.every((z) =>
      w.longMarch?.reachedObjectives?.includes(z.id),
    );
  const success =
    !noCore &&
    !belowMinimum &&
    checkpointsDone &&
    (s.goal === "defend" && w.map.battlefield
      ? (w.longMarch?.holdTicks ?? 0) >= 600
      : s.goal === "assault"
        ? p.target.owner === "sheng"
        : s.goal === "escort"
          ? p.ratio >= 0.6 && p.columnsSafe
          : p.ratio >= 0.7);
  if (success)
    return {
      winner: "sheng",
      reason:
        s.id === "wuqi"
          ? "抵达吴起镇：中央红军长征结束（1935年）。本局保存的骨干将留在战史中。"
          : `${s.name}任务完成。${p.text}；请确认后继续下一阶段。`,
    };
  if (w.tick >= (w.longMarch?.limit ?? 43200))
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
    delete a.supplyPaused;
    delete a.marchUntil;
    delete a.skill;
    delete a.charge;
    delete a.ambush;
    delete a.combat;
    delete a.ai;
    a.food = Math.max(0, a.food - (w.economy?.rations.capacity ?? 100) * 0.08);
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
  if (w.economy) {
    initEconomy(
      next,
      w.economy.accounts,
      w.economy.rations,
      w.economy.recruitment,
    );
    for (const a of own) updateFoodStatus(next, a);
  }
  next.armies = [...own, ...next.armies.filter((a) => a.factionId === "shuo")];
  next.longMarch = {
    limit: w.longMarch!.limit,
    opening: structuredClone(w.longMarch!.opening),
    stage: stage + 1,
    completed: [...new Set([...w.longMarch!.completed, w.scenarioId])],
    initialStrength: own.reduce((n, a) => n + strength(a), 0),
    detachedStrength: detached,
  };
  next.nextOrder = w.nextOrder;
  next.difficulty = w.difficulty;
  next.resources.sheng = { ...w.resources.sheng, recruits: 0 };
  if (next.map.battlefield) {
    deployHistoricalFriends(next);
    deployMarchEnemies(next, historicalBattlefields[nextStage.id].enemySites);
    updateIntelligence(next);
  }
  if (next.longMarch.limit !== undefined) next.phase = "deployment";

  next.events.push({
    tick: 0,
    text: `连续行军：保存实际伤亡/经验；转场扣除携粮上限的8%、体力-6。转入其他路线的存活兵员累计${detached}，不计战亡。`,
  });
  return next;
}
