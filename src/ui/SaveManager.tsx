import { useState } from "react";
import type { World } from "../core/types";
import {
  listSlots,
  saveSlot,
  loadSlot,
  deleteSlot,
} from "../persistence/slots";
import { serialize, deserialize } from "../persistence/save";
import { allScenarios as scenarios } from "../history/catalog";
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
  let slots: ReturnType<typeof listSlots> = [],
    directoryError = "";
  try {
    slots = listSlots();
  } catch (e) {
    directoryError = e instanceof Error ? e.message : "无法读取存档目录";
  }
  const attempt = (fn: () => void) => {
    try {
      fn();
      setRevision(revision + 1);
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
    a.download = `山河兵略-${world.scenarioId}-第${Math.floor(world.tick / 1440) + 1}日.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <>
      <span className="eyebrow">CAMPAIGN ARCHIVES</span>
      <h2>战役存档</h2>
      <p>保存将令、兵员与此刻的山河。</p>
      {directoryError && (
        <p role="alert" className="reorg-error">
          {directoryError}
        </p>
      )}
      <div className="save-slots">
        {[1, 2, 3].map((id) => {
          const s = slots.find((s) => s.id === id);
          return (
            <div key={id}>
              <span>
                <b>卷宗 {String(id).padStart(2, "0")}</b>
                <small>
                  {s
                    ? `${scenarios.find((c) => c.id === s.name)?.name ?? s.name} · ${s.date}`
                    : "空白卷宗"}
                </small>
              </span>
              {!readOnly && world && (
                <button
                  disabled={!!directoryError}
                  onClick={() =>
                    attempt(() => {
                      saveSlot(id, world);
                      onMessage("战役已保存至本地");
                      onSaved?.();
                    })
                  }
                >
                  保存
                </button>
              )}
              <button
                disabled={!s}
                onClick={() => attempt(() => onLoad(loadSlot(id)))}
              >
                读取
              </button>
              <button
                disabled={!s}
                onClick={() => attempt(() => deleteSlot(id))}
              >
                删除
              </button>
            </div>
          );
        })}
      </div>
      <div className="inline-actions">
        {!readOnly && world && (
          <button className="primary-button" onClick={download}>
            导出存档文件
          </button>
        )}
        {window.shanheDesktop && (
          <button
            className="primary-button"
            onClick={() => {
              void window
                .shanheDesktop!.importSave()
                .then((text) => {
                  if (text) attempt(() => onLoad(deserialize(text)));
                })
                .catch((e) => onMessage(String(e)));
            }}
          >
            读取磁盘存档
          </button>
        )}
        <label className="file-button">
          导入存档文件
          <input
            type="file"
            accept=".json"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file)
                void file
                  .text()
                  .then((text) => attempt(() => onLoad(deserialize(text))))
                  .catch((e) =>
                    onMessage(
                      e instanceof Error ? e.message : "无法读取存档文件",
                    ),
                  );
              e.currentTarget.value = "";
            }}
          />
        </label>
      </div>
    </>
  );
}
