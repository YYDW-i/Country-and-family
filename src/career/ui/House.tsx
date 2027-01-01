import { recover } from "../vitality";
import { kinship, nameChild } from "../household";
import { useState } from "react";
import type { CareerState } from "../types";
import { getLife, familyAction } from "../life";
import { dueFor, familyChance } from "../household";
import { finishPhase, displayMonth, worldMonth } from "../journey";
import { PersonPortrait } from "./PersonPortrait";
import { Scenery } from "./Scenes";
import {
  Heart,
  ArrowLeft,
  Feather,
  BookOpen,
  Users,
  Baby,
  X,
} from "lucide-react";
type Room = "自宅" | "后院" | "卧房" | "童安居";
export function Estate({
  s,
  commit,
  exit,
  open,
}: {
  s: CareerState;
  commit: (n: CareerState) => void;
  exit: () => void;
  open: (k: string) => void;
}) {
  const [list, show] = useState("");
  const [room, walk] = useState<Room>("自宅"),
    [id, choose] = useState(""),
    [note, say] = useState("");
  const life = getLife(s),
    spouses = life.family.filter((r) => r.relation === "spouse" && r.alive);
  const relative = life.family.filter(
    (r) =>
      r.alive &&
      (room === "卧房"
        ? r.relation === "spouse"
        : room === "童安居"
          ? r.relation === "child"
          : room === "自宅"
            ? ["father", "mother"].includes(r.relation)
            : false),
  );
  const who = relative.find((r) => r.id === id),
    mate = who?.relation === "spouse",
    pending = dueFor(s, id);
  const title = (r: (typeof relative)[number]) =>
    r.relation === "spouse"
      ? spouses[0]?.id === r.id
        ? "妻"
        : "妾"
      : kinship(r);
  const face = (r: (typeof relative)[number]) => (
    <PersonPortrait
      person={s.people.find((x) => x.id === r.adultPersonId) ?? r}
    />
  );
  const move = (next: Room) => {
    show("");
    walk(next);
    choose("");
    say("");
  };
  const children = life.family.filter(
    (r) =>
      r.relation === "child" &&
      r.alive &&
      (!r.motherId ? spouses[0]?.id === id : r.motherId === id),
  );
  const npc = s.people.find((x) => x.id === who?.adultPersonId);
  function act(k: Parameters<typeof familyAction>[1]) {
    if (!who) return;
    if (
      k === "divorce" &&
      !window.confirm("与" + who.name + "和离？孩子仍住在童安居。")
    )
      return;
    try {
      const n = familyAction(s, k, who.id);
      const text = n.history.at(-1)!.text;
      if (n.prologue) {
        n.prologue.feedback = text;
        finishPhase(n, true);
      }
      say(text);
      if (k === "divorce") choose("");
      commit(n);
    } catch (e) {
      say((e as Error).message);
    }
  }
  return (
    <section className="residence">
      <Scenery
        key={room}
        area={
          room === "自宅" ? 0 : room === "后院" ? 1 : room === "卧房" ? 5 : 4
        }
      />
      <div className="estate-ribbon">
        <small>{s.player.name} · 庭中岁月</small>
        <h2>{room}</h2>
      </div>
      <nav className="districts house-rail" aria-label="宅中去处">
        {room === "卧房" && (
          <button
            onClick={() => {
              show(list ? "" : "妻妾");
              choose(list ? "" : (spouses[0]?.id ?? ""));
            }}
          >
            <Heart />
            妻妾名册
          </button>
        )}
        {room === "童安居" &&
          ["儿子", "女儿"].map((t) => (
            <button
              key={t}
              onClick={() => {
                show(t);
                choose("");
              }}
            >
              <Baby />
              {t}列表
            </button>
          ))}
        {room === "卧房" && list && (
          <div className="mate-list">
            <strong>在册 {spouses.length} 人</strong>
            {spouses.map((r) => (
              <button
                key={r.id}
                aria-pressed={r.id === id}
                onClick={() => {
                  choose(r.id);
                  say("");
                }}
              >
                {title(r)} · {r.name} {r.age}岁
              </button>
            ))}
          </div>
        )}
        {room !== "后院" && (
          <button onClick={() => move("后院")}>
            <Feather />
            后院
          </button>
        )}
        {room === "后院" && (
          <>
            <button onClick={() => move("卧房")}>
              <Heart />
              卧房
            </button>
            <button onClick={() => move("童安居")}>
              <Baby />
              童安居
            </button>
            <button onClick={() => move("自宅")}>
              <ArrowLeft />
              前院
            </button>
          </>
        )}
        {room === "自宅" && (
          <>
            <Stay s={s} commit={commit} home />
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
          </>
        )}
        <button onClick={exit}>
          <ArrowLeft />
          回城
        </button>
      </nav>
      {room === "童安居" && list && !who && (
        <section className="child-book">
          <h2>{list}列表</h2>
          {relative.filter((r) => kinship(r) === list).length === 0 && (
            <p>尚无记录</p>
          )}
          {relative
            .filter((r) => kinship(r) === list)
            .map((r) => (
              <button key={r.id} onClick={() => choose(r.id)}>
                {r.name}　{r.age} 岁　健康 {Math.round(r.health)}　亲情{" "}
                {r.affection}　受教 {r.educationMonths} 月
              </button>
            ))}
        </section>
      )}
      {!who && !list && (
        <div className="estate-caption">
          {note ||
            (room === "自宅"
              ? "桂香入户，家人正在等你。"
              : room === "后院"
                ? "月洞门旁是卧房，东厢的童安居留给孩子们。"
                : room === "卧房"
                  ? relative.length
                    ? "从右边名册选一人，听听她的近况。"
                    : "尚未成家。到街市或郊外结识有缘人。"
                  : relative.length
                    ? "看看孩子们近来可好。"
                    : "摇篮还空着，孩子出生后便住在这里。")}
        </div>
      )}
      {who && (
        <section className={"relative-detail" + (mate ? " spouse-detail" : "")}>
          <div className="relative-art">{face(who)}</div>
          <article>
            <small>
              {title(who)}　／　{who.age} 岁　·　亲情 {who.affection}　·　健康{" "}
              {Math.round(who.health)}
            </small>
            <h2>{who.name}</h2>
            {mate ? (
              <>
                <p>
                  性情 {npc?.personality ?? "温和"}　·　子女 {children.length}
                  　·　
                  {pending
                    ? "有孕，预计" +
                      displayMonth(
                        worldMonth(s) + Math.max(0, pending - s.month),
                      ) +
                      "临盆"
                    : "未有身孕"}
                </p>
                <p>「院里的桂花开了。今日陪我走一走，可好？」</p>
              </>
            ) : who.relation === "child" ? (
              <p>
                {who.age < 3
                  ? "摇篮轻轻地晃，孩子听见你的脚步，睁开了眼睛。"
                  : "「今天的功课做好了，一起出去玩吧！」"}
                　{who.education ? "已修习 " + who.educationMonths + " 月" : ""}
              </p>
            ) : (
              <p>「路上冷，晚饭留下吃吧。」</p>
            )}
            <div className="place-actions">
              {mate ? (
                <>
                  <button disabled={!s.ap} onClick={() => act("plan-child")}>
                    花前月下
                  </button>
                  <button onClick={() => act("outing")}>陪伴游玩</button>
                  <button
                    onClick={() =>
                      say(
                        children
                          .map((r) => r.name + " · " + r.age + "岁")
                          .join("、") || "膝下尚无子女。",
                      )
                    }
                  >
                    子女
                  </button>
                  <button onClick={() => act("divorce")}>和离</button>
                </>
              ) : (
                <button onClick={() => act("visit")}>陪伴</button>
              )}
              <button onClick={() => act("care")}>请医 · 5 两</button>
              {who.relation === "child" &&
                who.age < 18 &&
                (["literature", "military", "commerce"] as const).map(
                  (k, i) => (
                    <button key={k} onClick={() => act(k)}>
                      {["文读", "习武", "经商"][i]} · 3 两
                    </button>
                  ),
                )}
            </div>
            <small role="status">
              {note ||
                (mate
                  ? (pending
                      ? "安心相伴，产期不变。"
                      : "花前月下 · 有喜几率 " +
                        familyChance(s, who.age) +
                        "%。") + "相伴一时段，不花银。游园 2 两。"
                  : "每次相处占一个时段。")}
            </small>
          </article>
          <button
            className="close-card"
            aria-label="合上家书"
            onClick={() => {
              choose("");
              say("");
            }}
          >
            <X />
          </button>
        </section>
      )}
      {room !== "卧房" && !list && (
        <nav className="face-row" aria-label="亲人">
          {relative.map((r) => (
            <button
              key={r.id}
              className="face-card"
              aria-pressed={r.id === id}
              onClick={() => {
                choose(r.id);
                say("");
              }}
            >
              {face(r)}
              <small>{title(r)}</small>
              <b>{r.name}</b>
            </button>
          ))}
        </nav>
      )}
    </section>
  );
}

