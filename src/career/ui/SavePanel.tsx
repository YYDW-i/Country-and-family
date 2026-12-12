import { useState } from "react";
import type { CareerState } from "../types";
import {
  listCareerSlots,
  saveCareerSlot,
  loadCareerSlot,
  deleteCareerSlot,
  serializeCareer,
  deserializeCareer,
} from "../persistence";
import { dateLabel } from "./Primitives";
import { backgrounds } from "./assets";

export function SavePanel({
  state,
  onLoad,
  onMessage,
  onNameChange,
}: {
  state: CareerState | null;
  onLoad: (s: CareerState) => void;
  onMessage: (text: string) => void;
  onNameChange?: (name: string) => void;
}) {
  const [name, setName] = useState(state?.ui.draft.saveName || "生涯卷宗"),
    [revision, refresh] = useState(0),
    [tab, setTab] = useState<"manual" | "auto">("manual");
  let error = "",
    slots: ReturnType<typeof listCareerSlots> = [];
  try {
    slots = listCareerSlots();
  } catch (e) {
    error = e instanceof Error ? e.message : "无法读取目录";
  }
  const run = (fn: () => void) => {
    try {
      fn();
      refresh(revision + 1);
    } catch (e) {
      onMessage(e instanceof Error ? e.message : "卷宗操作失败");
    }
  };
  const exportSave = () => {
    if (!state) return;
    const url = URL.createObjectURL(
      new Blob([serializeCareer(state)], { type: "application/json" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = `山河兵略-自由模式-${state.player.name}-${state.month}月.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <>
      <div className="career-save-toolbar">
        <div className="career-segment">
          <button
            aria-pressed={tab === "manual"}
            onClick={() => setTab("manual")}
          >
            手动卷宗 · 10
          </button>
          <button aria-pressed={tab === "auto"} onClick={() => setTab("auto")}>
            自动卷宗 · 3
          </button>
        </div>
        {state && (
          <label>
            卷宗名称
            <input
              aria-label="卷宗名称"
              maxLength={40}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                onNameChange?.(e.target.value);
              }}
            />
          </label>
        )}
      </div>
      {error && (
        <p role="alert" className="career-notice">
          {error}
        </p>
      )}
      <div className="career-save-list">
        {slots
          .filter((slot) => slot.kind === tab)
          .map((slot) => (
            <div key={slot.id}>
              <img
                src={
                  slot.scene === "town"
                    ? backgrounds.town
                    : slot.scene === "home"
                      ? backgrounds.home
                      : slot.scene === "river"
                        ? backgrounds.river
                        : backgrounds.office
                }
                alt="场景缩略图"
              />
              <div>
                <small>
                  {slot.kind === "manual" ? "手动槽" : "自动槽"}{" "}
                  {slot.id.split("-")[1]}
                </small>
                <b>{slot.empty ? "空白卷宗" : slot.name}</b>
                <span>
                  {slot.empty
                    ? "尚未落笔"
                    : `${slot.playerName} · ${dateLabel(slot.month)}${slot.recovered ? " · 从备份恢复" : ""}`}
                </span>
                {!slot.empty && (
                  <small>
                    {new Date(slot.savedAt).toLocaleString("zh-CN")}
                  </small>
                )}
              </div>
              <div className="career-slot-actions">
                {state && slot.kind === "manual" && (
                  <button
                    aria-label={`保存到手动槽${slot.id.split("-")[1]}`}
                    onClick={() =>
                      run(() => {
                        if (
                          !slot.empty &&
                          !window.confirm(
                            `覆盖「${slot.name}」？原卷宗将备份。`,
                          )
                        )
                          return;
                        saveCareerSlot(
                          {
                            ...state,
                            ui: {
                              ...state.ui,
                              draft: { ...state.ui.draft, saveName: name },
                            },
                          },
                          slot.id,
                          name,
                        );
                        onMessage("卷宗已保存");
                      })
                    }
                  >
                    保存
                  </button>
                )}
                <button
                  disabled={slot.empty}
                  aria-label={`读取${slot.kind === "manual" ? "手动槽" : "自动槽"}${slot.id.split("-")[1]}`}
                  onClick={() =>
                    run(() => {
                      if (
                        state &&
                        !window.confirm(
                          "读取卷宗将替换当前未保存进度，确认读取？",
                        )
                      )
                        return;
                      onLoad(loadCareerSlot(slot.id));
                    })
                  }
                >
                  读取
                </button>
                <button
                  disabled={slot.empty}
                  aria-label={`删除${slot.id}`}
                  onClick={() =>
                    run(() => {
                      if (window.confirm(`删除「${slot.name}」？`)) {
                        deleteCareerSlot(slot.id);
                        onMessage("卷宗已删除");
                      }
                    })
                  }
                >
                  删除
                </button>
              </div>
            </div>
          ))}
      </div>
      <div className="career-save-footer">
        {state && (
          <button onClick={() => run(exportSave)}>导出自由模式存档</button>
        )}
        <label className="career-file-button">
          导入自由模式存档
          <input
            type="file"
            accept=".json,application/json"
            aria-label="导入自由模式存档"
            onChange={async (e) => {
              const input = e.currentTarget,
                file = input.files?.[0];
              if (!file) return;
              try {
                if (file.size > 8_000_000) throw new Error("存档文件过大");
                const restored = deserializeCareer(await file.text());
                if (
                  state &&
                  !window.confirm("导入将替换当前未保存进度，确认导入？")
                )
                  return;
                onLoad(restored);
                onMessage("自由模式存档已恢复");
              } catch (err) {
                onMessage(err instanceof Error ? err.message : "无法读取存档");
              } finally {
                input.value = "";
              }
            }}
          />
        </label>
        <small>独立生涯卷宗 / 不读取训练营战绩</small>
      </div>
    </>
  );
}
