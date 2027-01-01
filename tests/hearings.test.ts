import { recover } from "../src/career/vitality";
import {
  endDuty as retireCourt,
  inSession as sitting,
} from "../src/career/workday";
import { it, expect } from "vitest";
import {
  CASES,
  caseFor,
  hearCase,
  hearingFor,
  ruling,
} from "../src/career/hearings";
import { createFullCareer, advanceFullMonth } from "../src/career/fullCareer";
import { serializeCareer, deserializeCareer } from "../src/career/persistence";
const create = () =>
  createFullCareer({
    name: "沈宁",
    gender: "female",
    background: "scholar",
    focus: "learning",
    seed: 73,
  });
it("八案依月轮换，询证草稿存读、呈案与回访仅一次", () => {
  let s = create();
  for (let i = 0; i < CASES.length; i++) {
    const c = caseFor(s.month);
    expect(c).toBe(CASES[i]);
    for (const index of c.proof) {
      s = hearCase(s, { type: "ask", index });
      s = hearCase(s, { type: "pin", index });
    }
    s = deserializeCareer(serializeCareer(s));
    expect(s.ap).toBe(4);
    s = hearCase(s, { type: "find", index: c.answer });
    s = hearCase(s, { type: "file" });
    expect(ruling(hearingFor(s))).toBe("据实采纳");
    expect(s.ap).toBe(4);
    expect(hearCase(s, { type: "file" })).toBe(s);
    s = advanceFullMonth(recover(retireCourt(s), "睡一整天"), s.month);
    expect(s.history.filter((x) => x.text.includes(c.after))).toHaveLength(1);
  }
});
it("未经询问的证物不可采信，补证与错判分别反馈，伪造存档被拒", () => {
  let s = create();
  expect(() => hearCase(s, { type: "file" })).toThrow();
  expect(() => hearCase(s, { type: "pin", index: 2 })).toThrow();
  for (const index of [0, 1]) {
    s = hearCase(s, { type: "ask", index });
    s = hearCase(s, { type: "pin", index });
  }
  const submit = (index: number) =>
    ruling(
      hearingFor(
        hearCase(hearCase(s, { type: "find", index }), { type: "file" }),
      ),
    );
  expect(submit(1)).toBe("补证后采纳");
  expect(submit(0)).toBe("退回复审");
  hearingFor(s).pins = [2, 2];
  expect(() => deserializeCareer(serializeCareer(s))).toThrow();
});
