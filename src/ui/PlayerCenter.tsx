import { useState, useRef, useSyncExternalStore, type FormEvent } from "react";
import {
  ChevronRight,
  Camera,
  Cloud,
  KeyRound,
  UserRound,
  X,
  CheckCircle2 as CloudCheck,
} from "lucide-react";
import { syncLabel, type PlayerStore } from "../persistence/player";
import { playerMessage } from "./playerMessages";
import { validAvatar } from "../../electron/cloud.mjs";
import "./playerCenter.css";

async function portrait(file: File) {
  if (
    !["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
    file.size > 5 * 1024 * 1024
  )
    throw Error("请使用 5 MB 以内的 JPG、PNG 或 WebP 照片。");
  const bitmap = await createImageBitmap(file).catch(() => {
    throw Error("照片读取失败，请重选。");
  });
  try {
    const { width: w, height: h } = bitmap,
      side = Math.min(w, h);
    if (!side || w * h > 32000000)
      throw Error("请先缩小照片，最多支持 3200 万像素。");
    const c = document.createElement("canvas");
    c.width = c.height = 192;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#f9e7ca";
    ctx.fillRect(0, 0, 192, 192);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(
      bitmap,
      (w - side) / 2,
      (h - side) / 2,
      side,
      side,
      0,
      0,
      192,
      192,
    );
    const url = c.toDataURL("image/jpeg", 0.87);
    if (!validAvatar(url)) throw Error("照片转换失败，请重选。");
    return url;
  } finally {
    bitmap.close();
  }
}
function Avatar({ photo, name }: { photo: string; name: string }) {
  return (
    <span className="player-avatar">
      {photo ? (
        <img src={photo} alt="玩家头像" />
      ) : (
        <span aria-label="默认头像">{Array.from(name.trim())[0] || "将"}</span>
      )}
    </span>
  );
}
const tabs = [
  ["个人资料", UserRound],
  ["重置密码", KeyRound],
  ["云存档", Cloud],
] as const;
export function PlayerCenter({ store }: { store: PlayerStore }) {
  const { player, status, revision, empty, localError } = useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
  );
  const [tab, setTab] = useState(0),
    [busy, setBusy] = useState(false);
  const [photo, setPhoto] = useState(player.avatar),
    [nickname, setNickname] = useState(player.nickname);
  const [message, report] = useState(""),
    [error, fail] = useState("");
  const modal = useRef<HTMLDialogElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const passwordForm = useRef<HTMLFormElement>(null);
  const conflict = status === "conflict";
  function switchTab(next: number) {
    passwordForm.current?.reset();
    report("");
    fail("");
    setTab(next);
  }
  function open() {
    setPhoto(player.avatar);
    setNickname(player.nickname);
    switchTab(conflict || localError ? 2 : 0);
    modal.current?.showModal();
  }
  async function perform(task: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    report("");
    fail("");
    try {
      await task();
    } catch (err) {
      fail(err instanceof Error ? err.message : "操作未完成，请稍后重试。");
    } finally {
      setBusy(false);
    }
  }
  function save(event: FormEvent) {
    event.preventDefault();
    void perform(async () => {
      const result = await store.account("profile", {
        nickname,
        avatar: photo,
      });
      if ("error" in result) throw Error(playerMessage(result.error));
      store.updatePlayer(result.player);
      setNickname(result.player.nickname);
      report("个人资料已更新。");
    });
  }
  function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const current = String(data.get("current")),
      password = String(data.get("password"));
    void perform(async () => {
      if (password !== data.get("confirm"))
        throw Error("两次输入的新密码不一致。");
      const result = await store.account("password", { current, password });
      if ("error" in result)
        throw Error(
          result.error === "invalid"
            ? "当前密码不正确。"
            : playerMessage(result.error),
        );
      form.reset();
      report("密码已更新，其他设备需重新登录。");
    });
  }
  function synchronize(choice: "local" | "cloud" | "retry" | "legacy") {
    if (
      conflict &&
      !window.confirm(
        choice === "cloud"
          ? "用云端所有存档替换本机未同步的进度？"
          : "用本机所有存档替换最新的云端进度？",
      )
    )
      return;
    void perform(async () => {
      if (choice === "legacy" && !store.importLegacy())
        throw Error("本机没有可认领的旧版存档。");
      try {
        if (choice === "retry" || choice === "legacy") await store.flush();
        else await store.reconcile(choice);
      } catch (e) {
        throw Error(playerMessage(e instanceof Error ? e.message : "offline"));
      }
      if (store.getSnapshot().status === "saved")
        report("云端与本机进度一致。");
    });
  }
  return (
    <>
      <button
        className="player-badge"
        aria-label={"个人中心，" + player.nickname}
        onClick={open}
      >
        <Avatar photo={player.avatar} name={player.nickname} />
        <span>
          <strong>{player.nickname}</strong>
          <small>
            个人中心 <ChevronRight size={14} />
          </small>
        </span>
        <span className="player-sync" data-ready={status === "saved"}>
          {status === "saved" ? <CloudCheck size={19} /> : <Cloud size={19} />}
          {syncLabel[status]}
        </span>
      </button>
      <dialog
        className="player-dialog"
        aria-labelledby="player-title"
        ref={modal}
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
        onClose={() => passwordForm.current?.reset()}
      >
        <header>
          <h2 id="player-title">个人中心</h2>
          <span>账号　{player.name}</span>
          <button
            aria-label="关闭个人中心"
            onClick={() => modal.current?.close()}
            disabled={busy}
          >
            <X size={21} />
          </button>
        </header>
        <nav aria-label="账号设置">
          {tabs.map(([title, Icon], i) => (
            <button
              key={title}
              disabled={busy}
              aria-pressed={i === tab}
              onClick={() => switchTab(i)}
            >
              <Icon size={17} />
              {title}
            </button>
          ))}
        </nav>
        <div className="player-body">
          {tab === 0 && (
            <form onSubmit={save}>
              <div className="player-photo">
                <Avatar photo={photo} name={nickname} />
                <div>
                  <input
                    hidden
                    aria-label="头像照片"
                    type="file"
                    ref={file}
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => {
                      const image = e.target.files?.[0];
                      e.target.value = "";
                      if (image)
                        void perform(async () =>
                          setPhoto(await portrait(image)),
                        );
                    }}
                  />
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => file.current?.click()}
                  >
                    <Camera size={17} />
                    上传照片
                  </button>
                  {photo && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setPhoto("");
                        report("");
                        fail("");
                      }}
                    >
                      恢复默认
                    </button>
                  )}
                  <p>
                    支持 JPG、PNG 和 WebP，最大 5 MB。
                    <br />
                    仅上传居中裁切后的方形头像。
                  </p>
                </div>
              </div>
              <label>
                昵称
                <input
                  required
                  maxLength={32}
                  placeholder="请输入 1～16 个字符"
                  value={nickname}
                  onChange={(e) => {
                    setNickname(e.target.value);
                    report("");
                    fail("");
                  }}
                  disabled={busy}
                />
              </label>
              <button className="player-primary" disabled={busy}>
                保存资料
              </button>
            </form>
          )}
          {tab === 1 && (
            <form ref={passwordForm} onSubmit={changePassword}>
              <p>更改后，其他设备需要重新登录。忘记当前密码请联系管理员。</p>
              {["当前密码", "新密码", "确认新密码"].map((label, i) => (
                <label key={label}>
                  {label}
                  <input
                    name={["current", "password", "confirm"][i]}
                    type="password"
                    required
                    maxLength={64}
                    disabled={busy}
                    autoComplete={i ? "new-password" : "current-password"}
                    placeholder={i === 1 ? "至少 10 个字符" : "请输入" + label}
                  />
                </label>
              ))}
              <button className="player-primary" disabled={busy}>
                确认重置
              </button>
            </form>
          )}
          {tab === 2 && (
            <div className="player-cloud">
              <h3>
                <Cloud size={24} />
                {syncLabel[status]}
                <small>
                  {revision ? "第 " + revision + " 版" : "尚无云端记录"}
                </small>
              </h3>
              <p>
                战役、自由生涯、三国天下图和自定义地图在保存后自动同步。换电脑前，请确认主菜单显示「已同步」。
              </p>
              {localError && (
                <p role="alert">本机暂存失败，请勿退出，先完成同步。</p>
              )}
              {conflict ? (
                <>
                  <p role="alert">
                    另一台设备也保存了进度。请选择保留哪一份，另一份会被替换。
                  </p>
                  <button disabled={busy} onClick={() => synchronize("cloud")}>
                    保留云端进度
                  </button>
                  <button disabled={busy} onClick={() => synchronize("local")}>
                    保留本机进度
                  </button>
                </>
              ) : status === "expired" ? (
                <p>请退出并重新登录同一账号，继续同步本机进度。</p>
              ) : (
                <>
                  <button
                    disabled={busy || status === "sending"}
                    onClick={() =>
                      synchronize(status === "saved" ? "cloud" : "retry")
                    }
                  >
                    {status === "saved" ? "获取最新进度" : "重新同步"}
                  </button>
                  {player.name === "主公" && empty && revision === 0 && (
                    <button
                      disabled={busy}
                      onClick={() => synchronize("legacy")}
                    >
                      认领本机旧版存档
                    </button>
                  )}
                </>
              )}
            </div>
          )}
        </div>
        <div className="player-result" role={error ? "alert" : "status"}>
          {busy ? "正在处理…" : error || message}
        </div>
      </dialog>
    </>
  );
}
