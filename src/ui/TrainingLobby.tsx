import { useState } from "react";
import {
  ArrowLeft,
  Pencil,
  Trash2,
  MapPinned,
  ChevronRight,
  Flag,
} from "lucide-react";
import type { GameMap, World } from "../core/types";
import { LongMarchLobby } from "../history/LongMarch";
import { createTraining, type Victory } from "../systems/training";
import scenarios from "../../data/scenarios.json";
import "./trainingSetup.css";

import { MapPreview, MapStudio } from "./MapStudio";
import { makeMap } from "../systems/map";
import { loadMaps, storeMaps } from "../systems/customMaps";
const boards = scenarios.map((s) => makeMap(s.id));
const features = [
  "临水双渡 · 河谷争桥",
  "苍梧双隘 · 林间守关",
  "十字驿道 · 高地迂回",
];

export function TrainingLobby({
  onEnter,
  onBack,
}: {
  onEnter: (w: World) => void;
  onBack?: () => void;
}) {
  const [march, setMarch] = useState(false);
  const [difficulty, setDifficulty] = useState<World["difficulty"]>("normal");
  const [mapSize, setMapSize] = useState(256);
  const [victory, setVictory] = useState<Victory>("capture");
  const [maps, setMaps] = useState(loadMaps),
    [editing, setEditing] = useState<number | null>(null);
  if (editing !== null)
    return (
      <div className="training-lobby">
        <MapStudio
          initial={maps[editing]}
          onExit={() => setEditing(null)}
          onSave={(m) => {
            if (
              maps.some(
                (old, i) => i !== editing && old.customName === m.customName,
              ) ||
              scenarios.some((s) => s.name === m.customName)
            )
              throw Error("地图名称重复，请换一个名字");
            const next = [...maps];
            next[editing] = m;
            storeMaps(next);
            setMaps(next);
            setEditing(null);
          }}
        />
      </div>
    );
  return (
    <div className="training-lobby">
      {(march || onBack) && (
        <button
          className="frame-back"
          onClick={march ? () => setMarch(false) : onBack}
        >
          <ArrowLeft size={18} />
          {march ? "返回剧本选择" : "返回训练营"}
        </button>
      )}
      {march ? (
        <LongMarchLobby onEnter={onEnter} />
      ) : (
        <>
          <header>
            <h2>选择剧本</h2>
            <p>普通训练为独立对局。选定地图后，可配置双方军团与军费。</p>
          </header>
          <div className="training-rules">
            <label>
              胜利方式
              <select
                aria-label="胜利方式"
                value={victory}
                onChange={(e) => setVictory(e.target.value as Victory)}
              >
                <option value="capture">攻占 · 14 日内夺城</option>
                <option value="defend">死守 · 坚守 10 日</option>
                <option value="annihilate">全歼 · 30 日内歼灭敌军</option>
              </select>
            </label>
            <label>
              战场规模
              <select
                aria-label="战场规模"
                value={mapSize}
                onChange={(e) => setMapSize(Number(e.target.value))}
              >
                <option value={256}>256 × 256 · 大型</option>
                <option value={128}>128 × 128 · 标准</option>
              </select>
            </label>
            <label>
              战役难度
              <select
                aria-label="战役难度"
                value={difficulty}
                onChange={(e) =>
                  setDifficulty(e.target.value as World["difficulty"])
                }
              >
                <option value="easy">初阵 · 从容筹谋</option>
                <option value="normal">争锋 · 势均力敌</option>
                <option value="hard">名将 · 步步为营</option>
              </select>
            </label>
          </div>
          <div className="training-maps">
            {scenarios.map((s, i) => {
              return (
                <button
                  key={s.id}
                  aria-label={s.name}
                  onClick={() =>
                    onEnter(createTraining(s.id, victory, mapSize, difficulty))
                  }
                >
                  <MapPreview map={boards[i]} />
                  <h3>{s.name}</h3>
                  <span>
                    {features[i]}
                    <br />
                    双方各 {s.armyCount} 支军团
                  </span>
                  <b>
                    进入军营 <ChevronRight size={18} />
                  </b>
                </button>
              );
            })}
            {maps.map((map, i) => (
              <div className="user-board" key={map.customName}>
                <button
                  aria-label={map.customName}
                  onClick={() =>
                    onEnter(
                      createTraining(
                        "linchuan",
                        victory,
                        mapSize,
                        difficulty,
                        map,
                      ),
                    )
                  }
                >
                  <MapPreview map={map} />
                  <h3>{map.customName}</h3>
                  <span>自绘战场 · 双方各 6 支军团</span>
                  <b>
                    进入军营 <ChevronRight size={18} />
                  </b>
                </button>
                <footer>
                  <button onClick={() => setEditing(i)}>
                    <Pencil size={15} />
                    编辑
                  </button>
                  <button
                    onClick={() => {
                      if (
                        window.confirm(
                          "删除自绘地图「" +
                            map.customName +
                            "」？已有战役存档仍会保留。",
                        )
                      ) {
                        const next = maps.filter((_, j) => i !== j);
                        storeMaps(next);
                        setMaps(next);
                      }
                    }}
                  >
                    <Trash2 size={15} />
                    删除
                  </button>
                </footer>
              </div>
            ))}
          </div>
          <button className="new-board" onClick={() => setEditing(maps.length)}>
            <MapPinned size={22} />
            自定义地图 <span>绘制新战场 · 保存在此设备</span>
          </button>
          <button
            className="training-story"
            aria-label="红军长征 · 大地图历史战役"
            onClick={() => setMarch(true)}
          >
            <Flag size={36} strokeWidth={1.4} />
            <h3>红军长征</h3>
            <span>
              特殊剧本 · 13 章连续剧情
              <br />
              384 × 384 史实地图 · 保留建制与战损
            </span>
            <b>
              查看路线 <ChevronRight size={18} />
            </b>
          </button>
        </>
      )}
    </div>
  );
}
