import { useState, type ComponentProps } from "react";
import {
  Heart,
  ArrowLeft,
  Feather,
  BookOpen,
  Users,
  Baby,
  X,
  BedDouble,
  Utensils,
} from "lucide-react";
import { recover } from "../vitality";
import { kinship, nameChild } from "../household";
import type { CareerState } from "../types";
import { getLife, familyAction, type FamilyAction } from "../life";
import { finishPhase, here } from "../journey";
import { Neighbours, Scenery, useSceneBack } from "./Scenes";
import { backgrounds } from "./assets";
import {
  RelativePortrait,
  FamilyRegister,
  type Register,
} from "./FamilyRegister";
import { HistoricalName, HistoricalText } from "./HistoricalName";
import "./house.css";

type Room = "自宅" | "后院" | "卧房" | "童安居";
type PlaceProps = { s: CareerState; commit: (n: CareerState) => void };

export function Estate({
  s,
  commit,
  exit,
  open,
}: PlaceProps & {
  exit: () => void;
  open: (k: string) => void;
}) {
  const [room, walk] = useState<Room>("自宅"),
    [list, show] = useState<Register>(),
    [id, select] = useState(""),
    [note, say] = useState("");
  const relatives = getLife(s).family.filter((r) => {
    if (!r.alive) return false;
    if (room === "卧房") return r.relation === "spouse";
    if (room === "童安居")
      return r.relation === "child" && (!list || kinship(r) === list);
    return room === "自宅" && ["father", "mother"].includes(r.relation);
  });
  const who =
    relatives.find((r) => r.id === id) ?? (list ? relatives[0] : undefined);
  function choose(next = "") {
    select(next);
    say("");
  }
  function move(next: Room) {
    show(undefined);
    walk(next);
    choose();
  }
  function back() {
    if (list) move(room);
    else if (who) choose();
    else if (room === "自宅") exit();
    else move(room === "后院" ? "自宅" : "后院");
  }
  useSceneBack(s, back);

  function act(k: FamilyAction) {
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
      if (k === "divorce") select("");
      commit(n);
    } catch (e) {
      say((e as Error).message);
    }
  }
  if (list)
    return (
      <FamilyRegister
        s={s}
        list={list}
        members={relatives}
        who={who}
        choose={choose}
        note={note}
        say={say}
        act={act}
        close={back}
      />
    );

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
          <button onClick={() => show("妻妾")}>
            <Heart />
            妻妾名册
          </button>
        )}
        {room === "童安居" &&
          (["儿子", "女儿"] as const).map((t) => (
            <button key={t} onClick={() => show(t)}>
              <Baby />
              {t}列表
            </button>
          ))}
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
      {!who && (
        <div className="estate-caption">
          {room === "自宅"
            ? "桂香入户，家人正在等你。"
            : room === "后院"
              ? "月洞门旁是卧房，东厢的童安居留给孩子们。"
              : room === "卧房"
                ? relatives.length
                  ? "翻开妻妾名册，听听她的近况。"
                  : "尚未成家。到街市、郊外或客栈结识有缘人。"
                : relatives.length
                  ? "看看孩子们近来可好。"
                  : "摇篮还空着，孩子出生后便住在这里。"}
        </div>
      )}
      {who && (
        <section className="relative-detail">
          <div className="relative-art">
            <RelativePortrait s={s} relative={who} />
          </div>
          <article>
            <small>
              {kinship(who)}　／　{who.age} 岁　·　亲情 {who.affection}　·　健康{" "}
              {Math.round(who.health)}
            </small>
            <h2>
              <HistoricalName name={who.name} />
            </h2>
            <p>「路上冷，晚饭留下吃吧。」</p>
            <div className="place-actions">
              <button onClick={() => act("visit")}>陪伴</button>
              <button onClick={() => act("care")}>请医 · 5 两</button>
            </div>
            <small role="status">
              {note ? <HistoricalText text={note} /> : "每次相处占一个时段。"}
            </small>
          </article>
          <button className="close-card" aria-label="合上家书" onClick={back}>
            <X />
          </button>
        </section>
      )}
      {room !== "卧房" && (
        <nav className="face-row" aria-label="亲人">
          {relatives.map((r) => (
            <button
              key={r.id}
              className="face-card"
              aria-pressed={r.id === id}
              onClick={() => {
                if (r.relation === "child")
                  show(kinship(r) === "儿子" ? "儿子" : "女儿");
                choose(r.id);
              }}
            >
              <RelativePortrait s={s} relative={r} />
              <small>{kinship(r)}</small>
              <b>
                <HistoricalName name={r.name} />
              </b>
            </button>
          ))}
        </nav>
      )}
    </section>
  );
}

function Stay({ s, commit, home }: PlaceProps & { home?: boolean }) {
  const [hint, note] = useState("");
  return (
    <>
      {(home
        ? (["休息一会", "睡一整天"] as const)
        : (["用餐", "住店"] as const)
      ).map((key, i) => {
        const action = home ? key : key + " · " + (i ? 6 : 2) + " 两";
        const effect = i ? "体力 +90，健康 +25" : "体力 +25，健康 +7";
        const duration = i ? "次月清晨" : "一个时段";
        return (
          <button
            key={key}
            aria-label={action}
            title={effect + " · " + duration}
            onClick={() => {
              try {
                commit(recover(s, key));
                note("");
              } catch (e) {
                note((e as Error).message);
              }
            }}
          >
            {home ? (
              action
            ) : (
              <>
                <span>
                  {i ? <BedDouble /> : <Utensils />}
                  {action}
                </span>
                <small>{effect}</small>
                <small>{duration}</small>
              </>
            )}
          </button>
        );
      })}
      {hint && <p role="alert">{hint}</p>}
    </>
  );
}

export function Inn(props: ComponentProps<typeof Neighbours>) {
  return (
    <>
      <div className="estate-ribbon">
        <small>{here(props.s).name}　／　远来是客</small>
        <h2>归雁客栈</h2>
      </div>
      <nav className="districts inn-rail" aria-label="客栈服务">
        <Stay s={props.s} commit={props.commit} />
        <button onClick={props.exit}>
          <ArrowLeft />
          回城
        </button>
      </nav>
      <Neighbours {...props} backdrop={backgrounds.inn} />
    </>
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
