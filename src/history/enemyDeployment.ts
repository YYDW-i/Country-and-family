import type { Army, Facility, Observation, Point, World } from "../core/types";
import { strength } from "../core/world";
import { issueOrder } from "../core/commands";
import { distance, findPath, passable } from "../systems/map";
import { canStand, FRIENDLY_SEPARATION } from "../systems/spacing";
import type { TacticalState } from "../systems/aiTactics";

export interface MarchEnemyAnchor {
  facilityId: string;
  role?: "main" | "guard" | "flank";
  position?: Point;
}

// Public geographical objectives, not live Red Army positions, determine the
// blocking plan. An existing assignment survives saves and subsequent turns.
export function marchEnemyObjective(
  view: Observation,
  a: Army,
  state: Pick<TacticalState, "role" | "objectiveId">,
): Facility | undefined {
  const assigned = view.map.facilities.find((f) => f.id === state.objectiveId);
  if (assigned) return assigned;
  const objective =
    state.role === "guard"
      ? view.map.facilities
          .filter((f) => f.type === "bridge")
          .sort(
            (x, y) =>
              distance(a.position, x.position) -
              distance(a.position, y.position),
          )[0]
      : view.map.facilities.find((f) => f.id === "city");
  const chosen = objective ?? view.map.facilities.find((f) => f.id !== "west");
  if (chosen) state.objectiveId = chosen.id;
  return chosen;
}

export function nextMarchPatrolObjective(
  view: Observation,
  current: Facility,
): Facility | undefined {
  return view.map.facilities
    .filter(
      (f) =>
        f.id !== current.id &&
        f.id !== "west" &&
        (f.type === "bridge" || f.id === "city"),
    )
    .sort(
      (a, b) =>
        distance(a.position, current.position) -
        distance(b.position, current.position),
    )
    .find((f) => findPath(view.map, current.position, f.position).length > 0);
}

function connectedNearby(
  w: World,
  origin: Point,
  candidate: Point,
  maximum: number,
) {
  const path = findPath(w.map, origin, candidate);
  if (!path.length) return false;
  let length = 0,
    last = origin;
  for (const p of path) {
    length += distance(last, p);
    if (length > maximum) return false;
    last = p;
  }
  return true;
}

// Called only while constructing a chapter. It changes deployment/order plans,
// never personnel, food, experience or intelligence. No terrain is painted over
// to force an enemy onto an otherwise illegal river or cliff cell.
export function deployMarchEnemies(
  w: World,
  anchors: readonly MarchEnemyAnchor[] = [],
): void {
  const foes = w.armies.filter(
    (a) => a.factionId === "shuo" && strength(a) > 0,
  );
  const ignored = new Set(foes.map((a) => a.id)),
    reserved: Point[] = [];
  const bridges = w.map.facilities.filter((f) => f.type === "bridge");
  const fallback: MarchEnemyAnchor[] = [
    ...bridges.map((f) => ({ facilityId: f.id, role: "guard" as const })),
    { facilityId: "city", role: "main" },
    { facilityId: "city", role: "flank" },
  ];
  for (let i = 0; i < foes.length; i++) {
    const a = foes[i],
      choice = anchors.length
        ? anchors[i % anchors.length]
        : fallback[i % fallback.length];
    const facility = w.map.facilities.find((f) => f.id === choice.facilityId);
    if (!facility) throw new Error(`敌军部署设施不存在：${choice.facilityId}`);
    const desired = choice.position ?? facility.position;
    const origin = passable(w.map, desired) ? desired : facility.position;
    const candidates: Point[] = [{ ...desired }];
    for (const radius of [FRIENDLY_SEPARATION + 0.5, 6, 9, 12])
      for (let j = 0; j < 16; j++) {
        const angle = (j * Math.PI * 2) / 16;
        candidates.push({
          x: desired.x + Math.cos(angle) * radius,
          y: desired.y + Math.sin(angle) * radius,
        });
      }
    const position = candidates.find(
      (p) =>
        canStand(w, a, p, ignored, reserved) &&
        connectedNearby(w, origin, p, 24),
    );
    if (!position)
      throw new Error(`${a.name}在${facility.name}附近没有同侧可达的合法站位`);
    a.position = { ...position };
    reserved.push(position);
    a.facing = Math.atan2(
      (w.map.facilities.find((f) => f.id === "west")?.position.y ??
        position.y) - position.y,
      (w.map.facilities.find((f) => f.id === "west")?.position.x ??
        position.x) - position.x,
    );
    a.orders = [];
    a.status = "idle";
    delete a.combat;
    delete a.ambush;
    delete a.charge;
    const plan: TacticalState = {
      role: choice.role ?? "guard",
      objectiveId: facility.id,
      decisionAt: 0,
      splitUsed: false,
      recovering: false,
      ambushUntil: 0,
    };
    a.ai = plan;
    const hold =
      a.ai.role !== "flank" && distance(position, facility.position) <= 12;
    const result = issueOrder(
      w,
      "shuo",
      [a.id],
      hold ? "defend" : "attack",
      hold ? position : facility.position,
    );
    if (!result.ok) throw new Error(`敌军部署军令失败：${result.message}`);
  }
}

const briefings: Record<string, string> = {
  "lm-ruijin":
    "沿线警戒与追兵形成压力。先遣开路、后卫掩护，夜渡和绕行可以减少交战；暂未发现敌军不代表沿线无人。",
  "lm-xiangjiang":
    "湘军、桂军及中央军的阻击与追堵方向不同。关键渡口和西岸阻击线有守备，后续追兵向通路施压，勿只盯住出发地。",
  "lm-zunyi":
    "乌江渡口、黔北通路与遵义方向有守军及预备队；渡河后仍须打开北进通路。",
  "lm-chishui1":
    "土城方向追敌与川南堵截部队仍有压力。西渡是摆脱不利接战，目标不是清空全部敌军。",
  "lm-chishui2":
    "太平渡、二郎滩与回师黔北路线存在阻击，娄山关及遵义方向有守备和增援。",
  "lm-chishui3":
    "川黔边追堵部队随佯动调整，茅台方向渡口与山路仍须侦察。避免把未入视野的敌军当作消失。",
  "lm-chishui4":
    "东渡后的乌江北岸与南下通路存在追堵压力，守备不会全跑回红军原出发地；可利用机动摆脱，不必全歼。",
  "lm-jinsha":
    "金沙江南岸有追堵压力，渡江窗口与各渡点情况不同；主力与红九军团的独立牵制路线分别组织，勿以为过了上一关便无追兵。",
  "lm-dadu":
    "安顺场桥头守备与后续增援阻挡渡河；先遣抢渡需掩护，随后沿河组织主力。",
  "lm-luding": "泸定桥与东岸通路有守备，东西岸协同和沿河急进影响接敌方向。",
  "lm-snow":
    "自然险阻是本章主要压力；松潘方向的封锁部队位于东侧，红军可绕开封锁穿越草地。主要目标是寻找可通行路线并保全主力。",
  "lm-lazikou":
    "腊子口守军依托隘口与河谷阻击，正面接敌和侧后迂回承担不同任务。",
  "lm-wuqi":
    "抵达吴起后仍须面对尾追骑兵压力。本章按设定的抵达与阻击阶段推进，不能把第一次抵达当成敌军全部消失。",
};
export const marchEnemyBriefing = (scenarioId: string) =>
  briefings[scenarioId] ??
  "敌军只在我方实际观察范围内显示，请侦察任务通路与追堵方向。";
