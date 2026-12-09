import { create } from "zustand";
export type Layer =
  "standard" | "territory" | "supply" | "intel" | "terrain" | "status";
interface UIState {
  selected: string[];
  paused: boolean;
  speed: number;
  layer: Layer;
  groups: Record<string, string[]>;
  select: (ids: string[]) => void;
  setPaused: (p: boolean) => void;
  setSpeed: (s: number) => void;
  setLayer: (l: Layer) => void;
  setGroup: (key: string, ids: string[]) => void;
}
export const useUI = create<UIState>((set) => ({
  selected: ["s0"],
  paused: true,
  speed: 1,
  layer: "standard",
  groups: {},
  select: (ids) => set({ selected: ids }),
  setPaused: (paused) => set({ paused }),
  setSpeed: (speed) => set({ speed }),
  setLayer: (layer) => set({ layer }),
  setGroup: (key, ids) => set((s) => ({ groups: { ...s.groups, [key]: ids } })),
}));
