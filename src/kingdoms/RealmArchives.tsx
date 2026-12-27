import { useEffect, useRef, useState } from "react";
import {
  BookOpen,
  Download,
  FileUp,
  PenLine,
  Scroll,
  Trash2,
  X,
} from "lucide-react";
import type { World } from "../core/types";
import { SaveManager } from "../ui/SaveManager";
import { states } from "./atlas";
import { holdings, seasonName, terms, type Realm } from "./realm";
import {
  decodeRealm,
  deleteRealmSlot,
  encodeRealm,
  manualSlots,
  MAX_REALM_FILE,
  readRealmSlot,
  saveRealmSlot,
  type RealmRecord,
} from "./archives";
import "./realmArchives.css";

type Pending =
  | { id: number; action: "覆盖" | "删除" }
  | { id: number; action: "读取"; realm: Realm };

function directory() {
  return manualSlots.map((id) => {
    try {
      return { id, record: readRealmSlot(id), broken: false };
    } catch {
      return { id, record: null, broken: true };
    }
  });
}
function details({ realm: r, savedAt }: RealmRecord) {
  const pact = r.pact;
  const note = r.threat
    ? r.threat.to + "告急"
    : pact
      ? states[pact.a].name + states[pact.b].name + terms[pact.kind].label
      : "声望 " + r.prestige;
  return (
    <>
      <b>
        {states[r.player].title} · {seasonName(r.season)}
      </b>
      <span>
        {holdings(r, r.player).length} 城　{r.gold[r.player]} 金　{note}
      </span>
      <small>
        {new Date(savedAt).toLocaleString("zh-CN", { hour12: false })}
      </small>
    </>
  );
}

