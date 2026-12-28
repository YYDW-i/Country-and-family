import { enlist, unit, type CampLife } from "./campLife";
import { z } from "zod";
import {
  missions,
  rankOf,
  terrain,
  HEIGHT,
  WIDTH,
  traceAt,
  type Point,
} from "./frontier";

const ticks = z.int().nonnegative(),
  xy = { x: z.number().min(0).max(WIDTH), y: z.number().min(0).max(HEIGHT) },
  pt = z.strictObject(xy);
const stride = { walk: ticks.optional(), facing: z.number().optional() };
const enemy = z.strictObject({
  ...stride,
  ...xy,
  kind: z.enum(["刀", "枪", "弓", "卫", "将"]),
  hp: ticks,
  max: ticks,
  wind: ticks,
  cool: ticks,
  hurt: ticks,
  aim: pt,
  combo: z.boolean(),
  protectTarget: z.boolean(),
});
export const skills = z.tuple([
  ticks.max(3),
  ticks.max(3),
  ticks.max(3),
  ticks.max(3),
]);
export const decisions = z.array(z.union([z.literal(0), z.literal(1)])).max(4);
const companion = z.strictObject({
  ...xy,
  ...stride,
  max: ticks,
  hp: ticks,
  cool: ticks,
  hurt: ticks,
});
export const skirmishSchema = z.strictObject({
  ...stride,
  party: z.array(companion).min(1).max(4),
  order: z.enum(["随行", "突击", "护卫"]),
  assists: ticks,
  speed: z.number(),
  ...xy,
  stage: ticks.max(missions.length - 1),
  drills: skills,
  choices: decisions,
  hard: z.boolean(),
  point: ticks.max(3),
  enemies: z.array(enemy).max(6),
  shots: z
    .array(
      z.strictObject({
        ...xy,
        vx: z.number(),
        vy: z.number(),
        friendly: z.boolean(),
        ally: z.boolean().optional(),
        life: ticks,
      }),
    )
    .max(64),
  hp: ticks,
  maxHp: ticks,
  arrows: ticks,
  slash: ticks,
  guard: ticks,
  shield: ticks,
  evade: ticks,
  dodge: ticks,
  bow: ticks,
  hurt: ticks,
  angle: z.number(),
  kills: ticks,
  ward: pt,
  durability: ticks,
  capacity: ticks,
  won: z.boolean(),
  notice: z.string().max(60),
  noticeTime: ticks,
  clock: ticks,
  found: z.boolean(),
  volley: z.strictObject({ ...xy, time: ticks.max(45) }).nullable(),
});
export type Skirmish = z.infer<typeof skirmishSchema>;
type Foe = Skirmish["enemies"][number];
type Input = {
  dx: number;
  dy: number;
  strike: boolean;
  guard: boolean;
  dash: boolean;
  shoot?: boolean;
  switchOrder?: boolean;
  target?: Point;
};
export const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const location = (a: Point) => ({ x: a.x, y: a.y });
export function objective(b: Skirmish) {
  const [x, y] = missions[b.stage].points[b.point];
  return { x, y };
}
export function protectedGoal(stage: number) {
  return ["escort", "defend", "rescue"].includes(missions[stage].goal);
}
export function blocked(stage: number, x: number, y: number, r = 15) {
  return (
    x < r ||
    y < r ||
    x > WIDTH - r ||
    y > HEIGHT - r ||
    terrain[missions[stage].ground].some(
      (a) =>
        x > a.x - r && y > a.y - r && x < a.x + a.w + r && y < a.y + a.h + r,
    )
  );
}
// Segment/rectangle clipping. Streams block movement but can be shot across.
function clear(stage: number, a: Point, b: Point, r = 15) {
  for (const box of terrain[missions[stage].ground]) {
    if (!r && box.kind === "water") continue;
    let low = 0,
      high = 1;
    for (const key of ["x", "y"] as const) {
      const l = box[key] - r,
        h = box[key] + (key === "x" ? box.w : box.h) + r,
        d = b[key] - a[key];
      if (!d) {
        if (a[key] <= l || a[key] >= h) {
          high = -1;
          break;
        }
        continue;
      }
      const near = (l - a[key]) / d,
        far = (h - a[key]) / d;
      low = Math.max(low, Math.min(near, far));
      high = Math.min(high, Math.max(near, far));
      if (low >= high) break;
    }
    if (low < high) return false;
  }
  return true;
}
function buildRoutes(stage: number) {
  const nodes = terrain[missions[stage].ground]
    .flatMap((a) =>
      [a.x - 20, a.x + a.w + 20].flatMap((x) =>
        [a.y - 20, a.y + a.h + 20].map((y) => ({ x, y })),
      ),
    )
    .filter((p) => !blocked(stage, p.x, p.y));
  const costs = nodes.map((u) =>
    nodes.map((v) => (clear(stage, u, v) ? dist(u, v) : Infinity)),
  );
  for (const [k] of nodes.entries())
    for (const row of costs)
      for (const [j] of nodes.entries())
        row[j] = Math.min(row[j], row[k] + costs[k][j]);
  return { nodes, costs };
}
const routes = new Map<string, ReturnType<typeof buildRoutes>>();
export function waypoint(stage: number, a: Point, goal: Point) {
  if (clear(stage, a, goal)) return goal;
  const key = missions[stage].ground;
  if (!routes.has(key)) routes.set(key, buildRoutes(stage));
  const { nodes, costs } = routes.get(key)!;
  const ends = nodes.map((n) =>
    clear(stage, n, goal) ? dist(n, goal) : Infinity,
  );
  let best = Infinity,
    via = goal;
  nodes.forEach((n, i) => {
    const first = dist(a, n);
    if (first < 1 || !clear(stage, a, n)) return;
    ends.forEach((cost, j) => {
      const total = first + costs[i][j] + cost;
      if (total < best) {
        best = total;
        via = n;
      }
    });
  });
  return via;
}
function move(
  b: Skirmish,
  a: Point & { walk?: number; facing?: number },
  dx: number,
  dy: number,
  speed: number,
) {
  const m = Math.hypot(dx, dy);
  if (!m) return;
  if (a !== b.ward) {
    a.walk = b.clock;
    if (Math.abs(dx) > 0.01) a.facing = Math.sign(dx);
  }
  const n = Math.ceil(speed / 6),
    step = speed / m / n;
  for (let i = 0; i < n; i++) {
    if (!blocked(b.stage, a.x + dx * step, a.y)) a.x += dx * step;
    if (!blocked(b.stage, a.x, a.y + dy * step)) a.y += dy * step;
  }
}
function approach(b: Skirmish, a: Point, dest: Point, speed: number) {
  const v = waypoint(b.stage, a, dest);
  move(b, a, v.x - a.x, v.y - a.y, Math.min(speed, dist(a, v)));
}
export const maximum = (kind: string, stage: number, hard: boolean) =>
  ({ 刀: 3, 枪: 4, 弓: 3, 卫: 7, 将: 19 })[kind]! +
  (stage >= 6 ? 1 : 0) +
  (hard ? 2 : 0);