type PlaceProps = { s: CareerState; commit: (n: CareerState) => void };
function Stay({ s, commit, home }: PlaceProps & { home?: boolean }) {
  const [hint, note] = useState("");
  return (
    <>
      {(home
        ? (["休息一会", "睡一整天"] as const)
        : (["用餐", "住店"] as const)
      ).map((key, i) => (
        <button
          title={
            i ? "体力 +90、健康 +25，直接换月" : "体力 +25、健康 +7，用一时段"
          }
          key={key}
          onClick={() => {
            try {
              commit(recover(s, key));
              note("");
            } catch (e) {
              note((e as Error).message);
            }
          }}
        >
          {key}
          {home ? "" : " · " + (i ? 6 : 2) + " 两"}
        </button>
      ))}
      {hint && <p role="alert">{hint}</p>}
    </>
  );
}
export function Inn(props: PlaceProps) {
  return (
    <section className="inn-stay">
      <Scenery area={5} />
      <article>
        <small>客舍　／　远来是客</small>
        <h2>归雁客栈</h2>
        <p>一份热饭，歇一时段。体力 +25，健康 +7。</p>
        <p>上房留宿，醒来即为下月。体力 +90，健康 +25。</p>
        <Stay {...props} />
      </article>
    </section>
  );
}
export function NamingDialog({ s, commit }: PlaceProps) {
  const baby = s.expansion?.life.family.find((r) => r.needsName && r.alive),
    [msg, say] = useState("");
  if (!baby) return null;
  return (
    <section className="baby-name" role="dialog" aria-label="为孩子取名">
      <form
        key={baby.id}
        onSubmit={(e) => {
          e.preventDefault();
          try {
            commit(
              nameChild(
                s,
                baby.id,
                String(new FormData(e.currentTarget).get("name") ?? ""),
              ),
            );
            say("");
          } catch (ex) {
            say((ex as Error).message);
          }
        }}
      >
        <small>家谱　／　新添一笔</small>
        <h2>为{kinship(baby)}取名</h2>
        <p>愿阿儿安康。请写下名字，连姓一至八字。</p>
        <input
          aria-label="孩子姓名"
          name="name"
          required
          autoFocus
          maxLength={8}
          defaultValue={baby.name}
          onFocus={(e) => e.target.select()}
        />
        <button type="submit">写入家谱</button>
        <p role="alert">{msg}</p>
      </form>
    </section>
  );
}
