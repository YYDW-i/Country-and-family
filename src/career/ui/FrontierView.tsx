import {
  campDay,
  dispatch,
  roster,
  unit,
  orders,
  regiments,
  chores,
  stories,
} from "../campLife";
import { lands } from "../journey";
import { useState } from "react";
import { useLayoutEffect, useRef } from "react";
import {
  Crosshair,
  Footprints,
  Shield,
  Swords,
  Flag,
  ArrowRight,
  Plus,
} from "lucide-react";
import type { Props } from "./OriginView";
import { prepare, appoint, concludePatrol, type Soldier } from "../origins";
import {
  traces,
  missions,
  rankOf,
  ranks,
  letters,
  drills,
  chapters,
  type Point,
} from "../frontier";
import { fight, ended, blocked, dist, type Skirmish } from "../skirmish";
import { FieldArt, FieldUnits, Radar, viewport } from "./FieldArt";

export function Barracks({
  p,
  practice,
  ...props
}: Props & { p: Soldier; practice: boolean }) {
  const [daily, showDaily] = useState(!practice);
  const { state: s, change } = props,
    i = rankOf(p.stage),
    m = missions[p.stage],
    letter = letters[i],
    chosen = p.choices[i],
    free = p.stage - p.drills.reduce((n, a) => n + a, 0);
  if (p.battle) return <Arena {...props} battle={p.battle} stage={p.stage} />;
  return (
    <section className="garrison">
      <div className="camp-letter">
        <div className="proclaim">
          {lands[p.camp.post][4]}营　／　行伍第 {p.camp.day} 时段　·　
          {m ? "第" + "一二三四"[i] + "章　" + chapters[i] : "军 功 告 成"}
        </div>
        <h1>{m ? m.name : "拜将受印"}</h1>
        {m && (
          <div className="march-seal">
            <b>{dispatch(p.camp, p.stage)}</b>
            <p>{orders[p.stage]}</p>
          </div>
        )}
        {p.feedback && <p className="camp-news">{p.feedback}</p>}
        {m ? (
          <>
            <div className="camp-quote">
              <b>{m.voice}</b>
              <p>「{m.line}」</p>
            </div>
            {chosen === undefined ? (
              <div className="letter-picks">
                <p>{letter.prompt}</p>
                {letter.options.map((a, j) => (
                  <button
                    key={a}
                    onClick={() => change(prepare(s, "choice", j), "同袍之约")}
                  >
                    {a}
                    <span>{letter.effect[j]}</span>
                  </button>
                ))}
              </div>
            ) : (
              <>
                <p className="march-goal">
                  <Flag size={18} />
                  {m.place}　·　{m.guide}
                </p>
                <div className="march-buttons">
                  <button
                    className="edict-go"
                    onClick={() => change(prepare(s, "start"), m.name)}
                  >
                    披甲出战 <ArrowRight size={19} />
                  </button>
                  <button
                    className="toggle-hard"
                    aria-pressed={p.hard}
                    onClick={() => change(prepare(s, "hard"))}
                  >
                    {p.hard ? "鏖战 · 强敌" : "常规 · 边军"} ⇄
                  </button>
                </div>
                <small>
                  {p.hard
                    ? "敌军血厚、步快、出手更早"
                    : "可切换至鏖战，随时存档续战"}
                </small>
              </>
            )}
          </>
        ) : (
          <>
            <p>
              自今授你从八品队官，领守隘营六百人。布阵调兵，粮草募练，皆托付于你。
            </p>
            <button
              className="edict-go"
              onClick={() => change(appoint(s), "拜将受印")}
            >
              接掌兵符 <ArrowRight size={20} />
            </button>
          </>
        )}
      </div>
      <section className="camp-drills">
        <div>
          <b>{ranks[i]}</b>　军功 {s.player.militaryMerit}　·　合斩 {p.kills}
          　·　统率 {s.player.abilities.leadership}
          <div className="march-path">
            {missions.map((q, j) => (
              <i
                key={q.name}
                title={q.name}
                data-status={
                  p.stage === j ? "active" : p.stage > j ? "done" : ""
                }
              />
            ))}
          </div>
          {m ? (
            <span>
              第 {p.stage + 1} / {missions.length} 战　再胜 {3 - (p.stage % 3)}{" "}
              战升
              {ranks[i + 1]}
            </span>
          ) : (
            "四章完结　·　雁门烽火息"
          )}
        </div>
        {m && (
          <>
            <div className="squad-info">
              {regiments[unit(p.camp.post)].join(" · ")}
              <br />
              {i ? "麾下" : "同袍"}　{roster(p.stage).join("、")}　·　情谊{" "}
              {p.camp.bond}
            </div>
            <div className="barrack-tabs">
              <button aria-pressed={daily} onClick={() => showDaily(true)}>
                营中日常
              </button>
              <button aria-pressed={!daily} onClick={() => showDaily(false)}>
                习武 {free ? " · " + free + " 点" : ""}
              </button>
            </div>
            {daily && <CampDiary {...props} p={p} />}
          </>
        )}
        {m && !daily && (
          <section>
            <b>习武</b>　
            {free
              ? "可修习 " + free + " 重"
              : p.stage === missions.length - 1
                ? "已备决战"
                : "下一战可得一点"}
            <div className="drill-bank">
              {drills.map((q, j) => {
                const Icon = [Swords, Shield, Crosshair, Footprints][j];
                return (
                  <button
                    key={q.name}
                    disabled={!free || p.drills[j] >= 3}
                    onClick={() => change(prepare(s, "drill", j), "营中习武")}
                  >
                    <Icon size={22} />
                    <span>
                      {q.name}　{"◆".repeat(p.drills[j])}
                      {"◇".repeat(3 - p.drills[j])}
                    </span>
                    <small>{q.desc}</small>
                    {free > 0 && p.drills[j] < 3 && <Plus size={17} />}
                  </button>
                );
              })}
            </div>
          </section>
        )}
        {(!!p.camp.tales.length || !!p.choices.length) && (
          <details>
            <summary>
              军中纪事　·　物证 {p.traces.length} / 12　·　营事{" "}
              {p.camp.tales.length} / 12
            </summary>
            {p.camp.tales.map((choice, k) => (
              <p key={"t" + k}>
                {stories[k][0]} · {stories[k][2 + choice]}　
                {choice ? "补给已领" : stories[k][4]}
              </p>
            ))}
            {p.choices.map((c, k) => (
              <p key={k}>
                {letters[k].options[c]}　·　{letters[k].effect[c]}
              </p>
            ))}
            {p.traces.map((k) => (
              <p key={"trace" + k}>
                {traces[k][2]}　·　{traces[k][3]}
              </p>
            ))}
          </details>
        )}
      </section>
    </section>
  );
}
function CampDiary({ p, state: s, change }: Props & { p: Soldier }) {
  const camp = p.camp,
    tale = camp.tales.length <= p.stage ? stories[camp.tales.length] : null;
  const [aim, setAim] = useState(false),
    [hit, result] = useState("");
  const arrow = useRef<HTMLDivElement>(null);
  const act = (i: number) => {
    change(campDay(s, i), "营中一日");
    result("");
    setAim(false);
  };
  if (aim)
    return (
      <div className="camp-actions archery">
        <b>辕门试射</b>
        <p>金针掠过红心时放箭。命中得四支箭，未中可以再试。</p>
        <div className="bow-range">
          <div ref={arrow} />
        </div>
        <button
          onClick={() => {
            const r = arrow.current!.getBoundingClientRect(),
              parent = arrow.current!.parentElement!.getBoundingClientRect();
            if (
              Math.abs(
                r.left + r.width / 2 - (parent.left + parent.width / 2),
              ) <
              parent.width * 0.135
            )
              act(0);
            else result("偏了些，稳住，再来。");
          }}
        >
          放箭
        </button>{" "}
        <button onClick={() => setAim(false)}>收弓</button>
        <p role="status">{hit}</p>
      </div>
    );
  return (
    <div className="camp-actions">
      {tale ? (
        <>
          <b>{tale[0]}</b>
          <p>{tale[1]}</p>
          <div className="story-choice">
            <button onClick={() => act(3)}>
              {tale[2]}
              <small>同袍情谊 +1</small>
            </button>
            <button disabled={camp.kit[1]} onClick={() => act(4)}>
              {tale[3]}
              <small>{camp.kit[1] ? "已有补给" : "下战体力 +18"}</small>
            </button>
          </div>
        </>
      ) : (
        <p>
          {camp.tales.length === 12
            ? "十二桩小事已记入军中纪事。"
            : "营中暂安。待下战回营，再听听同袍的心事。"}
        </p>
      )}
      <div className="chores">
        {chores.map(([label, desc], j) => (
          <button
            key={label}
            disabled={camp.kit[j]}
            onClick={() => (j === 0 ? setAim(true) : act(j))}
          >
            {label}
            <small>{camp.kit[j] ? "已备" : desc}</small>
          </button>
        ))}
      </div>
      <div className="camp-day-end">
        <small>每事一个时段，出战在回营时结算。</small>
        <button onClick={() => act(5)}>营中闲逛</button>
      </div>
    </div>
  );
}
function Arena({
  state: s,
  open,
  change,
  battle: b,
  stage,
}: Props & { battle: Skirmish; stage: number }) {
  const dest = useRef<Point | undefined>(undefined);
  const keys = useRef(new Set<string>()),
    taps = useRef(new Set<string>()),
    live = useRef({ s, change, open });
  const done = ended(b);
  useLayoutEffect(() => {
    live.current = { s, change, open };
  });
  useLayoutEffect(() => {
    if (s.ui.panel || done) return;
    const held = keys.current;
    const key = (e: KeyboardEvent) => {
      if (
        e.ctrlKey ||
        e.metaKey ||
        ![
          "KeyJ",
          "KeyQ",
          "KeyK",
          "KeyL",
          "Space",
          "KeyA",
          "KeyW",
          "KeyD",
          "KeyS",
          "ArrowLeft",
          "ArrowRight",
          "ArrowUp",
          "ArrowDown",
        ].includes(e.code)
      )
        return;
      e.preventDefault();
      if (e.type === "keydown") {
        if (e.code === "KeyQ" && e.repeat) return;
        held.add(e.code);
        taps.current.add(e.code);
      } else held.delete(e.code);
    };
    const blur = () => {
      held.clear();
      live.current.open("menu");
    };
    const has = (...k: string[]) =>
      Number(k.some((v) => held.has(v) || taps.current.has(v)));
    const timer = window.setInterval(() => {
      const { s: state, change: send } = live.current;
      const p = state.prologue;
      if (p?.path !== "martial" || !p.battle || state.ui.panel) return;
      const battle = structuredClone(p.battle);
      if (
        has(
          "KeyW",
          "KeyA",
          "KeyS",
          "KeyD",
          "ArrowRight",
          "ArrowUp",
          "ArrowLeft",
          "ArrowDown",
        ) ||
        (dest.current && dist(battle, dest.current) < 4)
      )
        dest.current = undefined;
      fight(battle, {
        switchOrder: taps.current.has("KeyQ"),
        target: dest.current,
        shoot: !!has("KeyL"),
        dx: has("KeyD", "ArrowRight") - has("KeyA", "ArrowLeft"),
        dy: has("KeyS", "ArrowDown") - has("KeyW", "ArrowUp"),
        strike: !!has("KeyJ"),
        guard: !!has("KeyK"),
        dash: !!has("Space"),
      });
      taps.current.clear();
      send({ ...state, prologue: { ...p, battle } });
    }, 1000 / 30);
    window.addEventListener("keydown", key);
    window.addEventListener("keyup", key);
    window.addEventListener("blur", blur);
    return () => {
      clearInterval(timer);
      held.clear();
      taps.current.clear();
      window.removeEventListener("keydown", key);
      window.removeEventListener("keyup", key);
      window.removeEventListener("blur", blur);
    };
  }, [s.ui.panel, done]);
  const p = s.prologue;

  if (p?.path !== "martial") return null;
  const m = missions[stage],
    v = viewport(b),
    left = b.enemies.filter((e) => e.hp).length;
  const hint = b.volley
    ? "火矢落点！离开橙圈或闪避"
    : m.goal === "rescue" && b.point && dist(b, b.ward) > 100
      ? "放慢脚步，护送伤兵"
      : m.goal === "escort" && dist(b, b.ward) > 224
        ? "粮车停下了，回到车旁"
        : left
          ? "击退守敌 " + left + " 人"
          : "靠近金旗，完成目标";
  return (
    <section className="wilds">
      <div className="field-heading">
        <div>
          <b>{m.name}</b>　{b.point + 1} / {m.points.length}　{p.hard && "鏖战"}
          <div>{m.guide}</div>
        </div>
        <div>
          <strong>{hint}</strong>
          {!!b.capacity && (
            <span>
              　守护 {b.durability} / {b.capacity}
            </span>
          )}
          <div className="my-health">
            体力　 <meter min={0} max={b.maxHp} value={b.hp} /> {b.hp} /{" "}
            {b.maxHp}
          </div>
        </div>
        <Radar b={b} />
      </div>
      <div className="wilds-map">
        <svg
          viewBox={[v.x, v.y, 1024, 488].join(" ")}
          aria-label="战场，点击地面移动"
          onPointerDown={(e) => {
            const matrix = e.currentTarget.getScreenCTM();
            if (!matrix || done) return;
            const a = new DOMPoint(e.clientX, e.clientY).matrixTransform(
              matrix.inverse(),
            );
            if (!blocked(stage, a.x, a.y)) dest.current = { x: a.x, y: a.y };
          }}
        >
          <FieldArt stage={stage} />
          <FieldUnits b={b} target={dest.current} />
        </svg>
        <div className="patrol-list">
          {b.party.map((v, j) => (
            <span key={j}>
              {roster(p.stage)[j]} <b>{v.hp ? v.hp + " / " + v.max : "负伤"}</b>
            </span>
          ))}
        </div>
        {b.noticeTime > 0 && <div className="hit-text">{b.notice}</div>}
        {done && (
          <div className="field-result">
            <small>
              {m.name}　·　亲斩 {b.kills - b.assists}　·　同袍斩敌 {b.assists}
            </small>
            <h2>
              {b.won
                ? stage % 3 === 2
                  ? "擢升" + ranks[rankOf(stage + 1)]
                  : "得胜回营"
                : !b.hp
                  ? "力竭负伤"
                  : "守护失利"}
            </h2>
            <p>
              {b.won
                ? m.end
                : !b.hp
                  ? "见红圈时按 K 招架，或向侧方闪开。"
                  : "赶回白色标记旁，优先击退围攻目标的敌军。"}
            </p>
            {b.won && b.found && (
              <p>
                拾得{traces[b.stage][2]}　·　{traces[b.stage][3]}
              </p>
            )}
            <button
              className="edict-go"
              onClick={() =>
                change(concludePatrol(s), b.won ? "得胜回营" : "伤愈归队")
              }
            >
              {b.won ? "回营复命" : "回营休整"} <ArrowRight size={18} />
            </button>
          </div>
        )}
      </div>
      <div className="field-foot">
        <span>点地 / WASD 移动　·　青菱补给</span>
        {b.party.length > 1 && (
          <button
            title="突击扩大接敌距离，护卫优先保护粮车或伤兵"
            disabled={done}
            onClick={() => taps.current.add("KeyQ")}
          >
            <kbd>Q</kbd>
            {b.order}
          </button>
        )}
        {(
          [
            ["KeyJ", "J", "出刀", b.slash],
            ["KeyK", "K", "格挡", b.shield],
            ["KeyL", "L", "引弓 ×" + b.arrows, b.bow],
            ["Space", "空格", "闪避", b.evade],
          ] as const
        ).map(([code, key, label, wait]) => (
          <button
            key={code}
            disabled={done}
            data-cool={!!wait}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              keys.current.add(code);
              taps.current.add(code);
            }}
            onLostPointerCapture={() => keys.current.delete(code)}
            onClick={(e) => {
              if (!e.detail) taps.current.add(code);
            }}
          >
            <kbd>{key}</kbd>
            {label}
          </button>
        ))}
      </div>
    </section>
  );
}
