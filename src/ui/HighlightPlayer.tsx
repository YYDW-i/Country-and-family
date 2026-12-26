import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Clapperboard, Download, Pause, Play, RotateCcw } from "lucide-react";
import type { GameMap } from "../core/types";
import type { Highlight } from "../systems/battleHighlights";
import { createFilm, FILM_DURATION } from "../rendering/highlightFilm";
import { timeLabel } from "./timeLabel";

const canExport =
  typeof MediaRecorder !== "undefined" &&
  typeof HTMLCanvasElement !== "undefined" &&
  !!HTMLCanvasElement.prototype.captureStream &&
  MediaRecorder.isTypeSupported("video/webm");

function stopRecording(recorder: MediaRecorder) {
  if (recorder.state !== "inactive") recorder.stop();
  recorder.stream.getTracks().forEach((track) => track.stop());
}

export function HighlightPlayer({
  map,
  title,
  clips,
  autoplay,
  locate,
}: {
  map: GameMap;
  title: string;
  clips: Highlight[];
  autoplay: boolean;
  locate?: (tick: number) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const paint = useRef<ReturnType<typeof createFilm> | null>(null);
  const [index, select] = useState(0);
  const [ms, seek] = useState(0);
  const [playing, play] = useState(autoplay);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");
  const recording = useRef<MediaRecorder | null>(null);
  const clip = clips[index];

  useLayoutEffect(() => {
    paint.current = createFilm(canvas.current!, map, title);
    return () => {
      paint.current = null;
    };
  }, [map, title]);
  useLayoutEffect(() => {
    paint.current?.(clip, ms);
  }, [map, title, clip, ms]);
  useEffect(() => {
    if (!playing) return;
    let stamp = performance.now();
    let frame = requestAnimationFrame(advance);
    function advance(now: number) {
      const elapsed = now - stamp;
      if (elapsed >= 1000 / 30) {
        stamp = now;
        seek((t) =>
          Math.min(t + Math.round(Math.min(125, elapsed)), FILM_DURATION),
        );
      }
      frame = requestAnimationFrame(advance);
    }
    return () => cancelAnimationFrame(frame);
  }, [playing]);
  useEffect(() => {
    if (ms === FILM_DURATION) {
      play(false);
      if (recording.current) stopRecording(recording.current);
    }
  }, [ms]);
  useEffect(
    () => () => {
      const recorder = recording.current;
      recording.current = null;
      if (recorder) stopRecording(recorder);
    },
    [],
  );

  function startClip(i: number) {
    select(i);
    seek(0);
    play(true);
    setError("");
  }
  function exportFilm() {
    if (!canvas.current || recording.current) return;
    let stream: MediaStream | undefined;
    const failed = () => {
      stream?.getTracks().forEach((track) => track.stop());
      recording.current = null;
      setExporting(false);
      setError("视频导出失败，仍可在战报中播放。");
    };
    try {
      paint.current?.(clip, 0);
      stream = canvas.current.captureStream(25);
      const recorder = new MediaRecorder(stream, { mimeType: "video/webm" });
      const chunks: Blob[] = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data);
      };
      recorder.onerror = failed;
      recorder.onstop = () => {
        if (recording.current !== recorder) return; // closed before export finished
        if (!chunks.length) return failed();
        const url = URL.createObjectURL(
          new Blob(chunks, { type: "video/webm" }),
        );
        const link = document.createElement("a");
        link.download = "山河兵略-" + map.id + "-高光" + (index + 1) + ".webm";
        link.href = url;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        recording.current = null;
        setExporting(false);
      };
      recording.current = recorder;
      recorder.start();
      setExporting(true);
      startClip(index);
    } catch {
      failed();
    }
  }

  const ended = ms === FILM_DURATION;
  const toggle = () => (ended ? startClip(index) : play(!playing));
  const buttonName = ended ? "重播高光" : playing ? "暂停高光" : "播放高光";
  return (
    <section className="highlights" aria-label="战役高光">
      <div className="film-stage">
        <canvas
          ref={canvas}
          width={960}
          height={540}
          aria-label="战役高光画面"
          role="img"
          onClick={() => {
            if (!exporting) toggle();
          }}
        />
        <div className="film-controls">
          <button
            disabled={exporting}
            aria-label={buttonName}
            title={buttonName}
            onClick={toggle}
          >
            {ended ? (
              <RotateCcw size={18} />
            ) : playing ? (
              <Pause size={18} />
            ) : (
              <Play size={18} />
            )}
          </button>
          <input
            type="range"
            aria-label="高光进度"
            min="0"
            max={FILM_DURATION}
            value={ms}
            disabled={exporting}
            aria-valuetext={(ms / 1000).toFixed(1) + "秒"}
            onChange={(e) => {
              play(false);
              seek(+e.target.value);
            }}
          />
          <span>
            {(ms / 1000).toFixed(1)} / {FILM_DURATION / 1000} 秒
          </span>
          <button
            disabled={exporting}
            aria-label="从头播放"
            title="从头播放"
            onClick={() => startClip(index)}
          >
            <RotateCcw size={17} />
          </button>
          {canExport && (
            <button
              className="export-film"
              disabled={exporting}
              onClick={exportFilm}
              title="将当前片段保存为 WebM 视频"
            >
              <Download size={16} />
              {exporting ? "导出中" : "导出视频"}
            </button>
          )}
        </div>
        {error && <p role="alert">{error}</p>}
      </div>
      <div className="film-index">
        <h3>
          <Clapperboard size={19} />
          战役高光{" "}
          <small>
            {index + 1} / {clips.length}
          </small>
        </h3>
        <div className="film-list">
          {clips.map((s, i) => (
            <button
              key={i}
              onClick={() => startClip(i)}
              disabled={exporting}
              aria-pressed={index === i}
              className={s.tone}
            >
              <strong>{s.title}</strong>
              <time>{timeLabel(s.tick).replace(/ /g, "")}</time>
              <span title={s.detail}>{s.detail}</span>
            </button>
          ))}
        </div>
        {locate && (
          <button
            disabled={exporting}
            onClick={() => {
              play(false);
              locate(clip.tick);
            }}
          >
            定位战况曲线
          </button>
        )}
        <p>按当时可见军情重现，战损统计覆盖全场。</p>
      </div>
    </section>
  );
}
