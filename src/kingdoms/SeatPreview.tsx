import { useEffect, useRef } from "react";
import { Map as MapIcon, X } from "lucide-react";
import { mapArtwork } from "../rendering/art";
import { siteArtwork } from "../rendering/sites";
import { cities, states } from "./atlas";
import type { Realm } from "./realm";
import { seatMap, terrainBook } from "./seatMap";
import { headcount, output } from "./register";
import "./seatPreview.css";

export function SeatPreview({
  r,
  town,
  onClose,
  select,
}: {
  r: Realm;
  town: string;
  onClose: () => void;
  select: (city: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null),
    board = useRef<HTMLCanvasElement>(null);
  const side = r.owner[town],
    defense = side === r.player,
    t = r.rolls.towns[town];
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  useEffect(() => {
    const canvas = board.current!,
      ctx = canvas.getContext("2d")!;
    const map = seatMap(town, defense),
      paper = mapArtwork(map);
    ctx.drawImage(paper, 0, 0, canvas.width, canvas.height);
    for (const f of map.facilities) {
      const x = f.position.x * 6,
        y = f.position.y * 6;
      ctx.drawImage(siteArtwork(f.type), x - 48, y - 52, 96, 72);
      ctx.font = "bold 30px KaiTi,serif";
      ctx.textAlign = "center";
      ctx.fillStyle = f.owner === "sheng" ? "#1b4740" : "#7b301c";
      const title = f.name;
      const width = ctx.measureText(title).width + 32;
      ctx.fillRect(x - width / 2, y + 17, width, 42);
      ctx.fillStyle = "#fff3d2";
      ctx.fillText(title, x, y + 48);
    }
  }, [town, defense]);
  return (
    <dialog
      ref={dialog}
      className="seat-preview"
      aria-label="城邑地形"
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section>
        <canvas
          ref={board}
          width="1536"
          height="1536"
          aria-label={town + "攻守图"}
        />
        <aside>
          <button
            className="close-seat"
            aria-label="关闭地形图"
            onClick={onClose}
          >
            <X />
          </button>
          <span>
            <MapIcon size={18} />　{states[side].title} ·{" "}
            {defense ? "守城" : "攻城"}图
          </span>
          <h2>{town}</h2>
          <h3>{terrainBook[town][0]}</h3>
          <label>
            查阅城邑
            <select
              aria-label="查阅城邑"
              value={town}
              onChange={(e) => select(e.target.value)}
            >
              {cities.map((c) => (
                <option key={c.name} value={c.name}>
                  {states[r.owner[c.name]].name} · {c.name}
                </option>
              ))}
            </select>
          </label>
          <dl>
            {[
              ["在籍民口", t.people.toLocaleString()],
              ["守军", headcount(t.guard).toLocaleString() + " 人"],
              ["城防", r.walls[town] + " 级"],
              ["每季税入", output(r, town) + " 金"],
            ].map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          <p>
            {defense
              ? "我军守西城，敌军从东面进攻。"
              : "我军西侧扎营，向东攻城。"}
            三关初归守方。沿黄褐色军道行进，河流需经桥渡。
          </p>
          <small>
            按城址周边高程推演，守城视角东西翻转。古河道、关口与军道为示意。
          </small>
          <button className="seat-back" onClick={onClose}>
            返回天下图
          </button>
        </aside>
      </section>
    </dialog>
  );
}
