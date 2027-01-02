import { recruitGuest } from "../departments";
import { biography } from "../biographies";
import { Bag } from "./Bag";
import { useEffect, useState } from "react";
import { ChevronRight, MessageCircle } from "lucide-react";
import { PersonPortrait } from "./PersonPortrait";
import { HistoricalName, HistoricalText } from "./HistoricalName";
import { identityOf } from "./PersonalScroll";
import { backgrounds, portraits } from "./assets";
import type { CareerState, CareerPerson } from "../types";
import {
  familyAction,
  getLife,
  interactLifePerson,
  localEncounter,
  marriageCandidates,
  playEncounter,
} from "../life";
import { here } from "../journey";
import { takeDay, type Outing } from "../streets";
import { FOCUSES } from "../catalog";
import { ageLabel } from "../household";

// 过场和地图先在 window 捕获按键，内层场景再逐级返回。
export function useSceneBack(s: CareerState, back: () => void) {
  useEffect(() => {
    if (
      s.ui.panel ||
      s.expansion?.life.family.some((r) => r.alive && r.needsName)
    )
      return;
    function escape(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      event.preventDefault();
      event.stopPropagation();
      back();
    }
    document.addEventListener("keydown", escape, true);
    return () => document.removeEventListener("keydown", escape, true);
  }, [s, back]);
}

