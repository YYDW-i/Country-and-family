import { heroines, storyWoman } from "../encounters";
import { portraitForPerson, portraits } from "./assets";
import type { CareerPerson } from "../types";
import "./townLife.css";
const atlas = heroines.filter((h) => h.id !== "person-1");
type Face = Pick<CareerPerson, "id" | "name"> &
  Partial<Pick<CareerPerson, "historical" | "age">> & {
    gender?: "male" | "female";
  };
export function PersonPortrait({
  person: p,
  martial = false,
}: {
  person: Face;
  martial?: boolean;
}) {
  const age = p.age ?? 25,
    decade = Math.floor(age / 10),
    woman = !!storyWoman(p) || p.id === "mother" || p.gender === "female";
  // 名臣保留本人专属画像。年龄分段还控制发色、色调和面部对比度。
  const grey = Math.max(0, decade - 3);
  const filter =
    "saturate(" +
    Math.max(0.2, 1.13 - decade * 0.08) +
    ") contrast(" +
    (1 + Math.min(8, grey) * 0.038) +
    ") brightness(" +
    (1 + Math.min(8, grey) * 0.024) +
    ")";
  const tile =
    age < 3
      ? 4
      : age < 10
        ? 5
        : age < 18
          ? woman
            ? -1
            : 3
          : p.historical
            ? -1
            : woman
              ? decade >= 6
                ? 2
                : decade >= 5
                  ? 1
                  : decade >= 4
                    ? 0
                    : -1
              : p.id === "guard" || (martial && decade === 4)
                ? 6
                : p.id === "examiner" || decade === 5
                  ? 7
                  : decade <= 2 && !martial
                    ? 3
                    : -1;
  if (tile >= 0)
    return (
      <span
        className="local-portrait generation"
        data-decade={decade}
        role="img"
        aria-label={p.name + "肖像"}
        style={{
          filter,
          backgroundImage: "url(" + portraits.generations + ")",
          backgroundSize: "403% 202%",
          backgroundPosition:
            (tile % 4) * 33.1 + 0.35 + "% " + (tile < 4 ? "0.5%" : "99.5%"),
        }}
      />
    );
  const i =
    woman && age >= 18
      ? p.id.startsWith("resident-")
        ? (Math.floor(Number(p.id.slice(9)) / 2) +
            Math.floor(Number(p.id.slice(9)) / 12)) %
          6
        : atlas.findIndex((h) => h.id === p.id)
      : -1;
  if (i < 0)
    return (
      <img
        src={
          p.historical
            ? portraitForPerson(p)
            : woman
              ? portraits["ordinary-scholar"]
              : age >= 60
                ? portraits["ordinary-elder"]
                : martial
                  ? portraits[decade >= 3 ? "wei-qing" : "huo-qubing"]
                  : portraits[age >= 40 ? "ordinary-artisan" : "ordinary-clerk"]
        }
        style={{ filter }}
        data-decade={decade}
        alt={p.name + "肖像"}
      />
    );
  return (
    <span
      role="img"
      aria-label={p.name + "肖像"}
      className="local-portrait"
      data-decade={decade}
      style={{
        filter,
        backgroundImage: "url(" + portraits.encounters + ")",
        backgroundPosition:
          [0.4, 50, 99.6][i % 3] + "% " + (i < 3 ? "0.6%" : "99.4%"),
      }}
    />
  );
}
