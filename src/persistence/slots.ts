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
    return JSON.parse(localStorage.getItem(key) ?? "[]");
  } catch {
    return [];
  }
}
export function saveSlot(id: number, w: World) {
  const slots = listSlots().filter((s) => s.id !== id);
  slots.push({
    id,
    name: w.scenarioId,
    date: new Date().toLocaleString("zh-CN"),
    data: serialize(w),
  });
  localStorage.setItem(key, JSON.stringify(slots.sort((a, b) => a.id - b.id)));
}
export function loadSlot(id: number) {
  const s = listSlots().find((s) => s.id === id);
  if (!s) throw new Error("此存档位为空");
  return deserialize(s.data);
}
export function deleteSlot(id: number) {
  localStorage.setItem(
    key,
    JSON.stringify(listSlots().filter((s) => s.id !== id)),
  );
}
