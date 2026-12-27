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
import type { Account, SignIn } from "../../electron/cloud.mjs";
import { playerMessage } from "./playerMessages";
import { version } from "../../package.json";
import titleArt from "../../assets/shanhe-title.png";
import "./titleScreen.css";
import "./login.css";

export function LoginScreen({
  account: request,
  enter,
}: {
  account: Account;
  enter: (data: SignIn) => Promise<void>;
}) {
  const [register, changeMode] = useState(false);
  const confirm = useRef<HTMLInputElement>(null);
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
    if (register && input.value !== confirm.current?.value)
      return report("两次输入的密码不一致。");
    wait(true);
    show(false);
    report("");
    try {
      const result = await request(register ? "register" : "login", {
        name,
        password: input.value,
      });
      if (!("error" in result)) {
        input.value = "";
        if (confirm.current) confirm.current.value = "";
        try {
          await enter(result);
        } catch (err) {
          await request("logout", undefined).catch(() => {});
          report(
            err instanceof Error && err.message === "locked"
              ? playerMessage("locked")
              : "账号已验证，存档或资源加载失败，请重启游戏。",
          );
        }
        return;
      }
      if (result.error === "invalid") input.value = "";
      report(playerMessage(result.error));
    } catch {
      report(playerMessage("offline"));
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
          aria-label={register ? "注册账号" : "账号登录"}
          autoComplete="off"
          aria-busy={busy}
        >
          <h2>
            {[false, true].map((mode) => (
              <button
                key={String(mode)}
                type="button"
                disabled={busy}
                aria-pressed={register === mode}
                onClick={() => {
                  if (mode === register) return;
                  changeMode(mode);
                  report("");
                  show(false);
                  secret.current!.value = "";
                  account.current?.focus();
                }}
              >
                {mode ? "注册账号" : "账号登录"}
              </button>
            ))}
          </h2>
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
              placeholder={register ? "2～24 字，支持中文" : "请输入游戏账号"}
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
              placeholder={register ? "至少 10 个字符" : "请输入密码"}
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
          {register && (
            <div className="login-field">
              <label htmlFor="player-confirm">
                <KeyRound />
                确认
              </label>
              <input
                id="player-confirm"
                aria-label="确认密码"
                ref={confirm}
                type={visible ? "text" : "password"}
                placeholder="再次输入密码"
                autoComplete="new-password"
                disabled={busy}
                maxLength={64}
              />
            </div>
          )}
          <button
            className="title-choice login-submit"
            type="submit"
            disabled={busy}
          >
            <Swords strokeWidth={1.5} />
            <span>
              {busy ? "正在验证" : register ? "注册并进入" : "登录游戏"}
            </span>
            <ChevronRight />
          </button>
          {error ? (
            <p role="alert">{error}</p>
          ) : (
            <p>
              <ShieldCheck size={17} />
              {register
                ? "联网注册，存档随账号同步"
                : "忘记密码可联系管理员重置"}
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
