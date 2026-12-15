// In economy battles food is measured in days, cargo in person-days.
export interface RationRules {
  capacity: number;
  load: number;
  price: number;
}
export const DEFAULT_RATIONS: RationRules = {
  capacity: 4,
  load: 0.5,
  price: 10,
};
export const MINUTES_PER_DAY = 1440;
export const MAX_MORALE = 130;
export function validRations(r: RationRules) {
  return (
    !!r &&
    typeof r.capacity === "number" &&
    typeof r.load === "number" &&
    Number.isInteger(r.capacity * 10) &&
    r.capacity >= 1 &&
    r.capacity <= 30 &&
    Number.isInteger(r.load * 10) &&
    r.load >= 0.1 &&
    r.load <= r.capacity &&
    Number.isInteger(r.price) &&
    r.price >= 1 &&
    r.price <= 9999
  );
}
export function convoyQuote(count: number, rules: RationRules) {
  const tenths = count * Math.round(rules.load * 10);
  return {
    cargo: tenths / 10,
    cost: Math.ceil((tenths * rules.price) / 10000),
  };
}
export function days(n: number) {
  return (n > 0 && n < 0.01 ? "<0.01" : String(Number(n.toFixed(2)))) + " 天";
}
export function attributeLimit(key: string, rules?: RationRules) {
  return key === "morale"
    ? MAX_MORALE
    : key === "food" && rules
      ? rules.capacity
      : 100;
}
