// Per-person color identity — the signature glanceability cue. Pure (no deps),
// so both the kiosk (client) and parent app (server components) use it.

// The 12 coastal child accents (Brand Identity §5.4) — distinctive at a glance,
// AAA-legible on the dark wall, no red/green-only confusions. Each child's hex is
// stored on `children.color`; the full ramp is derived at runtime (accent.ts).
export const CHILD_PALETTE = [
  { name: "Coral", value: "#FF7A66" },
  { name: "Tangerine", value: "#FF9E45" },
  { name: "Sunflower", value: "#FBC23D" },
  { name: "Seagrass", value: "#5FCB8E" },
  { name: "Aqua", value: "#36C6D6" },
  { name: "Lagoon", value: "#37A2C9" },
  { name: "Sky", value: "#4AA8F0" },
  { name: "Periwinkle", value: "#7C8CF8" },
  { name: "Iris", value: "#A57BF0" },
  { name: "Orchid", value: "#D67BE0" },
  { name: "Rose", value: "#F472A8" },
  { name: "Clay", value: "#E0926B" },
];

function hashIndex(id: string, n: number): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return h % n;
}

type ColoredChild = { id: string; color?: string | null } | null | undefined;

/** A child's display color — their assigned color, or a stable palette fallback. */
export function childColor(child: ColoredChild): string {
  if (!child) return "#5C7178";
  if (child.color) return child.color;
  return CHILD_PALETTE[hashIndex(child.id, CHILD_PALETTE.length)].value;
}

/** An event's color — the assigned person's color, else its own, else water. */
export function eventColor(
  event: { child_id?: string | null; color?: string | null },
  childrenById: Map<string, { id: string; color?: string | null }>,
): string {
  if (event.child_id && childrenById.has(event.child_id)) {
    return childColor(childrenById.get(event.child_id));
  }
  if (event.color) return event.color;
  return "#18606F";
}

/** Harbor 3: every family member (grown-ups too) gets one of the same 12 accents. */
export const FAMILY_PALETTE = CHILD_PALETTE;

/** The first palette color nobody in the family has yet (case-insensitive), so a new
 *  member is never confusable with an existing one; cycles once all 12 are taken. */
export function pickColor(taken: (string | null | undefined)[]): string {
  const used = new Set(taken.filter(Boolean).map((c) => String(c).toLowerCase()));
  const free = FAMILY_PALETTE.find((p) => !used.has(p.value.toLowerCase()));
  return (free ?? FAMILY_PALETTE[used.size % FAMILY_PALETTE.length]).value;
}

/** Member color as TEXT that reads in both wall themes: the accent pulled toward the
 *  current ink (light ink at night → a lighter tint; dark ink by day → a deeper one). */
export function memberInk(color: string, strength = 62): string {
  return `color-mix(in srgb, ${color} ${strength}%, var(--k-text, #eef2f6))`;
}

/** A see-through wash of a member color (works on any background, both themes). */
export function memberTint(color: string, pct: number): string {
  return `color-mix(in srgb, ${color} ${pct}%, transparent)`;
}

/** How light a color is (WCAG relative luminance); null when it isn't a hex color. */
function luminance(hex: string): number | null {
  let m = (hex || "").trim().replace("#", "");
  if (m.length === 3) m = [...m].map((c) => c + c).join("");
  if (!/^[0-9a-fA-F]{6}$/.test(m)) return null;
  const ch = [0, 2, 4].map((i) => {
    const v = parseInt(m.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}

/** White or ink — whichever reads on a solid fill of this color (big, bold labels: 3:1). */
export function onColor(hex: string): string {
  const lum = luminance(hex);
  return lum === null || 1.05 / (lum + 0.05) >= 3 ? "#ffffff" : "#10222b";
}

/** The same for SMALL words on a color: whichever of the two reads better. */
export function inkOn(hex: string): string {
  const lum = luminance(hex);
  if (lum === null) return "#ffffff";
  return 1.05 / (lum + 0.05) >= (lum + 0.05) / (0.0146 + 0.05) ? "#ffffff" : "#10222b";
}
