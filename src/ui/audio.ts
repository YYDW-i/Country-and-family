let context: AudioContext | undefined;
let master: GainNode | undefined, sample: AudioBuffer | undefined;
let enabled = localStorage.getItem("shanhe-sound") === "1";
const saved = Number(localStorage.getItem("shanhe-volume") ?? 75);
let volume = Number.isFinite(saved) && saved >= 1 && saved <= 100 ? saved : 75;
export const soundEnabled = () => enabled;
export const soundVolume = () => volume;
const playing = new Set<AudioBufferSourceNode>();
export function setSoundVolume(percent: number) {
  volume = percent;
  localStorage.setItem("shanhe-volume", String(percent));
  if (master && context)
    master.gain.setTargetAtTime(volume / 100, context.currentTime, 0.015);
}
export function setSoundEnabled(value: boolean) {
  enabled = value;
  localStorage.setItem("shanhe-sound", value ? "1" : "0");
  if (!enabled) for (const source of playing) source.stop();
}
// A felt beater with a short thump, a skin overtone and a filtered attack.
function drum(ctx: AudioContext) {
  const buffer = ctx.createBuffer(
    1,
    Math.ceil(ctx.sampleRate * 0.56),
    ctx.sampleRate,
  );
  const data = buffer.getChannelData(0);
  let noise = 0;
  for (let i = 0; i < data.length; i++) {
    const t = i / ctx.sampleRate;
    const phase = 2 * Math.PI * (82 * t + 0.58 * (1 - Math.exp(-52 * t)));
    const body =
      0.71 * Math.sin(phase) * Math.exp(-9 * t) +
      0.32 * Math.sin(phase * 1.56) * Math.exp(-14 * t) +
      0.14 * Math.sin(phase * 2.11) * Math.exp(-20 * t);
    noise += (Math.random() * 2 - 1 - noise) * 0.19;
    const strike = noise * 0.38 * Math.exp(-65 * t);
    data[i] = (body + strike) * Math.min(1, t * 410, (0.56 - t) * 32);
  }
  return buffer;
}
export async function playDrum(preview = false) {
  if (!enabled) return false;
  try {
    if (!context || context.state === "closed") {
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = volume / 100;
      master.connect(context.destination);
      sample = undefined;
    }
    const ctx = context;
    if (ctx.state !== "running") await ctx.resume();
    if (!enabled || ctx.state !== "running") return false;
    sample ??= drum(ctx);
    const start = ctx.currentTime;
    for (const [delay, pitch, gain] of preview
      ? [
          [0, 1, 1],
          [0.31, 0.95, 0.82],
        ]
      : [[0, 1, 0.72]]) {
      const source = ctx.createBufferSource(),
        level = ctx.createGain();
      source.buffer = sample;
      source.playbackRate.value = pitch;
      level.gain.value = gain;
      source.connect(level).connect(master!);
      playing.add(source);
      source.onended = () => playing.delete(source);
      source.start(start + delay);
    }
    return true;
  } catch {
    return false;
  }
}
