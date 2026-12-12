export function toggleCutAlternative(
  cut: ReadonlySet<number>,
  index: number,
  chosen: number | null,
): { cut: Set<number>; chosen: number | null } {
  const next = new Set(cut);
  if (next.has(index)) {
    next.delete(index);
    return { cut: next, chosen };
  }
  next.add(index);
  return { cut: next, chosen: chosen === index ? null : chosen };
}

export function nextSelectableAlternative(
  total: number,
  current: number | null,
  direction: 1 | -1,
  cut: ReadonlySet<number>,
): number | null {
  let candidate = current === null ? (direction === 1 ? 0 : total - 1) : current + direction;
  while (candidate >= 0 && candidate < total && cut.has(candidate)) {
    candidate += direction;
  }
  if (candidate < 0 || candidate >= total) return current;
  return candidate;
}
