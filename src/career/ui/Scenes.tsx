import { useState } from "react";
import {
  ChevronRight,
  House,
  MessageCircle,
  X,
  Heart,
  BookOpen,
  Users,
  MapPin,
  Feather,
  Gift,
  Shield,
  ArrowLeft,
} from "lucide-react";
import { PersonPortrait } from "./PersonPortrait";
import { identityOf } from "./PersonalScroll";
import { backgrounds, portraits } from "./assets";
import type { CareerState, CareerPerson } from "../types";
import {
  familyAction,
  lifeLocation,
  getLife,
  interactLifePerson,
  localEncounter,
  marriageCandidates,
  playEncounter,
  storySpouse,
} from "../life";
import { here, seasonDate, finishPhase } from "../journey";
import { takeDay, type Outing } from "../streets";
type SceneProps = {
  s: CareerState;
  commit: (n: CareerState) => void;
  exit: () => void;
  open: (n: string) => void;
};
export function Scenery({ area }: { area: number }) {
  return (
    <div
      className="court-art"
      style={{
        backgroundImage: "url(" + portraits["city-seasons"] + ")",
        backgroundPosition:
          (area % 2 ? "right" : "left") + " " + (area >= 2 ? "bottom" : "top"),
      }}
    />
  );
}
export function Estate({ s, commit, exit, open }: SceneProps) {
  const [room, walk] = useState<"自宅" | "后院" | "卧房">("自宅"),
    [chosen, see] = useState(""),
    [note, say] = useState("");
  const life = getLife(s),
    relatives = life.family.filter((r) => r.alive);
  const family = relatives.filter((r) =>
    room === "卧房"
      ? r.relation === "spouse"
      : room === "后院"
        ? ["child", "spouse"].includes(r.relation)
        : true,
  );
  const who =
    family.find((r) => r.id === chosen) ??
    (room === "卧房" ? family[0] : undefined);
  const face = (id: string) => {
    const r = relatives.find((v) => v.id === id)!;
    const npc = s.people.find((v) => v.id === r.adultPersonId);
    return npc ? (
      <PersonPortrait person={npc} />
    ) : (
      <img
        alt=""
        src={
          portraits[
            r.relation === "father"
              ? "ordinary-elder"
              : r.relation === "mother"
                ? "ordinary-scholar"
                : "ordinary-clerk"
          ]
        }
      />
    );
  };
  const title = {
    father: "父亲",
    mother: "母亲",
    spouse: "妻子",
    child: "子女",
  };
  const act = (kind: "visit" | "care" | "plan-child" | "leave") => {
    try {
      const n = familyAction(s, kind, who?.id);
      if (n.prologue) {
        n.prologue.feedback = n.history.at(-1)!.text;
        finishPhase(n, true);
      }
      say(n.history.at(-1)!.text);
      commit(n);
    } catch (e) {
      say((e as Error).message);
    }
  };
  const move = (r: typeof room) => {
    walk(r);
    see("");
    say("");
  };
  const distant = !!who && who.location !== lifeLocation(s);
  const away = s.prologue
    ? s.prologue.path === "martial" ||
      here(s).id !== "county-" + s.prologue.calendar.home
    : distant;
  return (
    <section className="residence">
      {room === "卧房" ? (
        <div
          className="room-ink"
          style={{ backgroundImage: "url(" + backgrounds.home + ")" }}
        />
      ) : (
        <Scenery area={room === "自宅" ? 0 : 1} />
      )}
      <div className="estate-ribbon">
        <small>
          {s.player.name}　·　{room === "自宅" ? "一门灯火" : "庭深人静"}
        </small>
        <h2>{room}</h2>
      </div>
      <nav className="districts" aria-label="宅中去处">
        <button onClick={() => move("自宅")} aria-pressed={room === "自宅"}>
          <House />
          自宅
        </button>
        <button onClick={() => move("后院")} aria-pressed={room === "后院"}>
          <Feather />
          后院
        </button>
        {room !== "自宅" && (
          <button onClick={() => move("卧房")} aria-pressed={room === "卧房"}>
            <Heart />
            卧房
          </button>
        )}
        <button onClick={() => open(s.prologue ? "relatives" : "family")}>
          <Users />
          {s.prologue ? "家中名册" : "家书与亲属"}
        </button>
        {!s.prologue && (
          <button onClick={() => open("record")}>
            <BookOpen />
            纪年手卷
          </button>
        )}
        <button onClick={exit}>
          <ArrowLeft />
          回城
        </button>
      </nav>
      {!who && (
        <div className="estate-caption">
          {room === "自宅"
            ? away
              ? "在外奔波，见字如面。点亲人寄出家书。"
              : "家里饭菜正热。点下方亲人说说话。"
            : room === "后院"
              ? "穿过月洞门就是卧房，家眷在这里小憩。"
              : "尚未成家。出门访友，在相逢故事中结识有缘人。"}
        </div>
      )}
      {who && (
        <section className="relative-detail">
          <div className="relative-art">{face(who.id)}</div>
          <article>
            <small>
              {title[who.relation]}　／　{seasonDate(s)}
            </small>
            <h2>{who.name}</h2>
            <p>
              {who.age} 岁　·　亲情 {who.affection}　·　健康{" "}
              {Math.round(who.health)}
            </p>
            <p>
              {who.relation === "spouse"
                ? life.pregnancyDue
                  ? "家中正在准备迎接新生儿。"
                  : "灯下话家常，近日可有什么新鲜事？"
                : who.relation === "child"
                  ? "今日的功课做完了，一起到院子里走走吧。"
                  : "出门在外，记得添衣，累了就歇会儿。"}
            </p>
            <div className="place-actions">
              <button onClick={() => act("visit")}>
                {away
                  ? distant
                    ? "寄家书 · 4 两"
                    : "寄家书"
                  : who.relation === "spouse"
                    ? "灯下谈心"
                    : "陪伴"}
              </button>
              <button onClick={() => act("care")}>请医 · 5 两</button>
              {who.relation === "spouse" && (
                <>
                  {!s.prologue && (
                    <button onClick={() => act("leave")}>
                      <Gift size={15} />
                      请假探亲 · 8 两
                    </button>
                  )}
                  {!s.prologue && storySpouse(s) && (
                    <button
                      disabled={!!life.pregnancyDue}
                      onClick={() => act("plan-child")}
                    >
                      商议添丁 · 6 两
                    </button>
                  )}
                </>
              )}
            </div>
            <small role="status">{note || "每次相处占一个时段"}</small>
          </article>
          <button
            className="close-card"
            aria-label="合上家书"
            onClick={() => move(room === "卧房" ? "后院" : room)}
          >
            <X />
          </button>
        </section>
      )}
      <nav className="face-row" aria-label="亲人">
        {family.map((r) => (
          <button
            key={r.id}
            className="face-card"
            aria-pressed={who?.id === r.id}
            onClick={() => {
              see(r.id);
              say("");
            }}
          >
            {face(r.id)}
            <small>{title[r.relation]}</small>
            <b>{r.name}</b>
          </button>
        ))}
      </nav>
    </section>
  );
}
export function Neighbours({
  s,
  people,
  commit,
  exit,
  outskirts = false,
}: {
  s: CareerState;
  people: CareerPerson[];
  commit: (n: CareerState) => void;
  exit: () => void;
  outskirts?: boolean;
}) {
  const meeting = localEncounter(s),
    [chosen, see] = useState(""),
    [line, setLine] = useState(-1),
    [notice, tell] = useState(""),
    [page, turn] = useState(0);
  const ordered = [...people].sort(
    (a, b) => Number(b.id === meeting?.id) - Number(a.id === meeting?.id),
  );
  const npc = ordered.find((x) => x.id === chosen);
  const story = npc && meeting?.id === npc.id ? meeting : undefined;
  const partner =
    npc &&
    marriageCandidates(s).some((c) => c.id === npc.id) &&
    !getLife(s).family.some((r) => r.alive && r.relation === "spouse");
  const choose = (id: string) => {
    see(id);
    setLine(-1);
    tell("");
  };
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
  if (npc && line >= 0)
    return (
      <div className="scene-dialogue" role="dialog" aria-label="对话">
        <div className={"face-card" + (!line ? " listening" : "")}>
          <PersonPortrait person={npc} />
          <b>{npc.name}</b>
        </div>
        <article>
          <small>
            {line ? npc.name : s.player.name}　·　{here(s).name}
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
          {notice && <small>{notice}</small>}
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
          {ordered.slice(page * size, page * size + size).map((v) => (
            <button
              className="face-card"
              key={v.id}
              onClick={() => choose(v.id)}
            >
              <PersonPortrait person={v} />
              <small>
                {v.id === meeting?.id ? "相逢" : v.met ? "故交" : "路人"}
              </small>
              <b>{v.name}</b>
              <MessageCircle size={18} />
            </button>
          ))}
          {ordered.length > size && (
            <button
              className="next-face"
              onClick={() =>
                turn((page + 1) % Math.ceil(ordered.length / size))
              }
            >
              换一批
            </button>
          )}
          {!ordered.length && (
            <button onClick={exit}>暂时无人，返回城镇</button>
          )}
        </nav>
      )}
      {npc && (
        <div className="conversation">
          <div className="face-card">
            <PersonPortrait person={npc} />
            <b>{npc.name}</b>
          </div>
          <nav>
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
            <h3>{npc.name}</h3>
            <p>
              好感 {npc.affection}　信任 {npc.trust}
            </p>
            <p>
              {notice ||
                (partner
                  ? "婚约需好感 65、信任 45 和 8 两家财。"
                  : "请教、探访或完成对话均占一个时段。")}
            </p>
          </div>
        </div>
      )}
      {!npc && notice && <div className="estate-caption">{notice}</div>}
    </section>
  );
}
