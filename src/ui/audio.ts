let ctx: AudioContext | undefined,
  enabled = localStorage.getItem("shanhe-sound") === "1";
export const soundEnabled = () => enabled;
export function setSoundEnabled(value: boolean) {
  enabled = value;
  localStorage.setItem("shanhe-sound", String(value ? 1 : 0));
  if (value) playDrum();
}
export function playDrum() {
  if (!enabled) return;
  try {
    ctx ??= new AudioContext();
    void ctx.resume();
    const osc = ctx.createOscillator(),
      gain = ctx.createGain(),
      t = ctx.currentTime;
    osc.frequency.setValueAtTime(110, t);
    osc.frequency.exponentialRampToValueAtTime(38, t + 0.22);
    gain.gain.setValueAtTime(0.14, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.31);
  } catch {
    /* 设备无音频时保持可玩 */
  }
}
