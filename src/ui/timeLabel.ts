export const timeLabel = (tick: number) =>
  `第 ${Math.floor((tick + 360) / 1440) + 1} 日 · ${String(Math.floor(((tick + 360) % 1440) / 60)).padStart(2, "0")}:${String(tick % 60).padStart(2, "0")}`;
