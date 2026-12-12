import type { SoldierCohort } from "../core/types";
// Detailed old groups remain in the battle archive when a historical merger
// needs to summarize them to fit the existing 255-group save limit.
export function compactHistoricalGroups(
  cohorts: SoldierCohort[],
): SoldierCohort[] {
  if (cohorts.length <= 255) return cohorts;
  const merge = (exact: boolean) => {
    const groups = new Map<string, SoldierCohort>();
    for (const c of cohorts.filter((c) => c.count > 0)) {
      const key = JSON.stringify([
        c.origin,
        c.troopType,
        c.experience >= 40,
        ...(exact
          ? [c.training, c.experience, c.equipment, c.battleStartExperience]
          : []),
      ]);
      const a = groups.get(key);
      if (!a) {
        groups.set(key, { ...c });
        continue;
      }
      const n = a.count + c.count;
      for (const stat of ["training", "experience", "equipment"] as const)
        a[stat] = (a[stat] * a.count + c[stat] * c.count) / n;
      a.engagement += c.engagement;
      a.battleStartCount =
        (a.battleStartCount ?? a.count) + (c.battleStartCount ?? c.count);
      a.count = n;
    }
    return [...groups.values()];
  };
  const exact = merge(true);
  return exact.length <= 255 ? exact : merge(false);
}
