import { heroines, storyWoman } from "../encounters";
import { portraitForPerson, portraits } from "./assets";
import type { CareerPerson } from "../types";
const atlas = heroines.filter((h) => h.id !== "person-1");
type Face = Pick<CareerPerson, "id" | "name"> &
  Partial<Pick<CareerPerson, "historical" | "age">>;
export function PersonPortrait({ person: p }: { person: Face }) {
  const age = p.age ?? 25,
    woman = storyWoman(p) || p.id === "mother";
  const tile =
    p.id === "guard"
      ? 6
      : p.id === "examiner"
        ? 7
        : age < 3
          ? 4
          : age < 18
            ? 5
            : woman
              ? age >= 65
                ? 2
                : age >= 50
                  ? 1
                  : age >= 35
                    ? 0
                    : -1
              : !p.historical && age < 31
                ? 3
                : -1;
  if (tile >= 0)
    return (
      <span
        className="local-portrait"
        role="img"
        aria-label={p.name + "肖像"}
        style={{
          backgroundImage: "url(" + portraits.generations + ")",
          backgroundSize: "403% 202%",
          backgroundPosition:
            (tile % 4) * 33.1 + 0.35 + "% " + (tile < 4 ? "0.5%" : "99.5%"),
        }}
      />
    );
  const i = woman ? atlas.findIndex((h) => h.id === p.id) : -1;
  if (i < 0)
    return (
      <img
        src={
          woman
            ? portraits["ordinary-scholar"]
            : age >= 50
              ? portraits["ordinary-elder"]
              : p.historical
                ? portraitForPerson(p)
                : portraits[age >= 40 ? "ordinary-artisan" : "ordinary-clerk"]
        }
        alt={p.name + "肖像"}
      />
    );
  return (
    <span
      role="img"
      aria-label={p.name + "肖像"}
      className="local-portrait"
      style={{
        backgroundImage: "url(" + portraits.encounters + ")",
        backgroundPosition:
          [0.4, 50, 99.6][i % 3] + "% " + (i < 3 ? "0.6%" : "99.4%"),
      }}
    />
  );
}
