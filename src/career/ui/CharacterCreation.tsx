import { useState } from "react";
import { ArrowLeft, ArrowRight, BookOpen } from "lucide-react";
import { BACKGROUNDS, FOCUSES } from "../catalog";
import type {
  Ability,
  Background,
  CreateCareerOptions,
  Gender,
} from "../types";
import { backgrounds, portraits } from "./assets";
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
    [gender, setGender] = useState<Gender>("male"),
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
      <div className="career-creation-intro">
        <small>山河兵略 / 自由模式</small>
        <h1>
          {path === "civil" ? "十年寒窗" : "一骑出关"}
          <br />
          <em>半生山河</em>
        </h1>
        <p>
          {path === "civil" ? (
            <>
              布衣赴试，执笔答天下。
              <br />
              进士授正七品，一甲授从六品。
            </>
          ) : (
            <>
              从军为卒，亲身破敌。
              <br />
              雁门十二战，立功拜将掌兵符。
            </>
          )}
        </p>
        <span>架空王朝 · 大晟 / 单代人生 / 离线游玩</span>
      </div>
      <img
        className="career-creation-portrait"
        src={portraits[path === "civil" ? "xiao-he" : "huo-qubing"]}
        alt=""
      />
      <form
        className="career-create-form"
        onSubmit={(e) => {
          e.preventDefault();
          onCreate({ name, gender, background, focus }, path);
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
              <small>{k === "civil" ? "读书 · 策问" : "护粮 · 突阵"}</small>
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
        <fieldset>
          <legend>性别</legend>
          <div className="career-segment">
            {(["male", "female"] as const).map((v) => (
              <button
                key={v}
                type="button"
                aria-pressed={gender === v}
                onClick={() => setGender(v)}
              >
                {v === "male" ? "男" : "女"}
              </button>
            ))}
          </div>
        </fieldset>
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
          {path === "civil" ? "赴县应试" : "投身行伍"} <ArrowRight size={18} />
        </button>
        <button type="button" className="career-load-entry" onClick={onLoad}>
          <BookOpen size={16} /> 读取生涯卷宗
        </button>
        <small className="career-form-note">
          {path === "civil"
            ? "不限时 · 候考快进 · 保留功名"
            : "键鼠皆可 · 随时暂停 · 败后可重试"}
        </small>
      </form>
    </main>
  );
}