export function RealmArchives({
  current,
  enter,
  onLoad,
  onClose,
}: {
  current: Realm | null;
  enter: (w: World) => void;
  onLoad: (r: Realm) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [battle, setBattle] = useState(false);
  const [slots, setSlots] = useState(directory);
  const [pending, confirm] = useState<Pending>();
  const [error, fail] = useState("");
  const [message, report] = useState("");
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);

  function clear() {
    fail("");
    report("");
    confirm(undefined);
  }
  function commit(request: Pending) {
    clear();
    if (request.action === "读取") return onLoad(request.realm);
    try {
      if (request.action === "删除") deleteRealmSlot(request.id);
      else if (current) saveRealmSlot(request.id, current);
      setSlots(directory());
      report(
        "第 " +
          request.id +
          " 卷已" +
          (request.action === "删除" ? "删除" : "保存"),
      );
    } catch {
      fail("操作失败，请检查本地存储空间。原卷宗已保留。");
    }
  }
  async function exportFile() {
    if (!current) return;
    clear();
    try {
      const text = encodeRealm(current);
      if (window.shanheDesktop) {
        const ok = await window.shanheDesktop.exportSave(text);
        report(ok ? "天下图已导出" : "已取消导出");
      } else {
        const a = document.createElement("a");
        const url = URL.createObjectURL(
          new Blob([text], { type: "application/json" }),
        );
        a.href = url;
        a.download =
          "山河兵略-天下图-" +
          states[current.player].title +
          "-" +
          seasonName(current.season) +
          ".json";
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    } catch {
      fail("导出失败，请检查保存位置与可用空间。");
    }
  }
  async function importFile(file: File) {
    clear();
    if (file.size > MAX_REALM_FILE) return fail("无法读取天下图，文件过大。");
    try {
      const { realm } = decodeRealm(await file.text());
      confirm({ id: 0, action: "读取", realm });
    } catch {
      fail(
        "无法读取天下图。请检查文件是否完整，战役存档请从「战场卷宗」读取。",
      );
    }
  }
  function confirmation(request: Pending) {
    return (
      <div className="volume-actions">
        <button onClick={clear}>取消</button>
        <button className="danger" onClick={() => commit(request)}>
          确认{request.action}
        </button>
      </div>
    );
  }
  return (
    <dialog
      ref={dialog}
      className="realm-archives"
      aria-label="存档管理"
      onCancel={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div>
        <nav>
          <button
            aria-pressed={!battle}
            onClick={() => {
              clear();
              setBattle(false);
            }}
          >
            天下图
          </button>
          <button
            aria-pressed={battle}
            onClick={() => {
              clear();
              setBattle(true);
            }}
          >
            战场卷宗
          </button>
          <button onClick={onClose} aria-label="关闭存档管理">
            <X size={20} />
          </button>
        </nav>
        {battle ? (
          <SaveManager readOnly onLoad={enter} onMessage={report} />
        ) : (
          <section className="battle-archives" aria-label="天下图存档">
            <aside>
              <div className="archive-heading">
                <span>三国</span>
                <h2>天下图</h2>
              </div>
              <div className="current-battle">
                <small>{current ? "当前天下" : "三国争霸"}</small>
                <h3>
                  {current
                    ? states[current.player].title +
                      " · " +
                      holdings(current, current.player).length +
                      " 城"
                    : "读取旧卷"}
                </h3>
                <p>
                  {current
                    ? seasonName(current.season) +
                      "　" +
                      current.gold[current.player] +
                      " 金"
                    : "选一卷，从当时的局势继续推演。"}
                </p>
                <p>
                  手动卷宗独立保存。读取后将更新自动进度，途中战事请从战场卷宗继续。
                </p>
              </div>
            </aside>
            <section className="battle-folios">
              <header>
                <h3>手动存档</h3>
                <span>已存 {slots.filter((s) => s.record).length} / 3</span>
              </header>
              <div className="save-slots realm-slots">
                {slots.map(({ id, record, broken }) => (
                  <div
                    key={id}
                    className={record || broken ? "filled" : "blank"}
                  >
                    <span className="volume-no">
                      <Scroll size={21} />卷{["一", "二", "三"][id - 1]}
                    </span>
                    <div className="volume-title">
                      {record ? (
                        details(record)
                      ) : (
                        <b>{broken ? "无法读取的卷宗" : "空白卷宗"}</b>
                      )}
                    </div>
                    {pending?.id === id ? (
                      confirmation(pending)
                    ) : (
                      <div className="volume-actions">
                        {current && (
                          <button
                            className={record || broken ? "" : "write"}
                            onClick={() => {
                              clear();
                              const action = { id, action: "覆盖" } as const;
                              if (record || broken) confirm(action);
                              else commit(action);
                            }}
                          >
                            <PenLine size={15} />
                            保存
                          </button>
                        )}
                        {record && (
                          <button
                            className="open"
                            onClick={() => {
                              clear();
                              confirm({
                                id,
                                action: "读取",
                                realm: record.realm,
                              });
                            }}
                          >
                            <BookOpen size={16} />
                            读取
                          </button>
                        )}
                        {(record || broken) && (
                          <button
                            className="remove"
                            aria-label="删除"
                            onClick={() => {
                              clear();
                              confirm({ id, action: "删除" });
                            }}
                          >
                            <Trash2 size={17} />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
              <footer>
                {pending?.action === "读取" && pending.id === 0 ? (
                  <>
                    <span>
                      {states[pending.realm.player].title}　
                      {seasonName(pending.realm.season)}
                    </span>
                    {confirmation(pending)}
                  </>
                ) : (
                  <>
                    {current && (
                      <button onClick={exportFile}>
                        <Download size={17} />
                        导出天下图
                      </button>
                    )}
                    <label>
                      <FileUp size={17} />
                      导入天下图
                      <input
                        aria-label="导入天下图"
                        type="file"
                        accept=".json,application/json"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          e.currentTarget.value = "";
                          if (file) void importFile(file);
                        }}
                      />
                    </label>
                  </>
                )}
              </footer>
            </section>
          </section>
        )}
        <div className="realm-notice">
          {error ? (
            <p role="alert">{error}</p>
          ) : (
            <span role="status">
              {message ||
                (battle
                  ? "与训练营共用战场卷宗。读取三国战役时，随卷恢复当时的天下图。"
                  : pending?.action === "读取"
                    ? "读取后将替换自动进度，三份手动存档保持不变。"
                    : current
                      ? "天下图记录季节、城防、府库、盟约和来袭军情。"
                      : "开创新局或继续游戏后，可在此另存天下图。")}
            </span>
          )}
        </div>
      </div>
    </dialog>
  );
}
