import { useState } from "react";
import {
  ArrowLeft,
  Castle,
  ChevronRight,
  Flag,
  Mountain,
  Waves,
} from "lucide-react";
import type { World } from "../core/types";
import { LongMarchLobby } from "../history/LongMarch";
import { createTraining, type Victory } from "../systems/training";
import scenarios from "../../data/scenarios.json";
import "./trainingSetup.css";

const symbols = [Waves, Mountain, Castle];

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
              const Icon = symbols[i];
              return (
                <button
                  key={s.id}
                  aria-label={s.name}
                  onClick={() =>
                    onEnter(createTraining(s.id, victory, mapSize, difficulty))
                  }
                >
                  <Icon size={46} strokeWidth={1.25} />
                  <h3>{s.name}</h3>
                  <span>
                    {s.region} · 双方各 {s.armyCount} 支军团
                  </span>
                  <b>
                    进入军营 <ChevronRight size={18} />
                  </b>
                </button>
              );
            })}
          </div>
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
