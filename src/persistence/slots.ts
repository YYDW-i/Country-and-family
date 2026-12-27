import { gameStorage } from "../persistence/player";
import type { World } from "../core/types";
import { serialize, deserialize } from "./save";
export interface SaveSlot {
  id: number;
  name: string;
  date: string;
  data: string;
}
const key = "shanhe-save-slots-v1";
export function listSlots(): SaveSlot[] {
  try {
    const value: unknown = JSON.parse(gameStorage().getItem(key) ?? "[]");
    if (
      !Array.isArray(value) ||
      value.length > 3 ||
      value.some(
        (s) =>
          !s ||
          !Number.isInteger(s.id) ||
          s.id < 1 ||
          s.id > 3 ||
          typeof s.name !== "string" ||
          typeof s.date !== "string" ||
          typeof s.data !== "string",
      ) ||
      new Set(value.map((s) => s.id)).size !== value.length
    )
      throw new Error("invalid index");
    return value;
  } catch {
    throw new Error("存档目录损坏或无法访问，原数据已保留，请备份后修复");
  }
}
export function saveSlot(id: number, w: World) {
  const slots = listSlots().filter((s) => s.id !== id);
  slots.push({
    id,
    name: w.map.customName ?? w.scenarioId,
    date: new Date().toLocaleString("zh-CN"),
    data: serialize(w),
  });
  gameStorage().setItem(key, JSON.stringify(slots.sort((a, b) => a.id - b.id)));
}
export function loadSlot(id: number) {
  const s = listSlots().find((s) => s.id === id);
  if (!s) throw new Error("此存档位为空");
  return deserialize(s.data);
}
export function deleteSlot(id: number) {
  gameStorage().setItem(
    key,
    JSON.stringify(listSlots().filter((s) => s.id !== id)),
  );
}
