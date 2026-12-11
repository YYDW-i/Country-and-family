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

export function CharacterCreation({
  onCreate,
  onLoad,
  onExit,
}: {
  onCreate: (options: CreateCareerOptions) => void;
  onLoad: () => void;
  onExit: () => void;
}) {
  const [name, setName] = useState("沈知行"),
    [gender, setGender] = useState<Gender>("male"),
    [background, setBackground] = useState<Background>("scholar"),
    [focus, setFocus] = useState<Ability>("administration");
  return (
    <main
      className="career career-creation"
      style={{ backgroundImage: `url(${backgrounds.town})` }}
    >
      <button className="career-return" onClick={onExit}>
        <ArrowLeft size={17} /> 返回主菜单
      </button>
      <div className="career-creation-intro">
        <small>山河兵略 / 自由模式</small>
        <h1>
          一纸任书
          <br />
          <em>半生山河</em>
        </h1>
        <p>
          自从九品入仕，在一方水土间
          <br />
          理案牍、识故人，写下自己的生涯。
        </p>
        <span>架空王朝 · 大晟 / 单代人生 / 离线游玩</span>
      </div>
      <img
        className="career-creation-portrait"
        src={portraits["xiao-he"]}
        alt="持卷的文官立绘"
      />
      <form
        className="career-create-form"
        onSubmit={(e) => {
          e.preventDefault();
          onCreate({ name, gender, background, focus });
        }}
      >
        <small>生涯第一卷</small>
        <h2>初入仕途</h2>
        <p>
          年方二十，授临川县署书办。
          <br />
          品秩是资格，任书才是权责。
        </p>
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
          入仕大晟 <ArrowRight size={18} />
        </button>
        <button type="button" className="career-load-entry" onClick={onLoad}>
          <BookOpen size={16} /> 读取生涯卷宗
        </button>
        <small className="career-form-note">
          每月三次行动 · 主动推进月份 · 随时存档
        </small>
      </form>
    </main>
  );
}
