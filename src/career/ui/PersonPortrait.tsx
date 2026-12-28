import { heroines, storyWoman } from "../encounters";
import { portraitForPerson, portraits } from "./assets";
import type { CareerPerson } from "../types";

// 顾清和沿用原有书生立绘，其余六人共用一幅三列、两行的肖像图集。
const atlas = heroines.filter((h) => h.id !== "person-1");
export function PersonPortrait({
  person,
}: {
  person: Pick<CareerPerson, "name" | "id"> & { historical?: boolean };
}) {
  const i = storyWoman(person)
    ? atlas.findIndex((h) => h.id === person.id)
    : -1;
  if (i < 0)
    return <img src={portraitForPerson(person)} alt={person.name + "肖像"} />;
  return (
    <span
      role="img"
      aria-label={person.name + "肖像"}
      className="local-portrait"
      style={{
        backgroundImage: "url(" + portraits.encounters + ")",
        backgroundPosition:
          [0.4, 50, 99.6][i % 3] + "% " + (i < 3 ? "0.6%" : "99.4%"),
      }}
    />
  );
}
