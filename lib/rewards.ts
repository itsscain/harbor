// Whether the wall asks for the grown-ups' PIN before stars are spent in the store.
// A family's choice (Rewards, on the phone). Until someone chooses, it's on in a home with more
// than one kid: a brother shouldn't be able to open his sister's page and spend her stars.
// (The wall only asks when a PIN exists; without one there's nothing to ask for.)
export function rewardsNeedOk(settings: unknown, kidCount: number): boolean {
  const s = (settings ?? {}) as Record<string, unknown>;
  if (typeof s.rewardsNeedOk === "boolean") return s.rewardsNeedOk;
  return kidCount > 1;
}
