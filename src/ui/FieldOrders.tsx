import { useEffect, useMemo, useState } from "react";
import {
  Coins,
  Castle,
  Waypoints,
  Truck,
  Tent,
  X,
  Hammer,
  Undo2,
  Wheat,
  Flag,
} from "lucide-react";
import type { Army, Point, TroopType, World } from "../core/types";
import { strength } from "../core/world";
import { useUI, type OrderMode } from "../store/ui";
import {
  COST,
  CONVOY_SPEED,
  RECRUIT_TYPES,
  RECRUIT_COUNT,
  FORT_RADIUS,
  buildFort,
  dispatchConvoy,
  headquarters,
  raiseArmy,
  recruit,
  reorganize,
  routePreview,
  setSupplyRoute,
  shareFood,
  visibleEconomy,
} from "../systems/economy";
import { MAX_WAYPOINTS } from "../systems/supplyRoutes";
import { distance, passable } from "../systems/map";
import units from "../../data/units.json";

type Result = { ok: boolean; message: string; id?: string };
type FieldOptions = {
  world: World;
  selected: Army[];
  army?: Army;
  mode: OrderMode;
  modal: string;
  setModal: (value: string) => void;
  order: (p: Point) => void;
  notify: (text: string) => void;
  refresh: () => void;
};
const focusMap = (p: Point) =>
  window.dispatchEvent(new CustomEvent("battle-camera", { detail: p }));
const eta = (path: Point[]) =>
  Math.ceil(
    path.reduce((sum, p, i) => (i ? sum + distance(p, path[i - 1]) : sum), 0) /
      CONVOY_SPEED /
      10,
  );
const position = (p: Point) => Math.floor(p.x) + "，" + Math.floor(p.y);

