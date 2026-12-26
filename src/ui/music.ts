import lotus from "../../assets/audio/lotus-pond.ogg";
import dragon from "../../assets/audio/dragon-dance.ogg";

const score = { field: lotus, battle: dragon };
type Scene = keyof typeof score;
export type MusicMode = Scene | "auto";
let enabled = localStorage.getItem("shanhe-bgm") === "1";
const saved = localStorage.getItem("shanhe-track");
let mode: MusicMode = saved === "field" || saved === "battle" ? saved : "auto";
const savedVolume = Number(localStorage.getItem("shanhe-bgm-volume"));
let volume =
  Number.isInteger(savedVolume) && savedVolume >= 1 && savedVolume <= 100
    ? savedVolume
    : 35;
let scene: Scene = "field",
  context: AudioContext | undefined;
let voice:
  { source: AudioBufferSourceNode; gain: GainNode; track: Scene } | undefined;
let loading: Scene | undefined,
  serial = 0;
let issue = false;
const observers = new Set<() => void>();
function error(value: boolean) {
  issue = value;
  observers.forEach((fn) => fn());
}
export const audioIssue = () => issue;
export function observeIssue(fn: () => void) {
  observers.add(fn);
  return () => {
    observers.delete(fn);
  };
}
export const musicEnabled = () => enabled;
export const musicVolume = () => volume;
export const musicMode = () => mode;
const level = (track: Scene) =>
  (volume / 100) * (track === "battle" ? 0.62 : 1);

function fadeOut() {
  if (!voice || !context) return;
  const t = context.currentTime;
  voice.gain.gain.setTargetAtTime(0, t, 0.045);
  voice.source.stop(t + 0.24);
  voice = undefined;
}
async function sync() {
  const track = mode === "auto" ? scene : mode;
  if (!enabled) {
    serial++;
    loading = undefined;
    fadeOut();
    error(false);
    return;
  }
  if (loading === track) return;
  const token = ++serial;
  loading = track;
  try {
    context ??= new AudioContext();
    const ctx = context;
    if (ctx.state !== "running") await ctx.resume();
    if (token !== serial || voice?.track === track) return;
    const file = await fetch(score[track]);
    if (!file.ok) throw Error("资源缺失");
    const buffer = await ctx.decodeAudioData(await file.arrayBuffer());
    if (token !== serial) return;
    const source = ctx.createBufferSource(),
      gain = ctx.createGain();
    source.buffer = buffer;
    source.loop = true;
    source.connect(gain).connect(ctx.destination);
    gain.gain.value = 0;
    gain.gain.setTargetAtTime(level(track), ctx.currentTime, 0.18);
    fadeOut();
    source.start();
    voice = { source, gain, track };
    error(false);
  } catch {
    if (token === serial) error(true);
  } finally {
    if (token === serial) loading = undefined;
  }
}
export function setMusicScene(value: Scene) {
  scene = value;
  if (enabled) void sync();
}
export function setMusicEnabled(value: boolean) {
  enabled = value;
  localStorage.setItem("shanhe-bgm", value ? "1" : "0");
  void sync();
}
export function setMusicVolume(value: number) {
  volume = value;
  localStorage.setItem("shanhe-bgm-volume", String(value));
  if (voice && context)
    voice.gain.gain.setTargetAtTime(
      level(voice.track),
      context.currentTime,
      0.025,
    );
}
export function setMusicMode(value: MusicMode) {
  mode = value;
  localStorage.setItem("shanhe-track", value);
  if (enabled) void sync();
}
// Restore in the first user gesture, including keyboard-only navigation.
export function restoreMusic() {
  const unlock = () => {
    if (enabled) void sync();
    window.removeEventListener("pointerdown", unlock);
    window.removeEventListener("keydown", unlock);
  };
  window.addEventListener("pointerdown", unlock);
  window.addEventListener("keydown", unlock);
}
