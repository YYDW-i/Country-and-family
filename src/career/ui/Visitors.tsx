import { festivalMonth, festivals } from "../festivals";
import type { CareerState } from "../types";
import type { LifeEvent } from "../lifeTypes";
import { eventTemplate } from "../eventCatalog";
import { visitorFace, audience } from "../visitors";
import { caseFor, hearingFor } from "../hearings";
import { petitionFor } from "../petitions";
import { PersonPortrait } from "./PersonPortrait";

type Patch = (p: Partial<CareerState["ui"]>) => void;
export function GuestPin({
  s,
  e,
  patch,
}: {
  s: CareerState;
  e: LifeEvent;
  patch: Patch;
}) {
  const t = eventTemplate(e.templateId)!;
  const person = visitorFace(s, e);
  return (
    <button
      className="story-pin"
      title={
        person.name +
        " · " +
        t.description +
        "　" +
        (e.deadline === s.month
          ? "本月截止"
          : "还余 " + (e.deadline - s.month) + " 月")
      }
      onClick={() =>
        patch({ panel: "events", draft: { ...s.ui.draft, taskId: e.id } })
      }
    >
      <PersonPortrait person={person} />
      <b>{t.title}</b>
    </button>
  );
}
export function Audience({ s, patch }: { s: CareerState; patch: Patch }) {
  return (
    <aside aria-label="今晨来人" className="callers">
      {audience(s).ids.map((id) => {
        const fair = festivalMonth(s);
        if (fair && id === fair)
          return s.expansion!.government.affairs?.festival ===
            s.month ? null : (
            <button
              key={id}
              className="story-pin"
              aria-label={festivals[fair]}
              onClick={() => patch({ panel: fair })}
            >
              <PersonPortrait
                person={{ id: "caller", name: "里正", age: 35 }}
              />
              <b>{festivals[fair]}</b>
            </button>
          );
        const e = s.expansion!.life.events.find((x) => x.id === id);
        if (e)
          return e.status === "open" ? (
            <GuestPin key={id} s={s} e={e} patch={patch} />
          ) : null;
        const d = s.expansion!.government.dockets.find((d) => d.id === id);
        if (d)
          return ["pending", "overdue"].includes(d.status) &&
            d.officeId === s.player.positionId ? (
            <button
              key={id}
              className="story-pin"
              data-panel="government"
              title={d.title}
              onClick={() =>
                patch({
                  panel: "government",
                  draft: { ...s.ui.draft, taskId: id },
                })
              }
            >
              <PersonPortrait
                person={{
                  id: d.kind === "patrol" ? "guard" : "scribe",
                  age: 39,
                  name: d.speaker,
                }}
              />
              <b>{d.title.split(" · ")[0].slice(0, 7)}</b>
            </button>
          ) : null;
        const t = s.tasks.find((x) => x.id === id),
          isCase = id === "hearing",
          supply = id === "quartermaster";
        if (
          isCase
            ? hearingFor(s).filed
            : !supply &&
              (!t || !["pending", "overdue", "review"].includes(t.status))
        )
          return null;
        const name = supply
          ? "军需禀报"
          : isCase
            ? "击鼓鸣冤"
            : petitionFor(t)
              ? "乡民求见"
              : "账房禀报";
        return (
          <button
            key={id}
            aria-label={name}
            data-panel={isCase ? "hearing" : supply ? "military" : "tasks"}
            title={isCase ? caseFor(s.month).title : (t?.title ?? "军需簿")}
            className="story-pin"
            onClick={() =>
              patch(
                t
                  ? {
                      panel: "tasks",
                      draft: {
                        ...s.ui.draft,
                        taskId: t.id,
                        answer:
                          s.ui.draft.taskId === t.id ? s.ui.draft.answer : "",
                      },
                    }
                  : { panel: isCase ? "hearing" : "military" },
              )
            }
          >
            <PersonPortrait
              person={{
                id: supply ? "guard" : "caller",
                age: isCase ? 56 : 40,
                name,
              }}
            />
            <b>{name}</b>
          </button>
        );
      })}
    </aside>
  );
}

export function TrailPin({ s, patch }: { s: CareerState; patch: Patch }) {
  if (
    s.expansion?.government.affairs?.explored === s.month ||
    !s.ap ||
    s.expansion?.life.ending
  )
    return null;
  return (
    <button
      className="story-pin"
      title="循着古道舆图，在山中寻找信物"
      aria-label="古道寻珍"
      onClick={() => patch({ panel: "treasure-trail" })}
    >
      <PersonPortrait person={{ id: "caller", age: 65, name: "采药翁" }} />
      <b>古道寻珍</b>
    </button>
  );
}
