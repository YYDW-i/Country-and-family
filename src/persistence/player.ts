import type { Account, Player, SignIn } from "../../electron/cloud.mjs";
import {
  decodeSaves,
  encodeSaves,
  legacyEntries,
  openJournal,
  type Entries,
  type Journal,
} from "./cloudSave";

type State =
  | "saved"
  | "pending"
  | "sending"
  | "offline"
  | "expired"
  | "conflict"
  | "size"
  | "failed";
export const syncLabel: Record<State, string> = {
  saved: "已同步",
  pending: "待同步",
  sending: "同步中",
  offline: "等待联网",
  expired: "请重新登录",
  conflict: "存档有冲突",
  size: "存档过大",
  failed: "同步失败",
};
type StorageAPI = Pick<Storage, "getItem" | "setItem" | "removeItem">;
export class PlayerStore implements StorageAPI {
  private entries: Entries = {};
  private temporary = new Map<string, string>();
  private listeners = new Set<() => void>();
  private modified = 0;
  private dirty = false;
  private timer?: ReturnType<typeof setTimeout>;
  private sending?: Promise<void>;
  private localWrite = Promise.resolve();
  private writeNumber = 0;
  private state: State = "saved";
  private current: Player;
  private revision: number;
  private view;
  private constructor(
    data: SignIn,
    readonly account: Account,
    private journal: Journal,
  ) {
    this.current = data.player;
    this.revision = data.revision;
    this.view = this.snapshot();
  }
  static async open(data: SignIn, account: Account, journal: Journal) {
    const store = new PlayerStore(data, account, journal);
    const cloud = await decodeSaves(data.saves);
    const pending = await journal.read();
    store.entries = cloud;
    if (pending) {
      if (JSON.stringify(pending.entries) === JSON.stringify(cloud)) {
        await journal.write(undefined);
      } else {
        store.entries = pending.entries;
        store.revision = pending.revision;
        store.dirty = true;
        if (pending.revision !== data.revision) store.publish("conflict");
        else store.schedule();
      }
    }
    store.publish();
    return store;
  }
  private snapshot() {
    return {
      player: this.current,
      status: this.state,
      revision: this.revision,
      empty: !Object.keys(this.entries).length,
      localError: this.localError,
    };
  }
  private localError = false;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  getSnapshot = () => this.view;
  private publish(state = this.state) {
    this.state = state;
    this.view = this.snapshot();
    this.listeners.forEach((fn) => fn());
  }
  updatePlayer(player: Player) {
    if (player.id !== this.current.id) throw Error("invalid");
    this.current = player;
    this.publish();
  }
  getItem(key: string) {
    if (key.endsWith(".tmp")) return this.temporary.get(key) ?? null;
    return Object.hasOwn(this.entries, key) ? this.entries[key] : null;
  }
  setItem(key: string, value: string) {
    if (key.endsWith(".tmp")) {
      this.temporary.set(key, value);
      return;
    }
    if (this.getItem(key) === value) return;
    this.entries = { ...this.entries, [key]: value };
    this.changed();
  }
  removeItem(key: string) {
    if (key.endsWith(".tmp")) {
      this.temporary.delete(key);
      return;
    }
    if (this.getItem(key) === null) return;
    const next = { ...this.entries };
    delete next[key];
    this.entries = next;
    this.changed();
  }
  importLegacy() {
    if (
      this.current.name !== "主公" ||
      !this.view.empty ||
      this.revision !== 0 ||
      this.dirty
    )
      return false;
    const old = legacyEntries(localStorage);
    if (!Object.keys(old).length) return false;
    this.entries = old;
    this.changed();
    return true;
  }
  private remember() {
    const write = ++this.writeNumber;
    const value = this.dirty
      ? { revision: this.revision, entries: this.entries }
      : undefined;
    this.localWrite = this.journal.write(value).then(
      () => this.localStatus(write, false),
      () => this.localStatus(write, true),
    );
  }
  private localStatus(write: number, failed: boolean) {
    if (this.writeNumber === write && this.localError !== failed) {
      this.localError = failed;
      this.publish();
    }
  }
  private changed() {
    this.modified++;
    this.dirty = true;
    this.remember();
    if (this.state !== "conflict" && this.state !== "expired") this.schedule();
    else this.publish();
  }
  private schedule() {
    clearTimeout(this.timer);
    this.publish("pending");
    this.timer = setTimeout(() => void this.flush(), 450);
  }
  private async transmit() {
    while (
      this.dirty &&
      this.state !== "conflict" &&
      this.state !== "expired"
    ) {
      this.publish("sending");
      const version = this.modified;
      try {
        const saves = await encodeSaves(this.entries);
        const result = await this.account("sync", {
          revision: this.revision,
          saves,
        });
        if ("error" in result) {
          const error = result.error;
          this.publish(
            error === "expired" ||
              error === "offline" ||
              error === "conflict" ||
              error === "size"
              ? error
              : "failed",
          );
          if (error === "offline") {
            clearTimeout(this.timer);
            this.timer = setTimeout(() => void this.flush(), 30000);
          }
          return;
        }
        this.revision = result.revision;
        this.dirty = version !== this.modified;
        this.remember();
        this.publish(this.dirty ? "pending" : "saved");
      } catch (err) {
        this.publish(
          err instanceof Error && err.message === "size" ? "size" : "failed",
        );
        return;
      }
    }
  }
  async flush() {
    clearTimeout(this.timer);
    this.sending ??= this.transmit().finally(() => {
      this.sending = undefined;
    });
    await this.sending;
    await this.localWrite;
    return !this.dirty;
  }
  // Only called on the title screen, after an explicit choice. Another write
  // between pull and upload still fails the server's revision check.
  async reconcile(use: "cloud" | "local") {
    if (this.sending || (this.dirty && this.state !== "conflict")) return;
    const version = this.modified;
    const result = await this.account("pull", undefined);
    if ("error" in result) throw Error(result.error);
    const remote = await decodeSaves(result.saves);
    if (version !== this.modified || this.sending) throw Error("busy");
    if (use === "cloud") {
      this.entries = remote;
      this.dirty = false;
    } else if (this.state !== "conflict") return;
    this.revision = result.revision;
    this.remember();
    this.publish(this.dirty ? "pending" : "saved");
    await this.flush();
  }
}

