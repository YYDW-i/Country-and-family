import { useRef, useState, type FormEvent } from "react";
import {
  ChevronRight,
  Eye,
  EyeOff,
  KeyRound,
  Swords,
  UserRound,
  ShieldCheck,
} from "lucide-react";
import type { Login } from "../../electron/access.mjs";
import { version } from "../../package.json";
import titleArt from "../../assets/shanhe-title.png";
import "./titleScreen.css";
import "./login.css";

const errors = {
  invalid: "账号或密码有误，或账号已停用。",
  slow: "请稍候再试。",
  limited: "验证请求过多，请稍后再试。",
  offline: "无法连接 GitHub，请检查网络后重试。",
  untrusted: "账号名单校验失败，请联系管理员。",
};

export function LoginScreen({
  login,
  enter,
}: {
  login: Login;
  enter: () => Promise<void>;
}) {
  const [visible, show] = useState(false);
  const [busy, wait] = useState(false);
  const [error, report] = useState("");
  const secret = useRef<HTMLInputElement>(null);
  const account = useRef<HTMLInputElement>(null);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const input = secret.current!;
    const name = account.current!.value.trim();
    if (!name || !input.value) return report("请填写账号和密码。");
    wait(true);
    show(false);
    report("");
    try {
      const result = await login(name, input.value);
      if (result === "ok") {
        input.value = "";
        try {
          await enter();
        } catch {
          report("游戏资源加载失败，请重新启动。");
        }
        return;
      }
      if (result === "invalid") input.value = "";
      report(errors[result]);
    } catch {
      report(errors.offline);
    } finally {
      wait(false);
      requestAnimationFrame(() => secret.current?.focus());
    }
  }
  return (
    <main className="game-frame frame-home login-screen">
      <section className="title-menu">
        <div className="title-heading">
          <h1>
            <img src={titleArt} alt="山河兵略" />
          </h1>
          <span aria-hidden="true">山河</span>
        </div>
        <form
          onSubmit={submit}
          aria-label="账号登录"
          autoComplete="off"
          aria-busy={busy}
        >
          <h2>账号登录</h2>
          <div className="login-field">
            <label htmlFor="player-account">
              <UserRound />
              账号
            </label>
            <input
              ref={account}
              id="player-account"
              type="text"
              autoFocus
              autoCapitalize="none"
              spellCheck={false}
              autoComplete="off"
              placeholder="请输入游戏账号"
              maxLength={64}
              disabled={busy}
            />
          </div>
          <div className="login-field">
            <label htmlFor="player-secret">
              <KeyRound />
              密码
            </label>
            <input
              ref={secret}
              id="player-secret"
              type={visible ? "text" : "password"}
              spellCheck={false}
              autoComplete="off"
              placeholder="请输入密码"
              maxLength={64}
              disabled={busy}
            />
            <button
              type="button"
              aria-label={visible ? "隐藏密码" : "显示密码"}
              onClick={() => show(!visible)}
              disabled={busy}
            >
              {visible ? <EyeOff /> : <Eye />}
            </button>
          </div>
          <button
            className="title-choice login-submit"
            type="submit"
            disabled={busy}
          >
            <Swords strokeWidth={1.5} />
            <span>{busy ? "正在验证" : "登录游戏"}</span>
            <ChevronRight />
          </button>
          {error ? (
            <p role="alert">{error}</p>
          ) : (
            <p>
              <ShieldCheck size={17} />
              需联网验证，账号由管理员发放
            </p>
          )}
        </form>
      </section>
      <footer className="frame-footer">
        <span>V{version}</span>
      </footer>
    </main>
  );
}
