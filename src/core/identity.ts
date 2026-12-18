import type { Faction } from "./types";
export const defaultIdentity = {
  sheng: "大晟",
  shuo: "北朔",
  command: "靖安军",
};
export type Identity = typeof defaultIdentity;
export function validIdentity(id: Identity) {
  return (
    !!id &&
    (["sheng", "shuo", "command"] as const).every(
      (k) =>
        typeof id[k] === "string" &&
        !!id[k].trim() &&
        id[k].length <= (k === "command" ? 10 : 5),
    ) &&
    id.sheng.trim() !== id.shuo.trim()
  );
}
export function banner(id: Identity = defaultIdentity, side: Faction) {
  return Array.from(id[side]).at(-1)!;
}
