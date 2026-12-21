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

export function Barracks({ p, ...props }: Props & { p: Soldier }) {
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
          雁 门 军　·　
          {m ? "第" + "一二三四"[i] + "章　" + chapters[i] : "军 功 告 成"}
        </div>
        <h1>{m ? m.name : "拜将受印"}</h1>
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
          <b>{ranks[i]}</b>　军功 {s.player.militaryMerit}　·　斩敌 {p.kills}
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
        {!!p.choices.length && (
          <details>
            <summary>军中纪事　·　物证 {p.traces.length} / 12</summary>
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
        {b.noticeTime > 0 && <div className="hit-text">{b.notice}</div>}
        {done && (
          <div className="field-result">
            <small>
              {m.name}　·　斩敌 {b.kills}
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
        <span>点地 / WASD 移动　·　青菱为物证与补给</span>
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
