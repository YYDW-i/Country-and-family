import { useState } from "react";
import {
  playDrum,
  soundEnabled,
  soundVolume,
  setSoundEnabled,
  setSoundVolume,
} from "./audio";
export function SoundSettings() {
  const [sound, setSound] = useState(soundEnabled);
  const [volume, change] = useState(soundVolume);
  const [failed, fail] = useState(false);
  const preview = async () => fail(!(await playDrum(true)));
  return (
    <div className="drum-settings">
      <label className="sound-setting">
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
        开启军令鼓音
      </label>
      <label>
        鼓声音量
        <input
          type="range"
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
    </div>
  );
}