let active: PlayerStore | undefined;
export const currentPlayer = () => active;
// Gameplay fixtures and developer tools can still supply an isolated store.
// The production entry point opens the player's journal before loading the game.
export const gameStorage = (): StorageAPI => active ?? localStorage;
export async function openPlayer(data: SignIn, account: Account) {
  let release: () => void = () => {};
  if (navigator.locks) {
    await new Promise<void>((resolve, reject) => {
      navigator.locks
        .request(
          "shanhe-" + data.player.id,
          { ifAvailable: true },
          async (lock) => {
            if (!lock) {
              reject(Error("locked"));
              return;
            }
            await new Promise<void>((unlock) => {
              release = unlock;
              resolve();
            });
          },
        )
        .catch(reject);
    });
  }
  try {
    active = await PlayerStore.open(
      data,
      account,
      await openJournal(data.player.id),
    );
  } catch (err) {
    release();
    throw err;
  }
  const player = active;
  window.addEventListener("online", () => void player.flush());
  window.addEventListener(
    "pagehide",
    () => {
      void player.flush();
      release();
    },
    { once: true },
  );
}
export async function logout() {
  if (active) {
    const saved = await active.flush();
    if (
      !saved &&
      !window.confirm(
        active.getSnapshot().localError
          ? "进度未能保存，退出会丢失本次更改。仍要退出吗？"
          : "仍有进度只在本机，下次登录同一账号可继续同步。仍要退出吗？",
      )
    )
      return;
    await active.account("logout", undefined).catch(() => {});
  }
  if (!window.shanheDesktop) location.reload();
}
