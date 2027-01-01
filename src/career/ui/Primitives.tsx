import { backgrounds, portraits } from "./assets";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { X, ChevronRight } from "lucide-react";

export function WorkWindow({
  title,
  subtitle,
  onClose,
  children,
  wide = false,
  immersive,
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
  immersive?: string;
}) {
  const painting = title.includes("卷宗")
    ? portraits.archives
    : title.includes("家书")
      ? backgrounds.home
      : /将|战役|军令/.test(title)
        ? portraits.watchfire
        : /任用|生涯终章|月末/.test(title)
          ? backgrounds.court
          : /预算|行旅/.test(title)
            ? backgrounds.river
            : /会面|游艺|世事|请托/.test(title)
              ? backgrounds.town
              : backgrounds.office;
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const node = ref.current!;
    node.focus();
    const trap = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        closeRef.current();
      }
      if (event.key !== "Tab") return;
      const elements = [
        ...node.querySelectorAll<HTMLElement>(
          'button:not(:disabled),input:not(:disabled),select,textarea,[tabindex="0"]',
        ),
      ].filter((x) => x.getClientRects().length);
      if (!elements.length) {
        event.preventDefault();
        return;
      }
      const first = elements[0],
        last = elements.at(-1)!;
      if (
        event.shiftKey &&
        (document.activeElement === first || document.activeElement === node)
      ) {
        event.preventDefault();
        last.focus();
      } else if (
        !event.shiftKey &&
        (document.activeElement === last || document.activeElement === node)
      ) {
        event.preventDefault();
        first.focus();
      }
    };
    node.addEventListener("keydown", trap);
    return () => {
      node.removeEventListener("keydown", trap);
      if (previous?.isConnected) previous.focus();
    };
  }, []);
  return (
    <div
      className="career-shade"
      data-immersive={immersive}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className={`career-window ${wide ? "wide" : ""}`}
      >
        <header
          style={{
            backgroundImage:
              "linear-gradient(93deg,#102f2af7 4%,#1e3c32d9 38%,#14292550 78%,#102923b8),url(" +
              painting +
              ")",
          }}
        >
          <div>
            <small>{subtitle ?? "大晟 · 临川官署"}</small>
            <h2>{title}</h2>
          </div>
          <button
            className="career-icon"
            onClick={onClose}
            aria-label="关闭工作窗"
          >
            <X size={22} />
          </button>
        </header>
        <div
          className="career-window-body"
          style={
            { "--painting": "url(" + painting + ")" } as React.CSSProperties
          }
        >
          {children}
        </div>
      </section>
    </div>
  );
}

export function Dialogue({
  name,
  role,
  lines,
  actions,
}: {
  name: string;
  role: string;
  lines: string[];
  actions?: ReactNode;
}) {
  const [line, setLine] = useState(0),
    [count, setCount] = useState(0);
  const value = lines[line] ?? lines[0];
  useEffect(() => {
    setLine(0);
    setCount(0);
  }, [lines.join("|")]);
  useEffect(() => {
    if (count >= value.length) return;
    const timer = setTimeout(() => setCount((c) => c + 2), 22);
    return () => clearTimeout(timer);
  }, [count, value]);
  const next = () => {
    if (count < value.length) setCount(value.length);
    else if (line < lines.length - 1) {
      setLine(line + 1);
      setCount(0);
    } else {
      setLine(0);
      setCount(0);
    }
  };
  return (
    <div className="career-dialogue">
      <div className="career-speaker">
        <span>{name}</span>
        <small>{role}</small>
      </div>
      <button className="career-speech" onClick={next} aria-label="继续对话">
        <span>
          {value.slice(0, count)}
          <i aria-hidden="true" />
        </span>
        <ChevronRight size={18} />
      </button>
      <div className="career-dialogue-actions">
        {actions}
        <button onClick={() => setCount(value.length)}>跳过文字</button>
        <small>
          {line + 1} / {lines.length} ·{" "}
          {line + 1 === lines.length ? "点击重读" : "点击对话继续"}
        </small>
      </div>
    </div>
  );
}

const months = [
  "正月",
  "二月",
  "三月",
  "四月",
  "五月",
  "六月",
  "七月",
  "八月",
  "九月",
  "十月",
  "冬月",
  "腊月",
];
export const dateLabel = (month: number) =>
  `景和${Math.floor((month - 1) / 12) + 1}年 · ${months[(month - 1) % 12]}`;
export const signed = (n: number) => `${n >= 0 ? "+" : ""}${n}`;
