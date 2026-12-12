import { describe, expect, it } from "vitest";
import type { CareerState } from "../src/career/types";
import { createFullCareer } from "../src/career/fullCareer";
import { onGovernmentAppointment } from "../src/career/government";
import { serializeCareer, deserializeCareer } from "../src/career/persistence";
import {
  applyMilitaryOffice,
  beginCareerBattle,
  checkpointCareerBattle,
  getMilitary,
  replenishMilitaryArmy,
  returnToCivilOffice,
  settleCareerBattle,
  startCareerBattle,
  stepCareerBattle,
} from "../src/career/military";

function commander(): CareerState {
  const s = createFullCareer({
    name: "审查守隘官",
    gender: "male",
    background: "soldier",
    focus: "leadership",
    seed: 56,
  });
  Object.assign(s.player, {
    rankId: "rank-2",
    positionId: "warehouse-assistant",
    tenure: 6,
    completedTasks: 8,
    trust: 65,
  });
  Object.assign(s.player.abilities, { leadership: 65, administration: 60 });
  return onGovernmentAppointment(applyMilitaryOffice(s, "command"));
}

describe("军务独立审查回归", () => {
  it("返文职按指定县空缺交接，只占用一个空缺并切换对应县账", () => {
    const s = commander(),
      g = s.expansion!.government,
      vacancy = g.vacancies.find(
        (v) =>
          v.positionId === "warehouse-assistant" && v.locationId === "yongan",
      )!;
    g.counties.yongan.treasury = 4321;
    const n = onGovernmentAppointment(returnToCivilOffice(s, vacancy.id)),
      after = n.expansion!.government;
    expect(after.officeLocationId).toBe("yongan");
    expect(after.locationId).toBe("yongan");
    expect(after.activeCountyId).toBe("yongan");
    expect(n.treasury.county).toBe(4321);
    expect(
      after.vacancies
        .filter((v) => v.positionId === "warehouse-assistant" && v.filled)
        .map((v) => v.id),
    ).toEqual([vacancy.id]);
    expect(
      after.dockets
        .filter((d) => d.month === n.month && d.status === "pending")
        .every((d) => d.locationId === "yongan"),
    ).toBe(true);
    expect(onGovernmentAppointment(n)).toBe(n);
    expect(deserializeCareer(serializeCareer(n))).toEqual(n);
  });

  it("未演算的部署world不能只改tick与result就成为可保存结算的胜利", () => {
    const s = beginCareerBattle(commander()),
      p = getMilitary(s).pending!;
    p.world.tick = 1800;
    p.phase = p.world.phase = "report";
    p.world.result = { winner: "sheng", tick: 1800, reason: "外部伪造" };
    expect(() => settleCareerBattle(s, p.request.id)).toThrow();
    expect(() => checkpointCareerBattle(s)).toThrow();
    expect(() => serializeCareer(s)).toThrow();
  });

  it("战中演算计数随固定步推进，断点续演一致，篡改tick不能续演", () => {
    const s = stepCareerBattle(
        startCareerBattle(beginCareerBattle(commander())),
        7,
      ),
      p = getMilitary(s).pending!;
    expect(p).toHaveProperty("simulatedTicks", 7);
    const loaded = deserializeCareer(
      serializeCareer(checkpointCareerBattle(s)),
    );
    expect(stepCareerBattle(loaded, 13)).toEqual(
      stepCareerBattle(checkpointCareerBattle(s), 13),
    );
    p.world.tick++;
    expect(() => stepCareerBattle(s, 1)).toThrow();
  });

  it("真实结束事实与world结果同时保存，不接受缺失的结束事实", () => {
    const s = stepCareerBattle(
        startCareerBattle(beginCareerBattle(commander())),
        1800,
      ),
      p = getMilitary(s).pending!;
    expect(p.world.result).toBeDefined();
    expect(p).toHaveProperty("completion", p.world.result);
    const loaded = deserializeCareer(
        serializeCareer(checkpointCareerBattle(s)),
      ),
      settled = settleCareerBattle(loaded, p.request.id);
    expect(settleCareerBattle(settled, p.request.id)).toBe(settled);
    (p as unknown as { completion: unknown }).completion = null;
    expect(() => settleCareerBattle(s, p.request.id)).toThrow();
  });

  it("补满编制后重复同一补员请求仍返回原对象且不再扣费", () => {
    const s = commander(),
      a = getMilitary(s).armies[0];
    a.cohorts[0].count = 550;
    s.treasury.military = 1000;
    const n = replenishMilitaryArmy(s, a.id, 50);
    expect(replenishMilitaryArmy(n, a.id, 50)).toBe(n);
    expect(() => replenishMilitaryArmy(n, a.id, 0)).toThrow();
  });
});
