import { useMemo, useState } from "react";
import {
  BookOpen,
  Download,
  FileUp,
  FolderOpen,
  PenLine,
  Trash2,
  Scroll,
} from "lucide-react";
import { strength } from "../core/world";
import { timeLabel } from "./timeLabel";
import "./battleArchives.css";
import type { World } from "../core/types";
import {
  listSlots,
  saveSlot,
  loadSlot,
  deleteSlot,
} from "../persistence/slots";
import { serialize, deserialize } from "../persistence/save";
import { allScenarios as scenarios } from "../history/catalog";
import { campaignName } from "../kingdoms/realm";
function summary(w: World) {
  const roster = w.armies.filter((a) => a.factionId === "sheng" && strength(a));
  const soldiers = roster.reduce((n, a) => n + strength(a), 0);
  return {
    title:
      campaignName(w) ??
      w.map.customName ??
      scenarios.find((c) => c.id === w.scenarioId)?.name ??
      w.scenarioId,
    phase: {
      camp: "战前整备",
      deployment: "部署",
      battle: "交战",
      report: "战报",
    }[w.phase],
    time: timeLabel(w.tick),
    troops: `${roster.length} 军　${soldiers.toLocaleString("zh-CN")} 人`,
  };
}

function directory() {
  try {
    const slots = listSlots().map(({ id, data, date, name }) => {
      try {
        return { id, date, name, info: summary(deserialize(data)) };
      } catch {
        return { id, date, name, info: null };
      }
    });
    return { slots, error: "" };
  } catch (e) {
    return {
      slots: [],
      error: e instanceof Error ? e.message : "无法读取存档目录",
    };
  }
}

export function SaveManager({
  world,
  onLoad,
  onMessage,
  readOnly = false,
  onSaved,
}: {
  world?: World;
  onLoad: (w: World) => void;
  onMessage: (s: string) => void;
  readOnly?: boolean;
  onSaved?: () => void;
}) {
  const [revision, setRevision] = useState(0);
  const { slots, error } = useMemo(directory, [revision]);
  const [pending, confirm] = useState<{
    id: number;
    action: "删除" | "覆盖";
  }>();
  const current = world && !readOnly ? summary(world) : null;
  const attempt = (fn: () => void) => {
    try {
      fn();
      confirm(undefined);
      setRevision((n) => n + 1);
    } catch (e) {
      onMessage(e instanceof Error ? e.message : "存档操作失败");
    }
  };
  const download = () => {
    if (!world || readOnly) return;
    if (window.shanheDesktop) {
      void window.shanheDesktop
        .exportSave(serialize(world))
        .then((ok) => onMessage(ok ? "已导出战役卷宗" : "已取消导出"))
        .catch((e) => onMessage(String(e)));
      return;
    }
    const url = URL.createObjectURL(
      new Blob([serialize(world)], { type: "application/json" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = `山河兵略-${world.scenarioId}-第${Math.floor((world.tick + 360) / 1440) + 1}日.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const save = (id: number) => {
    if (!world || readOnly) return;
    attempt(() => {
      saveSlot(id, world);
      onMessage("战役已保存至本地");
      onSaved?.();
    });
  };
  const restore = (text: string) => attempt(() => onLoad(deserialize(text)));
  return (
    <section className="battle-archives" aria-label="战役存档">
      <aside>
        <div className="archive-heading">
          <span>兵部</span>
          <h2>战役存档</h2>
        </div>
        <div className="current-battle">
          <small>{current ? "当前战局" : "战场训练营"}</small>
          <h3>{current ? current.title : "续接战局"}</h3>
          <p>{current ? current.time : "选一卷旧档，重返战场。"}</p>
          {onSaved && <p>保存后返回主菜单</p>}
        </div>
      </aside>
      <section className="battle-folios">
        <header>
          <h3>本地卷宗</h3>
          <span>{error ? "目录异常" : `已存 ${slots.length} / 3`}</span>
        </header>
        {error ? (
          <p role="alert">{error}</p>
        ) : (
          <div className="save-slots">
            {[1, 2, 3].map((id) => {
              const slot = slots.find((s) => s.id === id);
              const info = slot?.info;
              return (
                <div key={id} className={slot ? "filled" : "blank"}>
                  <span className="volume-no" aria-label={`卷宗 ${id}`}>
                    <Scroll size={21} strokeWidth={1.45} />卷
                    {["一", "二", "三"][id - 1]}
                  </span>
                  <div className="volume-title">
                    <b title={info?.title ?? slot?.name}>
                      {info?.title ?? (slot ? "损坏的卷宗" : "空白卷宗")}
                    </b>
                    {info && (
                      <span>
                        {info.phase}　{info.time}　{info.troops}
                      </span>
                    )}
                    {slot && <small>{slot.date}</small>}
                  </div>
                  <div className="volume-actions">
                    {pending?.id === id ? (
                      <>
                        <button onClick={() => confirm(undefined)}>取消</button>
                        <button
                          className="danger"
                          onClick={() => {
                            if (pending.action === "覆盖") save(id);
                            else
                              attempt(() => {
                                deleteSlot(id);
                                onMessage("卷宗已删除");
                              });
                          }}
                        >
                          确认{pending.action}
                        </button>
                      </>
                    ) : (
                      <>
                        {current && (
                          <button
                            className={slot ? "" : "write"}
                            onClick={() =>
                              slot ? confirm({ id, action: "覆盖" }) : save(id)
                            }
                          >
                            <PenLine size={15} />
                            保存
                          </button>
                        )}
                        {slot && (
                          <>
                            <button
                              className="open"
                              disabled={!info}
                              onClick={() =>
                                attempt(() => onLoad(loadSlot(id)))
                              }
                            >
                              <BookOpen size={16} />
                              读取
                            </button>
                            <button
                              className="remove"
                              title="删除"
                              aria-label="删除"
                              onClick={() => confirm({ id, action: "删除" })}
                            >
                              <Trash2 size={17} />
                            </button>
                          </>
                        )}
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
        <footer>
          {current && (
            <button onClick={() => attempt(download)}>
              <Download size={17} />
              导出存档文件
            </button>
          )}
          {window.shanheDesktop && (
            <button
              onClick={() => {
                void window
                  .shanheDesktop!.importSave()
                  .then((text) => {
                    if (text !== null) restore(text);
                  })
                  .catch((e) => onMessage(String(e)));
              }}
            >
              <FolderOpen size={17} />
              读取磁盘存档
            </button>
          )}
          <label>
            <FileUp size={17} />
            导入存档文件
            <input
              type="file"
              accept=".json,application/json"
              aria-label="导入存档文件"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.currentTarget.value = "";
                if (!file) return;
                if (file.size > 8000000) return onMessage("存档文件过大");
                void file
                  .text()
                  .then(restore)
                  .catch((e) => onMessage(String(e)));
              }}
            />
          </label>
        </footer>
      </section>
    </section>
  );
}