function spawn(b: Skirmish) {
  const m = missions[b.stage],
    goal = objective(b);
  b.enemies = Array.from(m.points[b.point][2], (letter, i) => {
    const kind = letter as Foe["kind"],
      hp = maximum(kind, b.stage, b.hard);
    let x = goal.x,
      y = goal.y;
    const radius = m.goal === "defend" ? 275 : kind === "弓" ? 166 : 98;
    for (let j = 0; j < 24; j++) {
      const angle = i * 2.4 + b.point * 1.3 + j * 0.4;
      x = goal.x + Math.cos(angle) * radius;
      y = goal.y + Math.sin(angle) * radius;
      if (!blocked(b.stage, x, y) && dist(b, { x, y }) > 85) break;
      x = goal.x;
      y = goal.y;
    }
    return {
      kind,
      x,
      y,
      hp,
      max: hp,
      cool: i * 6 + 8,
      wind: 0,
      hurt: 0,
      aim: { x, y },
      combo: false,
      protectTarget: protectedGoal(b.stage) && i % 2 === 0,
    };
  });
}
export function patrol(
  stage: number,
  attempts: number,
  drills: Skirmish["drills"] = [0, 0, 0, 0],
  choices: Skirmish["choices"] = [],
  hard = false,
  camp: CampLife = enlist(),
): Skirmish {
  const m = missions[stage],
    maxHp =
      100 +
      (camp.kit[1] ? 18 : 0) +
      (unit(camp.post) === 0 ? 12 : 0) +
      18 * drills[1] +
      (choices[0] === 0 ? 20 : 0) +
      Math.min(attempts, 3) * 10;
  const capacity = protectedGoal(stage)
    ? (m.goal === "rescue" ? 90 : 120) + (choices[1] === 0 ? 70 : 0)
    : 0;
  const [x, y] = m.points[0];
  const max = 46 + 4 * camp.bond + (camp.kit[2] ? 16 : 0);
  const b: Skirmish = {
    party: Array.from({ length: 1 + rankOf(stage) }, (_, i) => ({
      x: 90 - (i % 2) * 42,
      y: 525 + Math.floor(i / 2) * 94 + (i % 2) * 22,
      hp: max,
      max,
      cool: 14 + i * 4,
      hurt: 0,
    })),
    order: "随行",
    assists: 0,
    speed: unit(camp.post) === 2 ? 1.08 : 1,
    stage,
    choices: [...choices],
    drills: [...drills],
    hard,
    x: 150,
    y: 575,
    hp: maxHp,
    maxHp,
    arrows:
      6 +
      (camp.kit[0] ? 4 : 0) +
      (unit(camp.post) === 1 ? 3 : 0) +
      2 * drills[2] +
      (choices[0] === 1 ? 4 : 0),
    point: 0,
    kills: 0,
    enemies: [],
    shots: [],
    ward:
      m.goal === "defend" || m.goal === "rescue"
        ? { x, y }
        : { x: 164, y: 575 },
    capacity,
    durability: capacity,
    angle: 0,
    slash: 0,
    guard: 0,
    shield: 0,
    evade: 0,
    dodge: 0,
    bow: 0,
    hurt: 0,
    clock: 0,
    found: false,
    volley: null,
    won: false,
    notice: "",
    noticeTime: 0,
  };
  spawn(b);
  return b;
}
export function ended(b: Skirmish) {
  return b.won || !b.hp || (!!b.capacity && !b.durability);
}
function say(b: Skirmish, n: string) {
  b.notice = n;
  b.noticeTime = 39;
}
export const reach = (b: Skirmish) => 91 + 7 * b.drills[0];
function damage(b: Skirmish, e: Foe, n: number, ally = false) {
  if (!e.hp) return;
  e.hp = Math.max(0, e.hp - n);
  e.hurt = 5;
  if (!e.hp) {
    b.kills++;
    if (ally) b.assists++;
    e.wind = 0;
  }
}
function hit(b: Skirmish, e: Foe | undefined, n: number) {
  if (b.hurt || b.dodge) return;
  if (b.guard) {
    if (e && b.guard >= 7) {
      damage(b, e, 4 + (b.choices[3] === 0 ? 2 : 0));
      e.cool = 29;
      e.combo = false;
      say(b, "振刀反击");
    } else say(b, "格挡");
    return;
  }
  b.hp = Math.max(0, b.hp - n - (b.hard ? 6 : 0));
  b.hurt = 10;
}
function shoot(b: Skirmish, from: Point, to: Point, friendly: boolean) {
  const angle = Math.atan2(to.y - from.y, to.x - from.x),
    v = friendly ? 24 : b.hard ? 17 : 13;
  b.shots.push({
    ...location(from),
    vx: Math.cos(angle) * v,
    vy: Math.sin(angle) * v,
    life: friendly ? 23 : 32,
    friendly,
  });
}
function wound(a: Skirmish["party"][number], n: number) {
  if (a.hurt) return;
  a.hp = Math.max(0, a.hp - n);
  a.hurt = 8;
}
function squadTurn(b: Skirmish) {
  b.party.forEach((a, j) => {
    if (!a.hp) return;
    if (a.hurt) a.hurt--;
    if (a.cool) a.cool--;
    const anchor = b.order === "护卫" && wardActive(b) ? b.ward : b;
    const radius = b.order === "突击" ? 450 : b.order === "护卫" ? 132 : 230;
    const e = b.enemies
      .filter((e) => e.hp && dist(e, anchor) < radius)
      .sort((u, v) => dist(a, u) - dist(a, v))[0];
    const archer = j === 1;
    if (e && dist(a, e) < (archer ? 295 : 73) && clear(b.stage, a, e, 0)) {
      a.facing = Math.sign(e.x - a.x);
      if (!a.cool) {
        a.cool = archer ? 60 : 41;
        if (archer) {
          shoot(b, a, e, true);
          b.shots[b.shots.length - 1].ally = true;
        } else damage(b, e, 1, true);
      }
      return;
    }
    if (e) {
      approach(b, a, e, 4.6);
      return;
    }
    const point = {
      x: anchor.x + (j % 2 ? 1 : -1) * (b.order === "护卫" ? 60 : 42),
      y: anchor.y + (j < 2 ? -1 : 1) * 48,
    };
    const dest = blocked(b.stage, point.x, point.y) ? anchor : point;
    if (dist(a, dest) > 16)
      approach(b, a, dest, dist(a, dest) > 165 ? 7.7 : 5.5);
  });
}
function enemyTurn(b: Skirmish, e: Foe) {
  if (!e.hp) return;
  const range =
    e.kind === "弓" ? 350 : e.kind === "枪" ? 137 : e.kind === "将" ? 159 : 76;
  const near = b.party
    .filter((a) => a.hp && dist(e, a) + 15 < Math.min(245, dist(b, e)))
    .sort((a, c) => dist(e, a) - dist(e, c))[0];
  const goal =
    e.protectTarget && wardActive(b) && dist(b, e) > 94 ? b.ward : near || b;
  const d = dist(e, goal);
  if (e.hurt) e.hurt--;
  if (e.cool) e.cool--;
  if (e.wind) {
    if (--e.wind) return;
    if (e.kind === "弓") shoot(b, e, e.aim, false);
    else {
      if (e.kind === "将" || e.kind === "枪")
        move(b, e, e.aim.x - e.x, e.aim.y - e.y, Math.min(d, range - 49));
      const touches = (p: Point) =>
        dist(e, p) < 89 && dist(e.aim, p) < 78 && clear(b.stage, e, p, 0);
      const victim = b.party.find(
        (a) => a.hp && touches(a) && dist(a, e.aim) < dist(b, e.aim),
      );
      if (victim) wound(victim, b.hard ? 16 : 11);
      else if (touches(b))
        hit(b, e, e.kind === "将" ? 26 : e.kind === "枪" ? 20 : 15);
      else if (wardActive(b) && touches(b.ward))
        b.durability = Math.max(0, b.durability - 16);
    }
    e.combo = e.kind === "将" && !e.combo && e.cool === 0;
    e.cool = e.combo ? 3 : e.kind === "弓" ? 38 : 23;
    return;
  }
  if (d > 580 && !wardActive(b)) return;
  if (d < range && clear(b.stage, e, goal, 0)) {
    if (!e.cool) {
      e.wind =
        (e.combo ? 9 : e.kind === "枪" ? 21 : e.kind === "弓" ? 23 : 15) +
        (b.choices[1] === 1 ? 4 : 0) -
        (b.hard ? 3 : 0);
      e.aim = location(goal);
    } else if (e.kind === "弓" && d < 180)
      move(b, e, e.x - goal.x, e.y - goal.y, 2.45);
  } else
    approach(
      b,
      e,
      goal,
      (e.kind === "卫" ? 2.25 : 3.1) + b.stage * 0.09 + (b.hard ? 0.7 : 0),
    );
}
export function wardActive(b: Skirmish) {
  return !!b.capacity && (missions[b.stage].goal !== "rescue" || b.point > 0);
}
function fireArrows(b: Skirmish) {
  // A marked barrage cannot be parried. Leaving the target area or dashing negates it.
  const gap = b.hard ? 84 : b.stage >= 9 ? 102 : 128;
  if (b.volley) {
    if (--b.volley.time === 0) {
      if (!b.dodge && dist(b, b.volley) < 123) {
        b.hp = Math.max(0, b.hp - (b.hard ? 39 : 27));
        b.hurt = 11;
        say(b, "火矢穿甲 · 橙圈须闪避");
      }
      b.volley = null;
    }
  } else if (
    (b.stage >= 4 || b.hard) &&
    b.clock % gap === 58 &&
    b.enemies.some((e) => e.hp && dist(e, b) < 480)
  ) {
    b.volley = { ...location(b), time: b.hard ? 23 : 32 };
  }
}
export function fight(b: Skirmish, input: Input) {
  if (ended(b)) return;
  b.clock++;
  for (const k of [
    "slash",
    "guard",
    "shield",
    "evade",
    "dodge",
    "bow",
    "hurt",
    "noticeTime",
  ] as const)
    if (b[k]) b[k]--;
  const { dx, dy } = input,
    speed = (5.9 + 0.52 * b.drills[3]) * b.speed;
  if (input.switchOrder && b.party.length > 1) {
    b.order =
      b.order === "随行" ? "突击" : b.order === "突击" ? "护卫" : "随行";
    say(b, "传令 · " + b.order);
  }
  squadTurn(b);
  if (dx || dy) move(b, b, dx, dy, speed);
  else if (input.target && !blocked(b.stage, input.target.x, input.target.y))
    approach(b, b, input.target, speed);
  if (input.dash && !b.evade) {
    b.dodge = 8;
    b.evade = 44 - 5 * b.drills[3] - (b.choices[3] === 1 ? 10 : 0);
    move(
      b,
      b,
      dx || dy ? dx : -Math.cos(b.angle),
      dx || dy ? dy : -Math.sin(b.angle),
      102,
    );
  }
  if (input.guard && !b.shield && !b.dodge) {
    b.guard = 12 + b.drills[1];
    b.shield = 30;
  }
  if (!b.found && dist(b, traceAt(b.stage)) < 63) {
    b.found = true;
    b.hp = Math.min(b.maxHp, b.hp + 38);
    b.arrows += 5;
    say(b, traceAt(b.stage).name + " · 体力 +38　箭 +5");
  }
  fireArrows(b);
  if (!b.hp) return;
  const foes = b.enemies
    .filter((e) => e.hp && clear(b.stage, b, e, 0))
    .sort((u, v) => dist(u, b) - dist(v, b));
  const nearest = foes[0];
  if (nearest && dist(b, nearest) <= 540 && !b.slash) {
    b.angle = Math.atan2(nearest.y - b.y, nearest.x - b.x);
    if (input.strike && dist(nearest, b) <= reach(b) && !b.dodge) {
      b.slash = 15;
      for (const e of foes)
        if (
          dist(e, b) <= reach(b) &&
          Math.cos(Math.atan2(e.y - b.y, e.x - b.x) - b.angle) > -0.18
        ) {
          damage(
            b,
            e,
            (b.drills[0] === 3 ? 3 : 2) - (e.kind === "卫" && !e.wind ? 1 : 0),
          );
        }
    } else if (input.shoot && !b.bow && b.arrows) {
      shoot(b, b, nearest, true);
      b.arrows--;
      b.bow = 22 - b.drills[2] * 3;
    }
  }
  for (const e of b.enemies) enemyTurn(b, e);
  b.shots = b.shots.filter((a) => {
    const to = { x: a.x + a.vx, y: a.y + a.vy };
    if (
      !clear(b.stage, a, to, 0) ||
      to.x < 0 ||
      to.x > WIDTH ||
      to.y < 0 ||
      to.y > HEIGHT ||
      !--a.life
    )
      return false;
    Object.assign(a, to);
    if (a.friendly) {
      const e = b.enemies.find((v) => v.hp && dist(v, a) < 29);
      if (e) {
        damage(b, e, a.ally ? 2 : 3 + (b.choices[2] === 1 ? 1 : 0), !!a.ally);
        return false;
      }
    } else if (
      b.party.some((c) => c.hp && dist(a, c) < 20 && (wound(c, 13), true))
    )
      return false;
    else if (dist(a, b) < 24) {
      hit(b, undefined, 16);
      return false;
    } else if (wardActive(b) && dist(b.ward, a) < 34) {
      b.durability = Math.max(0, b.durability - 12);
      return false;
    }
    return true;
  });
  if (ended(b)) return;
  const m = missions[b.stage],
    goal = objective(b);
  if (m.goal === "rescue" && b.point && dist(b, b.ward) > 60)
    approach(b, b.ward, b, 4.4);
  if (m.goal === "escort" && dist(b, b.ward) < 224)
    approach(b, b.ward, goal, 3.7);
  if (
    b.enemies.some((e) => e.hp) ||
    dist(b, goal) > 96 ||
    (m.goal === "escort" && dist(b.ward, goal) > 30) ||
    (m.goal === "rescue" && b.point > 0 && dist(b.ward, b) > 100)
  )
    return;
  if (b.point === m.points.length - 1) {
    b.won = true;
    return;
  }
  b.point++;
  b.shots = [];
  b.volley = null;
  b.hp = Math.min(b.maxHp, b.hp + (b.choices[2] === 0 ? 18 : 6));
  b.arrows++;
  say(
    b,
    {
      beacon: "烽火已燃",
      raid: "据点已破",
      rescue: "人已救出",
      defend: "援敌将至",
      escort: "粮道畅通",
      patrol: "哨线已清",
      duel: "前阵已破",
    }[m.goal] + " · 补给入手",
  );
  spawn(b);
}