export function Scenery({ area }: { area: number }) {
  return (
    <div
      className="court-art"
      style={{
        backgroundImage:
          "url(" + portraits[area >= 4 ? "household" : "city-seasons"] + ")",
        backgroundPosition:
          (area % 2 ? "right" : "left") +
          " " +
          (area % 4 >= 2 ? "bottom" : "top"),
      }}
    />
  );
}
export function Neighbours({
  s,
  people,
  commit,
  exit,
  meet,
  backdrop = backgrounds.town,
  outskirts = false,
  initialGuest = "",
}: {
  s: CareerState;
  people: CareerPerson[];
  commit: (n: CareerState) => void;
  exit: () => void;
  outskirts?: boolean;
  initialGuest?: string;
  meet?: (id: string) => void;
  backdrop?: string;
}) {
  const meeting = localEncounter(s),
    [chosen, see] = useState(initialGuest),
    [line, setLine] = useState(initialGuest ? 0 : -1),
    [notice, tell] = useState(""),
    [page, turn] = useState(0),
    [seller, shop] = useState(""),
    [profile, view] = useState(false);
  const ordered = [...people].sort(
    (a, b) => Number(b.id === meeting?.id) - Number(a.id === meeting?.id),
  );
  const npc = ordered.find((x) => x.id === chosen);
  const story = npc && meeting?.id === npc.id ? meeting : undefined;
  const partner =
    npc &&
    marriageCandidates(s).some((c) => c.id === npc.id) &&
    getLife(s).family.filter((r) => r.alive && r.relation === "spouse").length <
      3;
  const choose = (id: string) => {
    see(id);
    view(false);
    shop("");
    setLine(-1);
    tell("");
  };
  useSceneBack(s, () => {
    if (!npc) exit();
    else if (profile) view(false);
    else if (seller) shop("");
    else if (line >= 0) setLine(-1);
    else choose("");
  });
  const act = (a: Outing) => {
    try {
      const n = s.prologue
        ? takeDay(s, a)
        : a.kind === "encounter"
          ? playEncounter(s, a.id, a.choice)
          : a.kind === "marry"
            ? familyAction(s, "marry", a.id)
            : interactLifePerson(
                s,
                npc!.id,
                a.kind === "learn" ? "learn" : "visit",
              );
      tell(n.history.at(-1)?.text ?? "已记入履历");
      commit(n);
      setLine(-1);
    } catch (e) {
      tell((e as Error).message);
    }
  };
  const size = outskirts ? 3 : 5;
  const pageCount = Math.ceil(ordered.length / size),
    currentPage = Math.min(page, Math.max(0, pageCount - 1));
  if (npc && profile)
    return (
      <CharacterSheet
        npc={{ ...npc, location: here(s).name }}
        close={() => view(false)}
      />
    );
  if (npc && line >= 0)
    return (
      <div
        className="scene-dialogue"
        style={{
          backgroundImage:
            "linear-gradient(transparent,#30211677),url(" +
            (story?.id === "person-6"
              ? portraits.archives
              : story?.id === "person-1"
                ? backgrounds.river
                : backdrop) +
            ")",
        }}
        role="dialog"
        aria-label="对话"
      >
        <div className={"face-card" + (!line ? " listening" : "")}>
          <PersonPortrait person={npc} />
          <b>
            <HistoricalName person={npc} />
          </b>
        </div>
        <article>
          <small>
            {line ? <HistoricalName person={npc} /> : s.player.name}　·　
            {here(s).name}
          </small>
          <p>
            {line
              ? (story?.line ??
                (npc.stance === "民生"
                  ? "市口的米价落了些。趁这会儿有空，我同你说说" +
                    npc.specialty +
                    "的门道。"
                  : "你问起" +
                    npc.specialty +
                    "，纸上说得再好，终究得去走一趟。"))
              : story
                ? "看你一个人忙不过来，可要我搭把手？"
                : "今日有幸相逢，近来可好？"}
          </p>
          <div className="place-actions">
            {!line ? (
              <button onClick={() => setLine(1)}>
                听下去 <ChevronRight size={15} />
              </button>
            ) : story ? (
              story.choices.map((v, i) => (
                <button
                  key={v}
                  onClick={() =>
                    act({
                      kind: "encounter",
                      id: npc.id,
                      choice: i === 0 ? 0 : 1,
                    })
                  }
                >
                  {v}
                </button>
              ))
            ) : (
              <button onClick={() => act({ kind: "greet", id: npc.id })}>
                叙旧 · 一个时段
              </button>
            )}
            <button onClick={() => setLine(-1)}>告辞</button>
          </div>
          {notice && (
            <small>
              <HistoricalText text={notice} />
            </small>
          )}
        </article>
        <div className={"face-card" + (line ? " listening" : "")}>
          <img alt="" src={identityOf(s).portrait} />
          <b>{s.player.name}</b>
        </div>
      </div>
    );
  return (
    <section className="people-nearby">
      {!npc && (
        <nav className="face-row" aria-label="附近人物">
          {ordered.length > size && (
            <button
              className="next-face prev-face"
              aria-label="左翻人物卡"
              onClick={() => turn((currentPage + pageCount - 1) % pageCount)}
            >
              ◀
            </button>
          )}
          {ordered
            .slice(currentPage * size, (currentPage + 1) * size)
            .map((v) => (
              <button
                className="face-card"
                key={v.id}
                onClick={() => choose(v.id)}
              >
                <PersonPortrait person={v} />
                <small>
                  {v.id === meeting?.id ? "相逢" : v.met ? "故交" : "路人"}
                </small>
                <b>
                  <HistoricalName person={v} />
                  <em>
                    {ageLabel(v.age)} · {v.age} 岁
                  </em>
                </b>
                <MessageCircle size={18} />
              </button>
            ))}
          {ordered.length > size && (
            <button
              className="next-face"
              aria-label="右翻人物卡"
              title={"第 " + (currentPage + 1) + " / " + pageCount + " 页"}
              onClick={() => turn((currentPage + 1) % pageCount)}
            >
              <span aria-hidden="true">▶</span>
            </button>
          )}
          {!ordered.length && (
            <button onClick={exit}>暂时无人，返回城镇</button>
          )}
        </nav>
      )}
      {npc && seller === npc.id && (
        <div role="dialog" aria-label="购买物资" className="market-bag">
          <Bag s={s} commit={commit} seller={npc} />
          <button onClick={() => shop("")}>返回</button>
        </div>
      )}
      {npc && !seller && (
        <div className="conversation">
          <div className="face-card">
            <PersonPortrait person={npc} />
            <b>
              <HistoricalName person={npc} />
            </b>
          </div>
          <nav>
            <button onClick={() => view(true)}>查看</button>
            <button onClick={() => shop(npc.id)}>购买</button>
            {!s.prologue && !!s.player.positionId && (
              <button
                onClick={() => {
                  try {
                    const n = recruitGuest(s, npc.id);
                    choose("");
                    tell(n.history.at(-1)!.text);
                    commit(n);
                  } catch (e) {
                    tell((e as Error).message);
                  }
                }}
              >
                招入衙门
              </button>
            )}
            {meet && <button onClick={() => meet(npc.id)}>共事与聘任</button>}
            <button
              onClick={() => {
                tell("");
                setLine(0);
              }}
            >
              对话
            </button>
            <button onClick={() => act({ kind: "learn", id: npc.id })}>
              请教
            </button>
            <button onClick={() => act({ kind: "greet", id: npc.id })}>
              探访
            </button>
            {partner && (
              <button onClick={() => act({ kind: "marry", id: npc.id })}>
                商议成婚
              </button>
            )}
            <button onClick={() => choose("")}>返回</button>
          </nav>
          <div>
            <small>
              {story?.title ?? npc.specialty} · {npc.personality}
            </small>
            <h3>
              <HistoricalName person={npc} />　{npc.age} 岁
            </h3>
            <p>
              好感 {npc.affection}　信任 {npc.trust}
            </p>
            <p>
              {notice ? (
                <HistoricalText text={notice} />
              ) : partner ? (
                "婚约需好感 65、信任 45 和 8 两家财。"
              ) : (
                "请教、探访或完成对话均占一个时段。"
              )}
            </p>
          </div>
        </div>
      )}
      {!npc && notice && (
        <div className="estate-caption">
          <HistoricalText text={notice} />
        </div>
      )}
    </section>
  );
}

