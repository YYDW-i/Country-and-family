import { useState, type ReactNode } from "react";
import { caseFor } from "../hearings";
import { petitionFor } from "../petitions";
import type { CareerState } from "../types";
import { PersonPortrait } from "./PersonPortrait";
import { backgrounds, portraits } from "./assets";
export function PrologueScene({
  s,
  children,
}: {
  s: CareerState;
  children: ReactNode;
}) {
  const [step, go] = useState(() =>
      s.ui.panel === "tasks" && s.ui.draft.answer !== "" ? 2 : 0,
    ),
    id = s.ui.draft.taskId;
  const docket =
      s.ui.panel === "government"
        ? s.expansion?.government.dockets.find((x) => x.id === id)
        : undefined,
    task =
      s.ui.panel === "tasks" ? s.tasks.find((x) => x.id === id) : undefined,
    hearing = s.ui.panel === "hearing" ? caseFor(s.month) : undefined;
  if ((!hearing && !docket && !task) || step > 1) return <>{children}</>;
  const petition = petitionFor(task);
  const title = hearing?.title ?? docket?.title ?? task!.title;
  const line =
    docket?.dialogue ??
    (hearing
      ? "堂外鼓响三声，原被告都候在阶下。还请大人听听两家各有何说。"
      : petition
        ? String(petition[3])
        : "三张凭据都带来了。过手的人说一笔不少，可总数却对不上。");
  const art = /粮|账|卷/.test(title)
    ? portraits.archives
    : /堤|河|水/.test(title)
      ? backgrounds.river
      : backgrounds.office;
  return (
    <section
      className="official-story"
      style={{ backgroundImage: "url(" + art + ")" }}
    >
      <article key={step}>
        <PersonPortrait
          person={{
            name: docket?.speaker ?? "书吏",
            id: hearing ? "guard" : "caller",
            age: 39,
          }}
        />
        <div>
          <small>
            {step ? s.player.name : (docket?.speaker ?? "堂下禀报")}　／　
            {title}
          </small>
          <p>
            {step
              ? hearing
                ? "传两造上堂。证言、物证逐一核对，莫让一面之词误了人。"
                : docket
                  ? "将卷宗呈上。待看过前因后果，再作批示。"
                  : "账可重核，百姓误不得。取原件来，当面查验。"
              : line}
          </p>
          <button onClick={() => go(step + 1)}>
            {step ? "亲自办理" : "听下去"}
          </button>
          {!step && <button onClick={() => go(2)}>直接阅卷</button>}
        </div>
      </article>
    </section>
  );
}
