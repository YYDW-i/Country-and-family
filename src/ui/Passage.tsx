import { useEffect, useState } from "react";
import { Feather, Map, Swords } from "lucide-react";

const seals = {
  free: ["自由生涯", "山 河 入 卷", Feather],
  world: ["三国天下", "群 雄 并 起", Map],
  deployment: ["诸军列阵", "奉 令 出 征", Swords],
} as const;

export function Passage({ scene }: { scene: keyof typeof seals }) {
  const [active, show] = useState(true);
  const [title, subtitle, Icon] = seals[scene];
  useEffect(() => {
    const timer = window.setTimeout(() => show(false), 1000);
    return () => window.clearTimeout(timer);
  }, []);
  if (!active) return null;
  return (
    <div
      className={"mode-passage " + scene}
      aria-hidden="true"
      onAnimationEnd={(e) => {
        if (e.target === e.currentTarget) show(false);
      }}
    >
      <div>
        <span />
        <Icon size={30} />
        <span />
      </div>
      <strong>{title}</strong>
      <small>{subtitle}</small>
    </div>
  );
}