export function CharacterSheet({
  npc,
  close,
}: {
  npc: CareerPerson;
  close: () => void;
}) {
  return (
    <div className="character-sheet" role="dialog" aria-label="人物属性">
      <div className="face-card">
        <PersonPortrait person={npc} />
      </div>
      <article>
        <small>
          {npc.location}　·　{ageLabel(npc.age)} {npc.age} 岁　·　
          {npc.personality}
        </small>
        <h2>
          <HistoricalName person={npc} />
        </h2>
        <p>
          {npc.specialty}　／　{npc.stance}
        </p>
        {FOCUSES.map((k) => (
          <label key={k.id}>
            {k.name}
            <meter min={0} max={100} value={npc.abilities[k.id]} />
            <b>{npc.abilities[k.id]}</b>
          </label>
        ))}
        <p>
          信任 {npc.trust}　好感 {npc.affection}
        </p>
        <div className="bio-box">
          <strong>人物简介</strong>
          <p>
            <HistoricalText text={biography(npc).text} />
          </p>
          <small>{biography(npc).source}</small>
        </div>
        <button onClick={close}>返回</button>
      </article>
    </div>
  );
}
type Host = {
  name: string;
  line: string;
  reply?: string;
  action?: string;
  run?: () => void;
  age?: number;
  officer?: CareerPerson;
};
export function Hosts({
  s,
  hosts,
  site,
}: {
  s: CareerState;
  hosts: Host[];
  site: string;
}) {
  const [idx, select] = useState(-1),
    [page, go] = useState(0);
  const h = hosts[idx];
  const face = (v: Host, i: number): CareerPerson =>
    v.officer
      ? {
          ...v.officer,
          location: here(s).name,
          specialty: site + " · " + v.name + " · " + v.officer.specialty,
        }
      : {
          id: /役|侍卫|校尉/.test(v.name)
            ? "guard"
            : /典史|考官|提学|引礼|县丞|主簿|通判|参议|主事|录事/.test(v.name)
              ? "examiner"
              : "host-" + i,
          name: v.name,
          age: v.age ?? (i ? 32 : 51),
          personality: i ? "直爽" : "持重",
          location: here(s).name,
          historical: false,
          prototype: "",
          trust: 30,
          affection: 20,
          positionId: null,
          availableMonth: 1,
          met: true,
          specialty: site + " · " + v.name,
          stance: i ? "尽职" : "秉公",
          abilities: i
            ? {
                learning: 38,
                administration: 51,
                leadership: 67,
                social: 47,
                insight: 62,
              }
            : {
                learning: 81,
                administration: 76,
                leadership: 54,
                social: 63,
                insight: 73,
              },
        };
  if (!h)
    return (
      <nav className="face-row" aria-label="此处人物">
        {hosts.map((v, i) => (
          <button
            key={v.name}
            className="face-card"
            onClick={() => {
              select(i);
              go(0);
            }}
          >
            <PersonPortrait person={face(v, i)} />
            <small>{v.action ? "有事" : "问候"}</small>
            <b>
              {v.name}
              {v.officer && (
                <>
                  {" "}
                  · <HistoricalName person={v.officer} />
                </>
              )}
              <em>{face(v, i).age} 岁</em>
            </b>
          </button>
        ))}
      </nav>
    );
  const npc = face(h, idx);
  if (page === 2) return <CharacterSheet npc={npc} close={() => go(0)} />;
  return (
    <Talk
      s={s}
      npc={npc}
      title={site}
      line={page === 1 ? (h.reply ?? h.line) : h.line}
    >
      {page === 0 && <button onClick={() => go(2)}>查看</button>}
      {!page && h.reply ? (
        <button onClick={() => go(1)}>对话</button>
      ) : (
        h.action && <button onClick={h.run}>{h.action}</button>
      )}
      <button onClick={() => select(-1)}>告辞</button>
    </Talk>
  );
}
export function Talk({
  s,
  npc,
  title,
  line,
  children,
  player = false,
}: {
  s: CareerState;
  npc: Pick<CareerPerson, "id" | "name"> & Partial<CareerPerson>;
  title: string;
  line: string;
  children: React.ReactNode;
  player?: boolean;
}) {
  return (
    <div className="scene-dialogue" role="dialog" aria-label={title}>
      <div className={"face-card" + (player ? " listening" : "")}>
        <PersonPortrait person={npc} />
        <b>
          <HistoricalName person={npc} />
        </b>
      </div>
      <article>
        <small>
          {player ? s.player.name : <HistoricalName person={npc} />}　／　
          {title}
        </small>
        <p key={line}>
          <HistoricalText text={line} />
        </p>
        <div className="place-actions">{children}</div>
      </article>
      <div className={"face-card" + (!player ? " listening" : "")}>
        <img src={identityOf(s).portrait} alt="" />
        <b>{s.player.name}</b>
      </div>
    </div>
  );
}
const witnesses: Record<string, [string, string, string, number]> = {
  漏雨的书摊: [
    "书贩",
    "这本书只剩最后一册了！再淋一阵，墨迹就散了。",
    "我先把袖子挽起来。你看，是先救书，还是护住棚子？",
    30,
  ],
  迟归的渡船: [
    "渡翁",
    "船上还剩两个位子，岸上却有一家三口。",
    "我看还有些天光，兴许赶得及。",
    65,
  ],
  石阶上的灯: [
    "灯匠",
    "油钱倒有了，只是桥头风大，灯笼怎么挂才稳？",
    "这几处檐角倒能借力。",
    42,
  ],
  无主的家信: [
    "茶博士",
    "失主怕是急坏了。你瞧，这半枚印可认得？",
    "只看得出是个葫芦，还有一丝药香。",
    30,
  ],
  巷口量米: [
    "米铺掌柜",
    "老人家说少了半升。伙计用了旧斗，仓里却领了新斗，哪个才准？",
    "两只斗沿都有磨痕。县里封存的官斗可还在？",
    48,
  ],
  旧桥新痕: [
    "老石匠",
    "新补的石灰又裂了。我怕是桥脚下出了事。",
    "水位刚落，倒是个察看桥墩的好时候。",
    61,
  ],
  灯市散场: [
    "巡街衙役",
    "鼓声一响，人全散了。这几个孩子只记得家门前有棵槐树。",
    "我听他们的乡音，像是南村来的。",
    32,
  ],
  新刻的碑: [
    "刻工",
    "错一个字就要重凿，碑上到底该刻哪一年？",
    "先收起凿子，咱们找旧图核对。",
    41,
  ],
  清晨涨水: [
    "船户",
    "水没过了石桩，再涨半尺就要把菜船拽翻了！",
    "上游还在落雨，得先寻个稳当的泊位。",
    45,
  ],
  茶楼新曲: [
    "说书人",
    "我这唱本只到将军出关。客人都等着他回家呢！",
    "待我听听上半折，或能帮上一把。",
    58,
  ],
  纸鸢落瓦: [
    "绣坊学徒",
    "那纸鸢是替师父送信的，线头还系着个布袋！",
    "瓦滑，别急着上屋。",
    22,
  ],
  风雪关邮: [
    "驿卒",
    "雪一封山，这几车棉衣怕是开春才能送到了。",
    "我认得关外的岔路，让我看一眼邮签。",
    34,
  ],
};
export function taleSpeaker(label: string) {
  const [name, , , age] = witnesses[label];
  return { name, id: name.includes("衙役") ? "guard" : "passer", age };
}
export function StreetTale({
  s,
  entry,
  exit,
  resolve,
}: {
  s: CareerState;
  entry: readonly string[];
  exit: () => void;
  resolve: (n: 0 | 1) => void;
}) {
  const [step, go] = useState(0),
    [choice, pick] = useState<0 | 1>();
  const [, first, reply] = witnesses[entry[0]],
    rice = entry[0] === "巷口量米";
  const bg = /水|船|桥|灯$/.test(entry[0])
    ? backgrounds.river
    : /书|碑/.test(entry[0])
      ? portraits.archives
      : entry[0] === "风雪关邮"
        ? portraits.watchfire
        : backgrounds.town;
  return (
    <section
      className="tale-stage"
      style={{ backgroundImage: "url(" + bg + ")" }}
    >
      {rice && <Scenery area={6} />}
      <Talk
        s={s}
        npc={taleSpeaker(entry[0])}
        player={step === 1}
        title={entry[0]}
        line={
          choice !== undefined
            ? rice
              ? choice
                ? "劳烦你先把两车米分开，等官斗一到，少的逐户补足。"
                : "官斗一校，旧斗果然小了半升！我这就按名册给街坊补粮。"
              : entry[choice + 4]
            : [first, reply, entry[1]][step]
        }
      >
        {choice !== undefined ? (
          <button onClick={() => resolve(choice)}>办妥此事 · 一个时段</button>
        ) : step < 2 ? (
          <button onClick={() => go(step + 1)}>
            {step ? "听下去" : "上前询问"}
          </button>
        ) : (
          ([0, 1] as const).map((n) => (
            <button key={n} onClick={() => pick(n)}>
              {entry[2 + n]} ·{" "}
              {n
                ? "家财 +5"
                : s.prologue?.path === "martial"
                  ? "统率 +2"
                  : "洞察 +2"}
            </button>
          ))
        )}
        <button onClick={exit}>告辞</button>
      </Talk>
    </section>
  );
}
