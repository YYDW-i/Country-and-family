import { useEffect, useMemo, useState } from "react";
import { Route, Undo2 } from "lucide-react";
import type { Army, Point, World } from "../core/types";
import type { Submit } from "../online/actions";
import { useUI } from "../store/ui";
import { attackRoutePreview, editableAttack } from "../systems/attackRoutes";
import { MAX_WAYPOINTS, validPoint } from "../systems/supplyRoutes";
import { distance } from "../systems/map";
import { playDrum } from "./audio";
import "./attackRoute.css";

type Draft = {
  id: string;
  orderId: string;
  via: Point[];
  history: Point[][];
  replacing?: number;
  menu?: { target: Point; screen: Point };
};
type Options = {
  world: World;
  army?: Army;
  send: Submit;
  notify: (message: string) => void;
  closeField: () => void;
  context?: (target: Point, screen: Point) => void;
};

export function useAttackRoute({
  world: w,
  army,
  send,
  notify,
  closeField,
  context,
}: Options) {
  const [draft, edit] = useState<Draft | null>(null);
  const ui = useUI();
  const orders =
    army && w.phase === "battle" && !w.result
      ? army.orders.filter((o) => editableAttack(army, o))
      : [];
  const order = orders.find((o) => o.id === draft?.orderId) ?? orders.at(-1);
  const contact =
    order?.targetArmyId && w.intelligence.sheng[order.targetArmyId];
  const active =
    draft && draft.id === army?.id && draft.orderId === order?.id
      ? draft
      : null;
  useEffect(() => {
    if (!active) edit(null);
  }, [!!active]);
  const preview = useMemo(
    () =>
      active && army && order
        ? attackRoutePreview(w, army, order, active.via)
        : undefined,
    [w, active, order],
  );
  const cancel = () => {
    if (!active) return false;
    edit(null);
    return true;
  };
  if (!order || !army || !contact) return { cancel, editing: false };

  function change(state: Draft, via: Point[]) {
    edit({
      ...state,
      via,
      history: [...state.history.slice(-31), state.via],
      replacing: undefined,
    });
  }
  function addPoint(state: Draft, p: Point) {
    if (!validPoint(w.map, p)) {
      notify("请选择地图内可通行的地面或桥渡");
      return;
    }
    if (state.replacing !== undefined) {
      change(
        state,
        state.via.map((q, i) => (i === state.replacing ? p : q)),
      );
    } else if (state.via.length >= MAX_WAYPOINTS) {
      notify("已有 8 个途经点，可点编号修改或删除");
    } else change(state, [...state.via, p]);
  }
  const start = (target?: Point, screen?: Point) => {
    if (!w.duel) ui.setPaused(true);
    closeField();
    notify("");
    const state: Draft = {
      id: army.id,
      orderId: order.id,
      via: order.attackVia ?? [],
      history: [],
      menu: target && screen ? { target, screen } : undefined,
    };
    edit(state);
    if (target) addPoint(state, target);
  };
  if (!active) {
    if (!contact.current || contact.destroyed)
      return { cancel, editing: false };
    return {
      cancel,
      editing: false,
      start,
      entry: (
        <button
          className="attack-route-entry"
          aria-label="攻击路线"
          title={
            "右键空地添加途经点，或点击编辑对" + contact.name + "的攻击路线"
          }
          onClick={() => start()}
        >
          <Route size={14} />
          {order.state === "queued" ? "队尾" : ""}攻击路线
          <small>右键空地</small>
        </button>
      ),
    };
  }
  const { via, history, replacing, menu } = active;
  const confirm = () => {
    const result = send({
      op: "attackRoute",
      id: army.id,
      orderId: order.id,
      via,
    });
    notify(result.message);
    if (result.ok) {
      void playDrum();
      edit(null);
    }
  };
  const previous = army.orders[army.orders.indexOf(order) - 1];
  const from = previous?.destination ?? previous?.target ?? army.position;
  const length = preview?.path.reduce(
    (sum, p, i, path) => sum + distance(path[i - 1] ?? from, p),
    0,
  );
  return {
    cancel,
    editing: true,
    onPoint: (p: Point) => addPoint(active, p),
    view: {
      id: army.id,
      orderId: order.id,
      via,
      path: preview?.path,
      replacing,
    },
    panel: (
      <section
        className="route-editor attack-route-editor"
        role="group"
        aria-label="编辑攻击路线"
      >
        <header>
          <b>
            攻击路线 · {order.state === "queued" && "排队 · "}
            {contact.name}
          </b>
          <strong>
            {via.length}/{MAX_WAYPOINTS}
          </strong>
          <span aria-live="polite">
            {!contact.current
              ? "目标脱离视野"
              : !preview
                ? "途经点被占或路线不通"
                : via.length
                  ? "约 " + Math.ceil(length!) + " 格"
                  : "直接接敌"}
          </span>
        </header>
        <span>
          {replacing !== undefined
            ? "请在地图上点击新位置，替换第 " + (replacing + 1) + " 点"
            : "左键或右键加点，点编号修改。走完途经点再开火。"}
        </span>
        {order.kind === "charge" && !!via.length && (
          <span>确认后中止冲锋，改为沿路进攻。</span>
        )}
        {!!via.length && (
          <div className="attack-route-stops">
            {via.map((p, i) => (
              <button
                key={i}
                aria-label={"修改第 " + (i + 1) + " 个途经点"}
                title={
                  "第 " +
                  (i + 1) +
                  " 点 〔" +
                  Math.floor(p.x) +
                  "，" +
                  Math.floor(p.y) +
                  "〕"
                }
                aria-pressed={replacing === i}
                onClick={() =>
                  edit({
                    ...active,
                    replacing: replacing === i ? undefined : i,
                  })
                }
              >
                {i + 1}
              </button>
            ))}
            {replacing !== undefined && (
              <button
                onClick={() =>
                  change(
                    active,
                    via.filter((_, i) => i !== replacing),
                  )
                }
              >
                删点
              </button>
            )}
          </div>
        )}
        <div>
          <button
            disabled={!history.length && !via.length}
            onClick={() =>
              edit({
                ...active,
                via: history.at(-1) ?? via.slice(0, -1),
                history: history.slice(0, -1),
                replacing: undefined,
              })
            }
          >
            <Undo2 size={14} />
            撤销
          </button>
          <button disabled={!via.length} onClick={() => change(active, [])}>
            清空
          </button>
          <button className="accept" disabled={!preview} onClick={confirm}>
            确认路线
          </button>
          <button title="Esc" onClick={cancel}>
            取消
          </button>
          {context && menu && (
            <button
              onClick={() => {
                cancel();
                context(menu.target, menu.screen);
              }}
            >
              地图指令
            </button>
          )}
        </div>
      </section>
    ),
  };
}
