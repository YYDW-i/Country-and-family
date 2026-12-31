// The reliable, ordered channel carries a filtered seat view. Between full
// frames replace only changed fields. Arrays of equal length can be patched by
// index, so a moving army need not resend its orders, path and cohorts.
type Change = null | [unknown] | { [key: string]: Change };
const record = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object";

export function changes(old: unknown, next: unknown): Change | undefined {
  if (old === next) return;
  if (next === undefined) return null;
  if (
    !record(old) ||
    !record(next) ||
    Array.isArray(next) !== Array.isArray(old) ||
    (Array.isArray(next) && old.length !== next.length)
  )
    return [next];
  let delta: Record<string, Change> | undefined;
  for (const key of Object.keys(next)) {
    if (next[key] === old[key]) continue;
    const value = changes(old[key], next[key]);
    if (value !== undefined) (delta ??= Object.create(null))[key] = value;
  }
  for (const key of Object.keys(old)) {
    if (old[key] !== undefined && !Object.hasOwn(next, key))
      (delta ??= Object.create(null))[key] = null;
  }
  return delta;
}

// Never mutate the frame currently on screen. Reject paths outside the base
// container, array length changes and prototype keys before frame validation.
export function applyChanges(
  base: unknown,
  delta: unknown,
  depth = 0,
): unknown {
  if (depth > 24 || !record(delta)) throw Error("帧差无效");
  if (Array.isArray(delta)) {
    if (delta.length !== 1) throw Error("替换值无效");
    return delta[0];
  }
  if (!record(base)) throw Error("缺少同步基准");
  const list = Array.isArray(base);
  const copy = (list ? base.slice() : { ...base }) as Record<string, unknown>;
  for (const [key, value] of Object.entries(delta)) {
    if (
      key === "__proto__" ||
      key === "constructor" ||
      key === "prototype" ||
      (list &&
        (!Object.hasOwn(base, key) || key === "length" || value === null))
    )
      throw Error("字段无效");
    if (value === null) delete copy[key];
    else copy[key] = applyChanges(base[key], value, depth + 1);
  }
  return copy;
}