export function useFieldOrders({
  world: w,
  army,
  selected,
  mode,
  modal,
  setModal,
  notify,
  order,
  refresh,
}: FieldOptions) {
  const [menu, show] = useState<{ target: Point; screen: Point } | null>(null);
  const [draft, edit] = useState<{ id: string; via: Point[] } | null>(null);
  const [type, pick] = useState<TroopType>("lightInfantry");
  const ui = useUI();
  const e = w.economy;
  const one =
    selected.length === 1 && army && strength(army) > 0 ? army : undefined;
  const base = e && headquarters(w, "sheng");
  const inBattle = !!e && w.phase === "battle" && !w.result;
  const editing = !!(inBattle && one && draft?.id === one.id && !modal);
  const via = editing ? draft!.via : one ? e?.routes[one.id] : undefined;
  const path = useMemo(
    () =>
      inBattle && one && (ui.layer === "supply" || editing)
        ? routePreview(w, "sheng", one.id, via)
        : [],
    [
      w,
      inBattle,
      one?.id,
      one && Math.floor(one.position.x),
      one && Math.floor(one.position.y),
      via,
      ui.layer,
      editing,
      base?.owner,
    ],
  );
  useEffect(() => {
    show(null);
    edit(null);
  }, [w, modal, ui.selected, inBattle]);
  useEffect(() => {
    if (!menu) return;
    const outside = (ev: PointerEvent) => {
      if (!(ev.target as Element).closest(".field-menu")) show(null);
    };
    window.addEventListener("pointerdown", outside);
    return () => window.removeEventListener("pointerdown", outside);
  }, [menu]);
  const cancel = () => {
    if (!menu && !draft) return false;
    show(null);
    edit(null);
    return true;
  };
  if (!e) return { cancel, editing: false };
  const account = e.accounts.sheng;
  const visible = visibleEconomy(w, "sheng");
  const wagon = visible.convoys.find(
    (c) => c.armyId === one?.id && c.factionId === "sheng",
  );
  function apply(result: Result) {
    notify(result.message);
    if (result.ok) {
      if (
        result.id &&
        w.armies.some((a) => a.id === result.id && a.factionId === "sheng")
      ) {
        ui.select([result.id]);
        focusMap(w.armies.find((a) => a.id === result.id)!.position);
      }
      show(null);
      edit(null);
      setModal("");
    }
    refresh();
  }
  function addPoint(p: Point) {
    if (!one) return;
    if (!passable(w.map, p)) {
      notify("请选择可通行的地面或渡口");
      return;
    }
    if ((via?.length ?? 0) >= MAX_WAYPOINTS) {
      notify("最多设置 " + MAX_WAYPOINTS + " 个途经点");
      return;
    }
    edit({ id: one.id, via: [...(via ?? []), p] });
  }
  function startRoute() {
    if (!one) return;
    show(null);
    ui.setPaused(true);
    ui.setLayer("supply");
    edit({ id: one.id, via: e?.routes[one.id] ?? [] });
  }
  function openHQ() {
    show(null);
    edit(null);
    ui.setPaused(true);
    setModal("headquarters");
  }
  const onContext =
    inBattle && !editing
      ? (target: Point, screen: Point) => show({ target, screen })
      : undefined;
  const onPoint = editing ? addPoint : undefined;
  const supply = {
    ...visible,
    base: base?.position,
    route: path,
    via: via ?? [],
    editing,
  };
  const headline = (
    <>
      <span className="funds">
        <Coins size={19} />
        <b>{account.money.toLocaleString()} 钱</b>
        <small>每时 +{account.income.toLocaleString()}</small>
      </span>
      <button className="hq-entry" onClick={openHQ} disabled={!inBattle}>
        <Castle size={17} />
        大本营
      </button>
    </>
  );
  const donors = one
    ? w.armies.filter(
        (a) =>
          a.factionId === "sheng" &&
          a.id !== one.id &&
          strength(a) > 0 &&
          a.status !== "routed" &&
          distance(a.position, one.position) <= 6 &&
          a.food > 10,
      )
    : [];
  const sidebar = inBattle && (
    <section className="supply-dock">
      <div>
        <Wheat size={16} />
        <b>{one ? "随军粮 " + Math.ceil(one.food) + "%" : "后勤调度"}</b>
        <span>
          {!one
            ? "单选军团"
            : wagon
              ? "在途约 " + eta([wagon.position, ...wagon.path]) + " 秒"
              : !one.food
                ? "断粮溃散"
                : via?.length
                  ? via.length + " 个途经点"
                  : "自动粮道"}
        </span>
      </div>
      <div>
        <button disabled={!one} onClick={startRoute}>
          <Waypoints size={16} />
          规划粮道
        </button>
        <button
          disabled={!one || !!wagon}
          onClick={() => one && apply(dispatchConvoy(w, "sheng", one.id))}
        >
          <Truck size={16} />
          发车 {COST.convoy}
        </button>
      </div>
      <button onClick={openHQ}>招募 · 重整 · 友军送粮</button>
    </section>
  );
  const mapTools =
    editing && one ? (
      <div className="route-editor">
        <b>
          {one.name} · 左键添加途经点 {via?.length ?? 0}/{MAX_WAYPOINTS}
        </b>
        <span>
          {path.length ? "预计 " + eta(path) + " 秒（1×）" : "粮道不通"} ·
          下次发车生效
        </span>
        <div>
          <button
            onClick={() => edit({ id: one.id, via: via?.slice(0, -1) ?? [] })}
            disabled={!via?.length}
          >
            <Undo2 size={14} />
            撤销
          </button>
          <button onClick={() => edit({ id: one.id, via: [] })}>
            自动寻路
          </button>
          <button
            className="accept"
            onClick={() => apply(setSupplyRoute(w, "sheng", one.id, via ?? []))}
          >
            保存粮道
          </button>
          <button onClick={cancel}>取消</button>
        </div>
      </div>
    ) : (
      menu &&
      inBattle && (
        <div
          className="field-menu"
          role="group"
          aria-label="地图指令"
          style={{
            left: "clamp(5px," + menu.screen.x + "px,100% - 218px)",
            top: "clamp(5px," + menu.screen.y + "px,100% - 230px)",
          }}
        >
          <header>
            地块 〔{position(menu.target)}〕
            <button aria-label="收起地图指令" onClick={cancel}>
              <X size={16} />
            </button>
          </header>
          <button
            disabled={!selected.length}
            onClick={() => {
              show(null);
              order(menu.target);
            }}
          >
            <Flag size={16} />
            {mode === "ambush" ? "前往埋伏" : "行军至此"}
          </button>
          <button
            disabled={!one}
            onClick={() =>
              one && apply(buildFort(w, "sheng", one.id, menu.target))
            }
          >
            <Hammer size={16} />
            修筑工事 · {COST.fort} 钱
          </button>
          <button
            disabled={!one}
            onClick={() => {
              startRoute();
              addPoint(menu.target);
            }}
          >
            <Waypoints size={16} />
            粮道经此
          </button>
          <button onClick={openHQ}>
            <Tent size={16} />
            大本营招募
          </button>
          <small>{one ? "选中军团 6 格内可施工" : "单选一支军团可施工"}</small>
        </div>
      )
    );
  const hq = modal === "headquarters" && (
    <section className="hq-panel">
      <span className="eyebrow">军需与兵员</span>
      <h2>大本营 · {account.money.toLocaleString()} 钱</h2>
      <p>
        每游戏小时收入 {account.income} 钱。
        {base?.owner === "sheng"
          ? "粮车每 5 小时按需发车。"
          : "大本营失守，暂停招募与发车。"}
      </p>
      {base && (
        <button
          onClick={() => {
            focusMap(base.position);
            setModal("");
          }}
        >
          定位大本营 〔{position(base.position)}〕
        </button>
      )}
      <h3>{w.longMarch ? "原建制补员" : "大本营募兵"}</h3>
      {w.longMarch ? (
        <p>保留历史番号。单选大本营 8 格内的原部队补员。</p>
      ) : (
        <select
          aria-label="招募兵种"
          value={type}
          onChange={(ev) => pick(ev.target.value as TroopType)}
        >
          {RECRUIT_TYPES.map((t) => (
            <option value={t} key={t}>
              {units[t].name}
            </option>
          ))}
        </select>
      )}
      <button
        disabled={!!w.longMarch && !one}
        onClick={() =>
          apply(
            w.longMarch
              ? recruit(w, "sheng", one!.id)
              : raiseArmy(w, "sheng", type),
          )
        }
      >
        {w.longMarch ? "补员" : "招募"} {RECRUIT_COUNT} 人 · {COST.recruit} 钱
      </button>
      <h3>{one?.name ?? "单选我军可调度"} · 后勤支援</h3>
      {one && (
        <>
          <p>
            携粮 {Math.ceil(one.food)}%　组织 {Math.floor(one.organization)}
            　士气 {Math.floor(one.morale)}　体力 {Math.floor(one.stamina)}
          </p>
          <button onClick={() => apply(reorganize(w, "sheng", one.id))}>
            军团重整 · {COST.reorganize} 钱
          </button>
          <button
            onClick={() => {
              focusMap(one.position);
              setModal("");
            }}
          >
            定位军团
          </button>
          <p>重整需有粮并脱离交战。友军送粮需要 6 格内且道路可通。</p>
          {donors.length ? (
            donors.map((a) => (
              <button
                key={a.id}
                onClick={() => apply(shareFood(w, "sheng", a.id, one.id))}
              >
                {a.name} 送粮 → {one.name}
              </button>
            ))
          ) : (
            <p>附近没有可送粮的友军。</p>
          )}
        </>
      )}
      <p>
        右键地图可在军团 6 格内修筑工事，耗资 {COST.fort} 钱，保护半径{" "}
        {FORT_RADIUS} 格。选中军团后可在左下方调整粮道。
      </p>
    </section>
  );
  return {
    editing,
    cancel,
    onPoint,
    onContext,
    supply,
    headline,
    sidebar,
    mapTools,
    hq,
  };
}
