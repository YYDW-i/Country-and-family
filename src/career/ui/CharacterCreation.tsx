import { useState } from "react";
import { ArrowLeft, ArrowRight, BookOpen } from "lucide-react";
import { BACKGROUNDS, FOCUSES } from "../catalog";
import type { Ability, Background, CreateCareerOptions } from "../types";
import { lands, homeDefault } from "../journey";
import { MingAtlas } from "./MingAtlas";
import { backgrounds } from "./assets";
import type { Origin } from "../origins";

export function CharacterCreation({
  onCreate,
  onLoad,
  onExit,
}: {
  onCreate: (options: CreateCareerOptions, path: Origin["path"]) => void;
  onLoad: () => void;
  onExit: () => void;
}) {
  const [name, setName] = useState("沈知行"),
    [path, setPath] = useState<Origin["path"]>("civil"),
    [home, setHome] = useState(homeDefault),
    [post, setPost] = useState(3),
    [pickingPost, setPickingPost] = useState(false),
    [background, setBackground] = useState<Background>("scholar"),
    [focus, setFocus] = useState<Ability>("administration");
  return (
    <main
      className={"career career-creation first-scroll " + path}
      style={{
        backgroundImage: `url(${path === "civil" ? backgrounds.town : backgrounds.camp})`,
      }}
    >
      <button className="career-return" onClick={onExit}>
        <ArrowLeft size={17} /> 返回主菜单
      </button>
      <MingAtlas
        index={pickingPost ? post : home}
        pick={pickingPost ? setPost : setHome}
        home={home}
        military={pickingPost}
      />
      <form
        className="career-create-form"
        onSubmit={(e) => {
          e.preventDefault();
          onCreate(
            { name, gender: "male", background, focus, home, post },
            path,
          );
        }}
      >
        <small>生涯第一卷</small>
        <h2>择一路启程</h2>
        <div className="origin-choices">
          {(["civil", "martial"] as const).map((k) => (
            <button
              type="button"
              key={k}
              aria-pressed={path === k}
              onClick={() => {
                if (k !== path) {
                  setPath(k);
                  setPickingPost(k === "martial");
                  setFocus(k === "martial" ? "leadership" : "administration");
                  setBackground(k === "martial" ? "soldier" : "scholar");
                }
              }}
              style={{
                backgroundImage:
                  "linear-gradient(90deg,#112b29ee,#112b2966),url(" +
                  (k === "civil" ? backgrounds.court : backgrounds.camp) +
                  ")",
              }}
            >
              {k === "civil" ? "科举" : "从军"}
              <small>{k === "civil" ? "游学 · 赶考" : "护粮 · 突阵"}</small>
            </button>
          ))}
        </div>
        <label>
          姓名
          <input
            aria-label="姓名"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            maxLength={12}
          />
        </label>
        <div className="atlas-tabs">
          <button
            type="button"
            aria-pressed={!pickingPost}
            onClick={() => setPickingPost(false)}
          >
            籍贯　{lands[home][0]}
          </button>
          {path === "martial" && (
            <button
              type="button"
              aria-pressed={pickingPost}
              onClick={() => setPickingPost(true)}
            >
              投军　{lands[post][4]}营
            </button>
          )}
        </div>
        <label>
          出身
          <select
            value={background}
            onChange={(e) => setBackground(e.target.value as Background)}
          >
            {BACKGROUNDS.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} · {b.description}
              </option>
            ))}
          </select>
        </label>
        <fieldset>
          <legend>初始倾向</legend>
          <div className="career-segment career-focus">
            {FOCUSES.map((f) => (
              <button
                key={f.id}
                type="button"
                aria-pressed={focus === f.id}
                onClick={() => setFocus(f.id)}
              >
                {f.name}
              </button>
            ))}
          </div>
        </fieldset>
        <button className="career-primary" type="submit">
          {path === "civil" ? "入城游学" : "投身行伍"} <ArrowRight size={18} />
        </button>
        <button type="button" className="career-load-entry" onClick={onLoad}>
          <BookOpen size={16} /> 读取生涯卷宗
        </button>
        <small className="career-form-note">
          {path === "civil"
            ? "点击舆图选籍贯 · 依期赶考 · 保留功名"
            : "点击舆图选营地 · 各营奉调驰援雁门"}
        </small>
      </form>
    </main>
  );
}
