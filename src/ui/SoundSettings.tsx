import { useState, useSyncExternalStore } from "react";
import { Music2, Drum } from "lucide-react";
import {
  playDrum,
  soundEnabled,
  soundVolume,
  setSoundEnabled,
  setSoundVolume,
} from "./audio";
import {
  musicEnabled,
  musicVolume,
  musicMode,
  setMusicEnabled,
  setMusicMode,
  setMusicVolume,
  audioIssue,
  observeIssue,
  type MusicMode,
} from "./music";
export function SoundSettings() {
  const [sound, setSound] = useState(soundEnabled);
  const [volume, change] = useState(soundVolume);
  const [music, enable] = useState(musicEnabled);
  const [level, mix] = useState(musicVolume);
  const [choice, choose] = useState(musicMode);
  const [failed, fail] = useState(false);
  const musicError = useSyncExternalStore(observeIssue, audioIssue);
  const preview = async () => fail(!(await playDrum(true)));
  return (
    <div className="audio-scroll">
      <section>
        <label className="audio-toggle">
          <Music2 />
          开启背景音乐
          <input
            type="checkbox"
            checked={music}
            onChange={(e) => {
              enable(e.target.checked);
              setMusicEnabled(e.target.checked);
            }}
          />
        </label>
        <label>
          音乐音量
          <input
            type="range"
            aria-label="音乐音量"
            min={1}
            max={100}
            value={level}
            onChange={(e) => {
              mix(+e.target.value);
              setMusicVolume(+e.target.value);
            }}
          />
          <output>{level}%</output>
        </label>
        <label>
          背景曲目
          <select
            aria-label="背景曲目"
            value={choice}
            onChange={(e) => {
              const next = e.target.value as MusicMode;
              choose(next);
              setMusicMode(next);
            }}
          >
            <option value="auto">随场景切换</option>
            <option value="field">荷塘 · Lotus Pond</option>
            <option value="battle">龙舞 · Dragon Dance</option>
          </select>
        </label>
        {music && musicError && (
          <p role="alert">未能播放配乐，请检查游戏文件或输出设备。</p>
        )}
      </section>
      <section>
        <label className="audio-toggle">
          <Drum />
          开启军令鼓音
          <input
            type="checkbox"
            checked={sound}
            onChange={(e) => {
              const value = e.target.checked;
              setSoundEnabled(value);
              setSound(value);
              if (value) void preview();
            }}
          />
        </label>
        <label>
          鼓声音量
          <input
            type="range"
            aria-label="鼓声音量"
            min={1}
            max={100}
            value={volume}
            onChange={(e) => {
              change(+e.target.value);
              setSoundVolume(+e.target.value);
            }}
          />
          <output>{volume}%</output>
        </label>
        <button disabled={!sound} onClick={preview}>
          试听战鼓
        </button>
        {sound && failed && (
          <p role="alert">音频设备未就绪，请检查输出设备并重新试听。</p>
        )}
      </section>
    </div>
  );
}
