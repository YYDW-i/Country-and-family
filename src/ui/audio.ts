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
// A short stick impact and inharmonic drumhead modes. Keep midrange energy
// so the strike remains audible even on small laptop speakers.
function drum(ctx: AudioContext) {
  const buffer = ctx.createBuffer(
    1,
    Math.ceil(ctx.sampleRate * 0.95),
    ctx.sampleRate,
  );
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) {
    const t = i / ctx.sampleRate;
    const phase = 2 * Math.PI * (104 * t + 2.7 * (1 - Math.exp(-38 * t)));
    const body =
      0.54 * Math.sin(phase) * Math.exp(-5.5 * t) +
      0.34 * Math.sin(phase * 1.61) * Math.exp(-7 * t) +
      0.27 * Math.sin(phase * 2.17) * Math.exp(-10 * t) +
      0.18 * Math.sin(phase * 3.16) * Math.exp(-14 * t);
    const strike = (Math.random() * 2 - 1) * 0.21 * Math.exp(-75 * t);
    data[i] =
      Math.tanh(1.4 * (body + strike)) * Math.min(1, t * 600, (0.95 - t) * 30);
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
          [0.32, 1.12, 0.68],
          [0.65, 0.9, 1],
        ]
      : [[0, 1, 1]]) {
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
