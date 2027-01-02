import { worldMonth } from "../journey";
import {
  LibraryBig,
  PenTool,
  BookOpen,
  Trash2,
  Download,
  Upload,
  Feather,
} from "lucide-react";
import { useState, useMemo } from "react";
import type { CareerState } from "../types";
import {
  archiveChapter,
  listCareerSlots,
  saveCareerSlot,
  loadCareerSlot,
  deleteCareerSlot,
  serializeCareer,
  deserializeCareer,
} from "../persistence";
import { dateLabel } from "./Primitives";
import { backgrounds, portraits } from "./assets";
import { useListSort } from "../../ui/SortableTable";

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
  const { slots, error } = useMemo(() => {
    try {
      return { slots: listCareerSlots(), error: "" };
    } catch (e) {
      return {
        slots: [],
        error: e instanceof Error ? e.message : "无法读取目录",
      };
    }
  }, [revision]);
  const archive = useListSort(
    slots.filter((slot) => slot.kind === tab),
    {
      卷号: (x) => Number(x.id.split("-")[1]),
      卷名: (x) => (x.empty ? null : x.name),
      姓名: (x) => x.playerName,
      月份: (x) => (x.empty || x.corrupt ? null : x.month),
      保存时间: (x) => x.savedAt,
    },
    "卷宗",
    tab,
  );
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
    <div
      className="archive"
      style={{ backgroundImage: "url(" + portraits.archives + ")" }}
    >
      <section>
        <div className="archive-tabs">
          <div className="ink-tabs">
            <button
              aria-pressed={tab === "manual"}
              onClick={() => setTab("manual")}
            >
              手动卷宗 · 10
            </button>
            <button
              aria-pressed={tab === "auto"}
              onClick={() => setTab("auto")}
            >
              自动卷宗 · 3
            </button>
          </div>
          <small>
            共藏 {slots.filter((x) => !x.empty && x.kind === tab).length} 卷
          </small>
        </div>
        {error && (
          <p role="alert" className="career-notice">
            {error}
          </p>
        )}
        {archive.controls}
        <div className="folio-list">
          {archive.rows.map((slot) => (
            <div className="folio" key={slot.id} data-empty={slot.empty}>
              <em>{slot.id.split("-")[1].padStart(2, "0")}</em>
              {slot.empty ? (
                <Feather size={24} />
              ) : (
                <img
                  src={
                    slot.art
                      ? portraits[slot.art]
                      : (backgrounds[slot.scene as keyof typeof backgrounds] ??
                        backgrounds.office)
                  }
                  alt=""
                />
              )}
              <div className="folio-title">
                <b title={slot.name}>{slot.empty ? "空白卷宗" : slot.name}</b>
                {!slot.empty && !slot.corrupt && (
                  <>
                    <span>
                      {slot.playerName}　·　{slot.chapter}　
                      {slot.recovered ? "备份恢复" : ""}
                    </span>
                    <small>
                      {slot.journeyDate ?? dateLabel(slot.month)}　/　
                      {new Date(slot.savedAt).toLocaleString("zh-CN", {
                        hour12: false,
                      })}
                    </small>
                  </>
                )}
              </div>
              <div className="folio-actions">
                {state && slot.kind === "manual" && (
                  <button
                    className={slot.empty ? "ink-main" : "ink-replace"}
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
                    <PenTool size={16} />
                    {slot.empty ? "落笔" : "覆盖"}
                  </button>
                )}
                {!slot.empty && (
                  <>
                    <button
                      className="ink-main"
                      disabled={slot.corrupt}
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
                      <BookOpen size={17} /> 读取
                    </button>
                    <button
                      className="ink-remove"
                      title="删除卷宗"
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
                      <Trash2 size={17} />
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>
      <aside>
        <div className="archive-name">
          <LibraryBig size={24} /> 藏卷阁
        </div>
        <div className="archive-current">
          <h3>{state ? state.player.name : "重启旧卷"}</h3>
          <p>
            {state
              ? archiveChapter(state).chapter +
                "　·　" +
                (archiveChapter(state).journeyDate ??
                  dateLabel(worldMonth(state)))
              : "从右侧选卷，或导入本地存档。"}
          </p>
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
          <div className="archive-io">
            {state && (
              <button
                className="write-file"
                aria-label="导出自由模式存档"
                onClick={() => run(exportSave)}
              >
                <Download size={17} />
                导出存档
              </button>
            )}
            <label className="career-file-button">
              <Upload size={17} /> 导入存档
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
                    onMessage(
                      err instanceof Error ? err.message : "无法读取存档",
                    );
                  } finally {
                    input.value = "";
                  }
                }}
              />
            </label>
          </div>
          <small>自由模式独立存档　·　JSON</small>
        </div>
      </aside>
    </div>
  );
}
