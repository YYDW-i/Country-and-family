import { maxSave } from "../../electron/cloud.mjs";

export type Entries = Record<string, string>;
export type Pending = { revision: number; entries: Entries };
export type Journal = {
  read: () => Promise<Pending | undefined>;
  write: (value: Pending | undefined) => Promise<void>;
};
const gameplayKey =
  /^(?:shanhe-save-slots-v1|shanhe\.maps\.v1|shanhe-three-kingdoms-262-v1(?::manual:[1-3])?|shanhe-free-career-v1:(?:manual-(?:[1-9]|10)|auto-[1-3])(?:\.bak)?)$/;
const maxBytes = 32_000_000;

export function legacyEntries(storage: Storage) {
  const data: Entries = {};
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (key && gameplayKey.test(key)) data[key] = storage.getItem(key)!;
  }
  return data;
}
function validate(entries: Entries) {
  if (
    !entries ||
    typeof entries !== "object" ||
    Array.isArray(entries) ||
    !Object.entries(entries).every(
      ([key, value]) => gameplayKey.test(key) && typeof value === "string",
    )
  )
    throw Error("format");
  return entries;
}

// Keep the existing per-mode formats and validators. Transport only save slots
// and maps, never other browser data, preferences or temporary verification keys.
export async function encodeSaves(entries: Entries) {
  const source = new Blob([JSON.stringify(validate(entries))]);
  if (source.size > maxBytes) throw Error("size");
  const compressed = new Uint8Array(
    await new Response(
      source.stream().pipeThrough(new CompressionStream("gzip")),
    ).arrayBuffer(),
  );
  if (compressed.length > (maxSave * 3) / 4) throw Error("size");
  let binary = "";
  for (let i = 0; i < compressed.length; i += 8192)
    binary += String.fromCharCode(...compressed.subarray(i, i + 8192));
  return btoa(binary);
}
export async function decodeSaves(text: string): Promise<Entries> {
  if (text === "") return {};
  if (text.length > maxSave) throw Error("size");
  const bytes = Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
  const reader = new Blob([bytes])
    .stream()
    .pipeThrough(new DecompressionStream("gzip"))
    .getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let total = 0,
    json = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > maxBytes) {
      await reader.cancel();
      throw Error("size");
    }
    json += decoder.decode(value, { stream: true });
  }
  return validate(JSON.parse(json + decoder.decode()));
}

// Only pending changes are kept locally. Transactions are queued in write order.
// A new account with a recycled name never reuses another player's UUID.
export async function openJournal(id: string): Promise<Journal> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open("shanhe-progress", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("pending");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return {
    read: () =>
      new Promise((resolve, reject) => {
        const req = db.transaction("pending").objectStore("pending").get(id);
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          try {
            const item = req.result;
            if (item) {
              if (!Number.isSafeInteger(item.revision) || item.revision < 0)
                throw Error("format");
              validate(item.entries);
            }
            resolve(item);
          } catch (e) {
            reject(e);
          }
        };
      }),
    write: (value) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction("pending", "readwrite", {
          durability: "strict",
        });
        const store = tx.objectStore("pending");
        if (value) store.put(value, id);
        else store.delete(id);
        tx.oncomplete = () => resolve();
        tx.onabort = () => reject(tx.error);
        // Request commit now, even if a reload immediately follows setItem.
        tx.commit();
      }),
  };
}
