import { storyWoman } from "../encounters";
import office from "../../../assets/career/county-office.png";
import town from "../../../assets/career/county-town.png";
import xiao from "../../../assets/career/xiao-he.png";
import zhuge from "../../../assets/career/zhuge-liang.png";
import home from "../../../assets/career/family-home.png";
import camp from "../../../assets/career/military-camp.png";
import court from "../../../assets/career/imperial-court.png";
import river from "../../../assets/career/river-works.png";
import inn from "../../../assets/career/travellers-inn.png";
export const backgrounds = { office, town, home, camp, court, river, inn };
export const portraits: Record<string, string> = {
  "xiao-he": xiao,
  "zhuge-liang": zhuge,
};
const artFiles = import.meta.glob("../../../assets/career/*.png", {
  eager: true,
  query: "?url",
  import: "default",
}) as Record<string, string>;
for (const [path, url] of Object.entries(artFiles)) {
  const id = path.split("/").at(-1)!.replace(".png", "");
  portraits[id] = url;
}
export function portraitForPerson(person: {
  id: string;
  historical?: boolean;
  name?: string;
}): string {
  if (portraits[person.id]) return portraits[person.id];
  if (storyWoman(person)) return portraits["ordinary-scholar"];
  const index = [...person.id].reduce((n, c) => n + c.charCodeAt(0), 0) % 3;
  return (
    portraits[
      ["ordinary-clerk", "ordinary-artisan", "ordinary-elder"][index]
    ] ?? xiao
  );
}
