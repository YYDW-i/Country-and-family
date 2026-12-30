import { useState, useEffect } from "react";
import {
  Landmark,
  ScrollText,
  Coins,
  Shield,
  Feather,
  Users,
  LogOut,
  X,
} from "lucide-react";
import type { CareerState } from "../types";
import { POSITIONS } from "../catalog";
import {
  bureau,
  command,
  issueDirective,
  civilLevel,
  type Directive,
} from "../departments";
import { militaryAccess } from "../authority";
import { endDuty } from "../workday";
import { officeFunds, seatName, getMandate } from "../mandate";
import { Audience } from "./Visitors";
import { OfficeDesk } from "./OfficeDesk";

const seals = [
  ["奏", "上呈", ScrollText],
  ["吏", "铨选", Users],
  ["户", "钱粮", Coins],
  ["礼", "教化", Feather],
  ["兵", "军令", Shield],
  ["工", "营造", Landmark],
  ["退", "下班", LogOut],
] as const;
type Props = {
  s: CareerState;
  commit: (n: CareerState) => void;
  open: (k: string) => void;
  patch: (p: Partial<CareerState["ui"]>) => void;
};

export function BureauScene({ s, open, patch, commit }: Props) {
  const { military: m, government: g } = s.expansion!,
    civil = !!s.player.positionId;
  const [tab, set] = useState(""),
    [page, show] = useState(""),
    [hint, info] = useState("");
  const level = civilLevel(s),
    b = bureau(s);
  const military =
    !civil || ["请调武官", "征募与裁军", "另立新营"].includes(page);

  const routes: Record<string, string> = {
    我的任书: "appointments",
    请饷备粮: "military",
    请领军职: "military",
    操练出征: "military-orders",
    历月账本: "ledger",
  };
  const menus: Record<string, string[]> = {
    奏: [
      ...(civil
        ? [
            "上奏",
            ...(level === 17 ? ["御前奏对"] : []),
            ...(level >= 16 ? ["中枢施政"] : []),
          ]
        : []),
      ...(m.office ? ["请饷备粮"] : []),
    ],
    吏: [
      ...(civil ? ["推荐人才"] : []),
      "属员任免",
      "调离下属",
      "任职说明",
      ...(civil ? ["我的任书"] : []),
      ...(m.office ? ["请调武官"] : level === 13 ? ["请领军职"] : []),
    ],
    户: [
      "收支表",
      ...(level >= 11 ? ["辖地治理"] : []),
      ...(level === 16 ? [] : ["各地方针", "开仓赈济"]),
      "历月账本",
    ],
    礼: ["延师兴学", "乡里教化"],
    兵: [
      ...([13, 15, 17].includes(level) ? ["前线军需"] : []),
      ...(command(s) ? ["征募与裁军", "请饷备粮", "另立新营", "操练出征"] : []),
    ],
    工: ["安排建造", "招募工匠", "裁减工匠"],
  };
  const visit = (k: string) => {
    info("");
    set("");
    if (routes[k]) {
      show("");
      open(routes[k]);
    } else show(k);
  };
  const close = () => {
    set("");
    show("");
    info("");
  };
  useEffect(() => {
    if (s.ui.panel || (!page && !tab)) return;
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Tab" && page) {
        const focusable = Array.from(
          document.querySelectorAll<HTMLElement>(
            ".desk-veil :is(button,input,select,textarea):not([disabled])",
          ),
        );
        if (focusable.length) {
          const index = focusable.indexOf(
            document.activeElement as HTMLElement,
          );
          if (
            index < 0 ||
            (e.shiftKey ? index === 0 : index === focusable.length - 1)
          ) {
            e.preventDefault();
            focusable[e.shiftKey ? focusable.length - 1 : 0].focus();
          }
        }
      }
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        close();
      }
    };
    window.addEventListener("keydown", esc, true);
    return () => window.removeEventListener("keydown", esc, true);
  }, [page, tab, s.ui.panel]);
  const act = (a: Directive) => {
    try {
      const next = issueDirective(s, a);
      commit(next);
      info(next.history.at(-1)!.text);
      if (a.kind === "请调官吏" || a.kind === "请调武官") show("属员任免");
      return true;
    } catch (e) {
      info((e as Error).message);
      return false;
    }
  };
  const leave = () => commit(endDuty(s));
  return (
    <>
      <div className="estate-ribbon">
        <small>清晨 · {POSITIONS[level]?.name ?? m.office?.title}</small>
        <h2>{civil ? "升堂理事" : "中军帐"}</h2>
      </div>
      <div inert={!!page}>
        {civil && (
          <div className="office-purse" aria-label="衙门库银">
            <Coins size={20} />
            {seatName(s)}库 <strong>{officeFunds(s).toLocaleString()}</strong>{" "}
            两
          </div>
        )}
        {level === 17 && s.month >= getMandate(s).nextReport && (
          <button className="royal-call" onClick={() => visit("御前奏对")}>
            本季御前奏对
          </button>
        )}
        <Audience s={s} patch={patch} />
        {civil && (
          <button
            className="memorial-box"
            aria-label="奏疏"
            onClick={() => visit("奏疏")}
          >
            <ScrollText size={29} />
            <b>奏疏</b>
          </button>
        )}
        {tab && <div className="seal-dismiss" onClick={close} />}
        <nav className="bureau-seals" aria-label="衙署各司">
          {seals
            .filter(([name]) =>
              name === "兵"
                ? level === 13 || command(s)
                : level === 16
                  ? ["奏", "户", "退"].includes(name)
                  : civil || ["奏", "吏", "退"].includes(name),
            )
            .map(([name, sub, Icon]) => (
              <div key={name} className="seal-holder">
                {name === tab && (
                  <div
                    className="seal-menu"
                    role="group"
                    aria-label={name + "司"}
                  >
                    {menus[name].map((k) => (
                      <button key={k} onClick={() => visit(k)}>
                        {k}
                      </button>
                    ))}
                    <button onClick={close}>取消</button>
                  </div>
                )}
                <button
                  aria-label={name}
                  aria-expanded={name !== "退" ? name === tab : undefined}
                  title={name === "退" ? "封印退堂，转入晌午" : sub}
                  onClick={() => {
                    if (name === "退") leave();
                    else set(name === tab ? "" : name);
                  }}
                >
                  <Icon size={16} />
                  <b>{name}</b>
                  <small>{sub}</small>
                </button>
              </div>
            ))}
        </nav>
      </div>
      {page && (
        <div
          className="desk-veil"
          onMouseDown={(e) => {
            if (e.currentTarget === e.target) close();
          }}
        >
          <section
            className="council"
            role="dialog"
            aria-label={page}
            data-page={page}
          >
            <header>
              <small>{POSITIONS[level]?.name ?? m.office?.title}</small>
              <h2>{page}</h2>
              <span>
                {military ? "军费" : seatName(s) + "库"}{" "}
                {(military
                  ? s.treasury.military
                  : officeFunds(s)
                ).toLocaleString()}{" "}
                两
              </span>
              <button aria-label="合卷" onClick={close} autoFocus>
                <X size={18} />
              </button>
            </header>
            <div className="desk-body">
              <OfficeDesk
                key={page}
                s={s}
                page={page}
                visit={visit}
                act={act}
                commit={commit}
                patch={patch}
              />
            </div>
            <footer role="status">
              {hint ||
                (page === "属员任免"
                  ? "在册 " +
                    b.staff.length +
                    " / 12 人，选中属员后按任书授职。"
                  : page === "奏疏"
                    ? "各房实录与回执在此呈阅。清晨来人请在堂上接见。"
                    : "清晨同办，合卷后可继续理事。")}
            </footer>
          </section>
        </div>
      )}
    </>
  );
}
