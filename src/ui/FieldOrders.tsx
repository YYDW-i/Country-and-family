import { playDrum } from "./audio";
import type { Submit } from "../online/actions";
import { convoyQuote, days } from "../systems/rations";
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
import { reserve } from "../kingdoms/register";
import { strength } from "../core/world";
import { useUI, type OrderMode } from "../store/ui";
import {
  allowsForts,
  COST,
  CONVOY_SPEED,
  RECRUIT_TYPES,
  RECRUIT_COUNT,
  FORT_BUILD_TICKS,
  FORT_HP,
  HQ_HP,
  maxRecruitCount,
  recruitCost,
  deliveryInterval,
  headquarters,
  recruit,
  returningArmies,
  returneeCount,
  routePreview,
  visibleEconomy,
} from "../systems/economy";
import {
  recruitingBases,
  fortified,
  siteState,
  siteLimit,
  baseSite,
  validCenter,
  distanceToFort,
} from "../systems/structures";
import { MAX_WAYPOINTS } from "../systems/supplyRoutes";
import { distance, passable } from "../systems/map";
import units from "../../data/units.json";

type Result = { ok: boolean; message: string; id?: string };
type FieldOptions = {
  send: Submit;
  world: World;
  fundsPreview?: { money: number; income: number };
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
  fundsPreview,
  send,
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
  const [center, place] = useState<Point | "pick" | null>(null);
  const [quantity, setQuantity] = useState(String(RECRUIT_COUNT));
  const ui = useUI();
  const e = w.economy;
  const one =
    selected.length === 1 && army && strength(army) > 0 ? army : undefined;
  const [chosen, choose] = useState("");
  const [returningId, chooseReturning] = useState("");
  const routed = e?.recruitment === "routed";
  const pool = returningArmies(w, "sheng");
  const returning = pool.find((a) => a.id === returningId) ?? pool[0];
  const total = pool.reduce((n, a) => n + returneeCount(a), 0);
  const camps = e ? recruitingBases(w, "sheng") : [];
  const source = e && headquarters(w, "sheng");
  const base = routed
    ? source
    : (camps.find((f) => f.id === chosen) ?? source ?? camps[0]);
  const hp = base ? siteState(w, base).hp : 0;
  const home = baseSite(w, "sheng");
  const inBattle = !!e && w.phase === "battle" && !w.result;
  const editing = !!(inBattle && one && draft?.id === one.id && !modal);
  const via = editing ? draft!.via : one ? e?.routes[one.id] : undefined;
  const path = useMemo(
    () =>
      inBattle && !e.regroupOnly && one && (ui.layer === "supply" || editing)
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
      camps.map((f) => f.id).join(","),
    ],
  );
  useEffect(() => {
    show(null);
    place(null);
    edit(null);
  }, [w.duel ? null : w, modal, ui.selected, inBattle]);
  useEffect(() => {
    if (!menu) return;
    const outside = (ev: PointerEvent) => {
      if (!(ev.target as Element).closest(".field-menu")) show(null);
    };
    window.addEventListener("pointerdown", outside);
    return () => window.removeEventListener("pointerdown", outside);
  }, [menu]);
  const cancel = () => {
    if (!menu && !draft && !center) return false;
    show(null);
    place(null);
    edit(null);
    return true;
  };
  if (!e) return { cancel, editing: false };
  const account = fundsPreview ?? e.accounts.sheng;
  const engineering = allowsForts(w);
  const beginFort = (point: Point | "pick") => {
    if (!inBattle || !engineering) return;
    if (account.money < COST.fort) {
      notify("军费不足，需" + COST.fort + "钱");
      return;
    }
    if (!w.duel) ui.setPaused(true);
    show(null);
    edit(null);
    place(point);
  };
  const capacity = routed
    ? returning
      ? returneeCount(returning)
      : 0
    : w.longMarch
      ? one && one.cohorts.length < 255
        ? Math.max(0, 100000 - strength(one))
        : 0
      : Math.min(100000, reserve(w, "sheng"));
  const limit = base
    ? maxRecruitCount(account.money, capacity, e.recruitment)
    : 0;
  const count = Number(quantity);
  const valid = Number.isInteger(count) && count > 0 && count <= limit;
  const cost = recruitCost(count, e.recruitment);
  const visible = visibleEconomy(w, "sheng");
  const nearbyFort =
    menu && visible.forts.find((f) => distanceToFort(f, menu.target) <= 2);
  const nearSite =
    menu &&
    w.map.facilities.find(
      (f) => fortified(w, f) && distance(f.position, menu.target) < 3.6,
    );
  const bases = w.map.facilities.flatMap((site) => {
    if (
      !fortified(w, site) ||
      (site.owner !== "sheng" &&
        !w.intelligence.sheng["facility-" + site.id]?.current)
    )
      return [];
    return [
      {
        position: site.position,
        hp: siteState(w, site).hp,
        cap: siteLimit(w, site),
        name: site.name,
        friendly: site.owner === "sheng",
        returnees: routed && site === source ? total : undefined,
      },
    ];
  });
  function attackSite(id: string, append = false) {
    const own = w.map.facilities.some(
      (f) => f.id === id && f.owner === "sheng",
    );
    const result = send({
      op: own ? "garrison" : "site",
      ids: ui.selected,
      id,
      append,
    });
    if (result.ok) {
      void playDrum();
      ui.setOrderMode(ui.selected, own ? "move" : "attack");
    }
    apply(result);
  }
  const pauseSupply = one && (
    <button
      title="仅停发本军后续粮车，已发车辆继续前行"
      onClick={() => apply(send({ op: "supply", id: one.id }))}
    >
      <Wheat size={15} />
      {one.supplyPaused ? "恢复供粮" : "断粮"}
    </button>
  );
  const nearbyBase =
    menu && bases.find((b) => distance(b.position, menu.target) < 5);
  const shipments = visible.convoys.filter(
    (c) => c.armyId === one?.id && c.factionId === "sheng",
  );
  const wagon = shipments[0];
  const quote = one && convoyQuote(strength(one), e.rations);
  const personDays = wagon
    ? Number(shipments.reduce((n, c) => n + c.cargo, 0).toFixed(1))
    : (quote?.cargo ?? 0);
  const delivery = one ? days(personDays / strength(one)) : "";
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
      place(null);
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
    place(null);
    if (!one) return;
    show(null);
    if (!w.duel) ui.setPaused(true);
    ui.setLayer("supply");
    edit({ id: one.id, via: e?.routes[one.id] ?? [] });
  }
  function openHQ() {
    show(null);
    place(null);
    edit(null);
    if (!w.duel) ui.setPaused(true);
    if (routed && one === undefined && army && returneeCount(army)) {
      chooseReturning(army.id);
      setQuantity(
        String(
          Math.min(
            RECRUIT_COUNT,
            maxRecruitCount(account.money, returneeCount(army), "routed"),
          ),
        ),
      );
    } else setQuantity(String(Math.min(RECRUIT_COUNT, limit)));
    setModal("headquarters");
  }
  const onContext =
    inBattle && !editing && !center
      ? (target: Point, screen: Point) => show({ target, screen })
      : undefined;
  const onPoint = editing ? addPoint : undefined;
  const supply = {
    ...visible,
    bases,
    placement:
      center && inBattle
        ? {
            center: center === "pick" ? undefined : center,
            cancel,
            confirm: (point: Point, angle: number) =>
              apply(send({ op: "fort", point, angle })),
          }
        : undefined,
    base: source?.position,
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
      <button
        className="hq-entry"
        aria-label="大本营"
        onClick={openHQ}
        disabled={!inBattle}
      >
        <Castle size={17} />
        大本营{routed && total > 0 && " · 溃兵 " + total}
      </button>
      {w.theater && engineering && (
        <button
          className="hq-entry fort-entry"
          title={
            inBattle ? "按住左键选址，拖动定向，松开施工" : "开战后可修筑工事"
          }
          aria-label="筑垒"
          aria-pressed={!!center}
          disabled={!inBattle}
          onClick={() => (center ? cancel() : beginFort("pick"))}
        >
          <Hammer size={16} />
          筑垒 · {COST.fort}
        </button>
      )}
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
          a.food > e.rations.capacity * 0.1,
      )
    : [];
  const sidebar = inBattle && (
    <section className="supply-dock">
      <div>
        <Wheat size={16} />
        <b>{one ? "随军粮 " + days(one.food) : "后勤调度"}</b>
        <span>
          {!one
            ? "单选军团"
            : wagon
              ? shipments.length +
                " 车在途 · 首车 " +
                eta([wagon.position, ...wagon.path]) +
                " 秒"
              : one.supplyPaused
                ? "暂停发车"
                : !one.food
                  ? "断粮溃散"
                  : via?.length
                    ? via.length + " 个途经点"
                    : e.regroupOnly
                      ? "随军携粮"
                      : "自动粮道"}
        </span>
      </div>
      {!e.regroupOnly && (
        <div>
          <button disabled={!one} onClick={startRoute}>
            <Waypoints size={16} />
            规划粮道
          </button>
          <button
            disabled={!one || !!wagon || !source || one.supplyPaused}
            title={
              one
                ? "按现员一车可供 " +
                  delivery +
                  "，携粮上限 " +
                  days(e.rations.capacity)
                : undefined
            }
            onClick={() => one && apply(send({ op: "cart", id: one.id }))}
          >
            <Truck size={16} />
            {one?.supplyPaused ? "停运中" : "发车 " + (quote?.cost ?? "")}
          </button>
        </div>
      )}
      <button onClick={openHQ}>
        {routed
          ? "收拢溃兵 " + total + " · 友军送粮"
          : "招募 · 重整 · 友军送粮"}
      </button>
    </section>
  );
  const mapTools =
    center && inBattle ? (
      <div className="route-editor fort-editor">
        <b>修筑工事 · {COST.fort} 钱</b>
        <span>
          {center === "pick"
            ? "按住左键选址，拖动定向，松开施工。"
            : "以旗标为中心，按住左键拖动定向，松开施工。"}
        </span>
        <div>
          工期 {FORT_BUILD_TICKS} 分钟 · 耐久 {FORT_HP}
          <button onClick={cancel}>取消筑垒</button>
        </div>
      </div>
    ) : editing && one ? (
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
            onClick={() =>
              apply(send({ op: "route", id: one.id, via: via ?? [] }))
            }
          >
            保存粮道
          </button>
          {pauseSupply}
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
            top: "clamp(5px," + menu.screen.y + "px,100% - 318px)",
          }}
        >
          <header>
            地块 〔{position(menu.target)}〕
            <button aria-label="收起地图指令" onClick={cancel}>
              <X size={16} />
            </button>
          </header>
          {nearSite && (
            <button
              className="site-attack"
              disabled={!selected.length}
              onClick={() => attackSite(nearSite.id)}
            >
              <Castle size={16} />
              {nearSite.owner === "sheng"
                ? "进驻"
                : !nearSite.owner
                  ? "抢占"
                  : "攻打"}
              {nearSite.name}
            </button>
          )}
          <button
            disabled={!selected.length}
            onClick={() => {
              show(null);
              order(menu.target);
            }}
          >
            <Flag size={16} />
            {mode === "ambush"
              ? "前往埋伏"
              : mode === "forcedMarch"
                ? "急行军至此"
                : "行军至此"}
          </button>
          {engineering && (
            <button
              disabled={!validCenter(w, menu.target)}
              onClick={() => beginFort(menu.target)}
            >
              <Hammer size={16} />
              修筑工事 · {COST.fort} 钱
            </button>
          )}
          {!e.regroupOnly && (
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
          )}
          {!e.regroupOnly && pauseSupply}
          <button onClick={openHQ}>
            <Tent size={16} />
            {routed ? "大本营收拢溃兵" : "大本营招募"}
          </button>
          <small>
            {nearbyBase
              ? nearbyBase.name +
                " 耐久 " +
                nearbyBase.hp +
                "/" +
                nearbyBase.cap
              : nearbyFort
                ? (nearbyFort.progress < FORT_BUILD_TICKS
                    ? "施工 " +
                      Math.floor(
                        (nearbyFort.progress * 100) / FORT_BUILD_TICKS,
                      ) +
                      "%"
                    : "已完工") +
                  " · 耐久 " +
                  nearbyFort.hp +
                  "/" +
                  FORT_HP
                : e.regroupOnly
                  ? "军费仅供收拢溃兵"
                  : !engineering
                    ? "军费仅可购粮和收拢溃兵"
                    : "全图可筑垒 · 左键拖动定向"}
          </small>
        </div>
      )
    );
  const hq = modal === "headquarters" && (
    <section className="hq-panel">
      <span className="eyebrow">军需与兵员</span>
      <h2>大本营 · {account.money.toLocaleString()} 钱</h2>
      {camps.length > 1 && !routed && !w.longMarch && (
        <label>
          招募营寨{" "}
          <select
            aria-label="招募营寨"
            value={base?.id}
            onChange={(ev) => choose(ev.target.value)}
          >
            {camps.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name} 〔{position(f.position)}〕
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="hq-condition">
        <b>{base ? "营防耐久 " + hp + " / " + HQ_HP : "大本营失守"}</b>
        <meter min="0" max={HQ_HP} value={base ? hp : 0} />
      </div>
      <p>
        每游戏小时收入 {account.income} 钱。
        {e.regroupOnly
          ? "军粮出发时一次配齐，军费仅供收拢溃兵。"
          : source
            ? "粮车仅从己方主营每 " +
              deliveryInterval(e.rations) / 60 +
              " 小时按需发车，每千人每天 " +
              e.rations.price +
              " 钱。"
            : "主营失守，收复前不能发粮。"}
      </p>
      {home && (
        <button
          onClick={() => {
            focusMap(home.position);
            setModal("");
          }}
        >
          定位大本营 〔{position(home.position)}〕
        </button>
      )}
      <h3>
        {routed
          ? "归营溃兵 " + total + " 人"
          : w.longMarch
            ? "原建制补员"
            : "大本营募兵"}
      </h3>
      {routed && (
        <p>
          组织或士气崩溃时，幸存者的 50%
          逃回主营。只能按原兵种收拢，阵亡者无法归队。
          {w.longMarch && "未收拢者留在本章。"}
        </p>
      )}
      {w.theater && !routed && (
        <p>
          {w.theater.defending ? (
            <>
              {w.theater.to}民口{" "}
              {(
                w.theater.realm.rolls.towns[w.theater.to].people -
                (w.theater.levied ?? 0)
              ).toLocaleString()}{" "}
              人 · 本战已征 {w.theater.levied ?? 0} 人 · 本季还可征{" "}
              {reserve(w, "sheng").toLocaleString()} 人。 百姓入伍均为新兵，训练
              30、经验 0。战后生还者编入驻军。
            </>
          ) : (
            <>
              尚可调入 {reserve(w, "sheng").toLocaleString()}{" "}
              人。增援从未出战的机动军调入，战损无法补回名额。
            </>
          )}
        </p>
      )}
      <div className="levy-form">
        {routed ? (
          <select
            aria-label="收拢部队"
            disabled={!returning || !base}
            value={returning?.id ?? ""}
            onChange={(ev) => {
              const a = pool.find((item) => item.id === ev.target.value)!;
              chooseReturning(a.id);
              setQuantity(
                String(
                  Math.min(
                    RECRUIT_COUNT,
                    maxRecruitCount(account.money, returneeCount(a), "routed"),
                  ),
                ),
              );
            }}
          >
            {!returning && <option value="">暂无归营溃兵</option>}
            {pool.map((a) => (
              <option value={a.id} key={a.id}>
                {a.name} · {returneeCount(a)} 人
              </option>
            ))}
          </select>
        ) : w.longMarch ? (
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
        <label>
          人数{" "}
          <input
            type="number"
            step="1"
            min="1"
            max={limit}
            value={quantity}
            aria-label={routed ? "收拢人数" : "招募人数"}
            disabled={routed && !limit}
            onChange={(ev) => setQuantity(ev.target.value)}
          />
        </label>
        <button disabled={!limit} onClick={() => setQuantity(String(limit))}>
          最多 {limit} 人
        </button>
      </div>
      <p className="levy-price">
        {!base
          ? "请先收复大本营"
          : routed && !capacity
            ? "暂无归营溃兵"
            : !routed && w.longMarch && !one
              ? "请先单选一支部队"
              : !capacity
                ? "编制已满"
                : !limit
                  ? "军费不足"
                  : !valid
                    ? "请输入 1 至 " + limit + " 的整数"
                    : (routed
                        ? "按原招募费的 5 倍收拢 · 余 "
                        : "每 10 人 3 钱，费用向上取整 · 募后余 ") +
                      (account.money - cost).toLocaleString() +
                      " 钱"}
      </p>
      <button
        className="levy-confirm"
        disabled={!valid}
        onClick={() =>
          apply(
            routed
              ? send({ op: "regroup", id: returning!.id, count })
              : w.longMarch
                ? recruit(w, "sheng", one!.id, count)
                : send({ op: "raise", type, count, site: base?.id }),
          )
        }
      >
        {routed ? "收拢" : w.longMarch ? "补员" : "招募"} {valid ? count : 0} 人
        · {valid ? cost : 0} 钱
      </button>
      <h3>{one?.name ?? "单选我军可调度"} · 后勤支援</h3>
      {one && (
        <>
          <p>
            携粮 {days(one.food)} / {days(e.rations.capacity)} · 组织{" "}
            {Math.floor(one.organization)} · 士气 {Math.floor(one.morale)} ·
            体力 {Math.ceil(one.stamina)}
          </p>
          {!routed && (
            <button onClick={() => apply(send({ op: "rally", id: one.id }))}>
              军团重整 · {COST.reorganize} 钱
            </button>
          )}
          <button
            onClick={() => {
              focusMap(one.position);
              setModal("");
            }}
          >
            定位军团
          </button>
          {!e.regroupOnly && (
            <p>
              {wagon ? shipments.length + " 车在途共" : "每车"} {personDays}{" "}
              人日，可供现员 {delivery}
              ，仅本军可领。下次发车按现员 {strength(one).toLocaleString()}{" "}
              人装载 {quote?.cargo} 人日，需 {quote?.cost} 钱。
            </p>
          )}
          <p>{!routed && "重整需有粮且脱战，"}友军送粮须在 6 格内可达。</p>
          {donors.length ? (
            donors.map((a) => (
              <button
                key={a.id}
                onClick={() =>
                  apply(send({ op: "share", id: a.id, to: one.id }))
                }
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
        {engineering && "右键地图任意位置筑垒，拖动定向。"}
        攻取敌营可接收军费和收入。{!e.regroupOnly && "粮车只从己方主营发出。"}
      </p>
    </section>
  );
  return {
    editing: editing || !!center,
    cancel,
    onPoint,
    onContext,
    supply,
    attackSite,
    headline,
    sidebar,
    mapTools,
    hq,
  };
}
