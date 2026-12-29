import { FormationPicker } from "./FormationPicker";
import { arrangeFormations } from "../systems/formations";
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
import { createTraining, defaultDays, type Victory } from "../systems/training";
import scenarios from "../../data/scenarios.json";
import "./trainingSetup.css";

import { MapPreview, MapStudio } from "./MapStudio";
import { makeMap } from "../systems/map";
import { loadMaps, storeMaps } from "../systems/customMaps";
import type { Recruitment } from "../systems/economy";
import { RecruitmentRules } from "./TrainingFunds";
const boards = scenarios.map((s) => makeMap(s.id));
const features = ["淝水 · 争渡淮南", "井陉 · 背水出奇", "官渡 · 迂回袭粮"];

export function TrainingLobby({
  multiplayer = false,
  onEnter,
  onBack,
}: {
  multiplayer?: boolean;
  onEnter: (w: World) => void;
  onBack?: () => void;
}) {
  const [number, chooseCount] = useState<number | null>(null);
  const [failure, setFailure] = useState("");
  function enter(w: World) {
    if (multiplayer && number !== null) {
      try {
        for (const side of ["sheng", "shuo"] as const)
          arrangeFormations(w, side, number);
      } catch (error) {
        setFailure((error as Error).message);
        return;
      }
    }
    onEnter(w);
  }
  const [march, setMarch] = useState(false);
  const [difficulty, setDifficulty] = useState<World["difficulty"]>("normal");
  const [mapSize, setMapSize] = useState(256);
  const [victory, setVictory] = useState<Victory>("capture");
  const [recruitment, setRecruitment] = useState<Recruitment>("standard");
  const [limits, setLimits] = useState<Record<Victory, string>>({
    capture: String(defaultDays.capture),
    defend: String(defaultDays.defend),
    annihilate: String(defaultDays.annihilate),
  });
  const days = Number(limits[victory]);
  const validDays = Number.isInteger(days) && days >= 1 && days <= 365;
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
          {march ? "返回剧本选择" : multiplayer ? "返回联机大厅" : "返回训练营"}
        </button>
      )}
      {march ? (
        <LongMarchLobby onEnter={onEnter} />
      ) : (
        <>
          <header>
            <h2>{multiplayer ? "创建房间" : "选择剧本"}</h2>
            <p>
              {multiplayer
                ? "选择剧本与战场后生成六位房间码。双方同兵力、同军费，分别部署。"
                : "普通训练为独立对局。选定地图后，可配置双方军团与军费。"}
            </p>
          </header>
          <div className="training-rules">
            <label>
              胜利方式
              <select
                aria-label="胜利方式"
                value={victory}
                onChange={(e) => setVictory(e.target.value as Victory)}
              >
                <option value="capture">
                  {multiplayer ? "攻占 · 先夺对方主营" : "攻占 · 限时夺城"}
                </option>
                <option value="defend">
                  {multiplayer ? "死守 · 房主守，客方攻" : "死守 · 坚守据点"}
                </option>
                <option value="annihilate">全歼 · 歼灭敌军</option>
              </select>
            </label>
            <label>
              {validDays ? "战役时限（天）" : "请输入 1 至 365 整日"}
              <input
                type="number"
                aria-label="战役时限"
                aria-invalid={!validDays}
                min={1}
                max={365}
                step={1}
                value={limits[victory]}
                onChange={(e) =>
                  setLimits({ ...limits, [victory]: e.target.value })
                }
              />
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
            {multiplayer ? (
              <div className="duel-rules">
                固定 2× · 60 秒部署<small>双方确认可提前开战</small>
              </div>
            ) : (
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
            )}
          </div>
          {multiplayer && (
            <>
              <div className="versus-count">
                双方同额
                <FormationPicker
                  label="双方军团数量"
                  count={number}
                  onChange={(n) => {
                    chooseCount(n);
                    setFailure("");
                  }}
                />
                <button
                  type="button"
                  onClick={() => {
                    chooseCount(null);
                    setFailure("");
                  }}
                >
                  按剧本编制
                </button>
                <small>
                  {number === null
                    ? "沿用各地图原编制"
                    : "双方同步调整，兵力总数不变"}
                </small>
                {failure && <span role="alert">{failure}</span>}
              </div>
              <RecruitmentRules mode={recruitment} onChange={setRecruitment} />
            </>
          )}
          <div className="training-maps">
            {scenarios.map((s, i) => {
              return (
                <button
                  key={s.id}
                  disabled={!validDays}
                  aria-label={s.name}
                  onClick={() =>
                    enter(
                      createTraining(
                        s.id,
                        victory,
                        mapSize,
                        difficulty,
                        undefined,
                        days,
                        recruitment,
                      ),
                    )
                  }
                >
                  <div className={"terrain-art " + s.id}>
                    <MapPreview map={boards[i]} />
                  </div>
                  <h3>{s.name}</h3>
                  <span>
                    {features[i]}
                    <br />
                    {multiplayer ? "双方各" : "初始各"} {number ?? s.armyCount}{" "}
                    支军团
                  </span>
                  <b>
                    {multiplayer ? "创建房间" : "进入军营"}{" "}
                    <ChevronRight size={18} />
                  </b>
                </button>
              );
            })}
            {maps.map((map, i) => (
              <div className="user-board" key={map.customName}>
                <button
                  disabled={!validDays}
                  aria-label={map.customName}
                  onClick={() =>
                    enter(
                      createTraining(
                        "linchuan",
                        victory,
                        mapSize,
                        difficulty,
                        map,
                        days,
                        recruitment,
                      ),
                    )
                  }
                >
                  <MapPreview map={map} />
                  <h3>{map.customName}</h3>
                  <span>
                    自绘战场 · {multiplayer ? "双方各" : "初始各"} {number ?? 6}{" "}
                    支军团
                  </span>
                  <b>
                    {multiplayer ? "创建房间" : "进入军营"}{" "}
                    <ChevronRight size={18} />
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
          {!multiplayer && (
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
          )}
        </>
      )}
    </div>
  );
}
