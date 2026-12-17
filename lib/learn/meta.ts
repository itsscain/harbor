import type { LevelKind, ThemeId } from "./types";

// Harbor Learn's game layer: shells (the currency a child earns by learning), the Shipyard
// (design your boat — it's the character that sails every voyage; catalog in ./boats.ts), the
// world themes the boat sails through, and the titles a sailor earns. Everything is earned by
// learning; nothing costs real money, ever.

// ── Shells ───────────────────────────────────────────────────────────────────────────────────
export const SHELLS = {
  lesson: 10,
  perStar: 5,
  combo: 5, // a run of 5+ right in a row
  boss: 25,
  practice: 8,
  starChest: 30,
  dailyChest: [20, 45] as const,
  setComplete: 60,
  worldComplete: 100,
  duplicate: 3,
  goldenFish: [8, 20] as const,
};

/** Shells for a finished lesson. First clears pay double; replays pay half (practice still pays). */
export function shellsForLesson(o: { stars: number; kind: LevelKind; firstClear: boolean; bestCombo: number; passed: boolean }): number {
  if (!o.passed) return 3; // effort still counts
  let n = o.kind === "practice" ? SHELLS.practice : SHELLS.lesson + SHELLS.perStar * o.stars;
  if (o.bestCombo >= 5) n += SHELLS.combo;
  if (o.kind === "boss") n += SHELLS.boss;
  if (o.kind !== "practice") n = o.firstClear ? n * 2 : Math.ceil(n / 2);
  return Math.min(200, n);
}

// ── The boat (the child's character) + the Shipyard: see ./boats.ts ───────────────────────────
export { SHOP, SHOP_BY_ID, STARTER_ITEMS, DEFAULT_LOOK, lookFrom, equipItem, isOn, modelOf } from "./boats";
export type { Slot, ShopItem, BoatLook, BoatModel, DeckSpot } from "./boats";

// (Learn levels are numbers. They used to carry sailor titles ("Deckhand", "Navigator"…), which
// are the wall's ranks now: lib/voyage.ts. One ladder of names, not two.)

// ── The islands' looks (the sea chart) ───────────────────────────────────────────────────────
/** One kind of island: the light on its water, its ground (surface, shoreline, the edge below), and
 *  what's there. `tall` and `low` stand on the ground, `water` swims around it, `air` hangs over
 *  it. Every picture is one of Harbor's drawings; where they go is worked out in ./chart.ts. */
export type Theme = { name: string; sea: string; ground: [string, string, string]; tall: [string, string]; low: [string, string]; water?: string[]; air?: string[] };
export const THEMES: Record<ThemeId, Theme> = {
  shallows: { name: "Starfish Shallows", sea: "#36c6e6", ground: ["#a08a5e", "#d6bf8a", "#5f5136"], tall: ["🌴", "🛖"], low: ["🦀", "🐚"], water: ["🐬", "🐠"] },
  coral: { name: "Coral Kingdom", sea: "#ff7fb0", ground: ["#93566f", "#cf8ba6", "#573143"], tall: ["🌺", "🦪"], low: ["🐚", "🌸"], water: ["🐠", "🐡"] },
  kelp: { name: "Kelp Forest", sea: "#2fbf7f", ground: ["#35715a", "#69ab8a", "#1c4536"], tall: ["🌳", "🪵"], low: ["🍄", "🌿"], water: ["🐢", "🦦"] },
  pirate: { name: "Pirate Cove", sea: "#d99a3a", ground: ["#8a6f41", "#c5a668", "#513f22"], tall: ["🏴‍☠️", "🌴"], low: ["💰", "🦜"], water: ["🦈", "⚓"] },
  ice: { name: "Frosty Fjords", sea: "#8fd0f5", ground: ["#8fb6cf", "#d7ecf8", "#527489"], tall: ["🏔️", "⛄"], low: ["🐧", "🧊"], water: ["🦭"], air: ["❄️"] },
  volcano: { name: "Volcano Isle", sea: "#ff6d4a", ground: ["#6d4642", "#a87066", "#3d2523"], tall: ["🌋", "🦕"], low: ["🦖", "🪨"], air: ["💎"] },
  jungle: { name: "Jungle River", sea: "#6cc23f", ground: ["#4b7c41", "#86b569", "#2a4a25"], tall: ["🌳", "🌴"], low: ["🐸", "🦩"], water: ["🦢"], air: ["🦜"] },
  night: { name: "Moonlit Bay", sea: "#6a70f0", ground: ["#464c8a", "#7b82c6", "#282c58"], tall: ["⛺", "🌲"], low: ["🦉", "🔭"], air: ["🌙", "⭐"] },
  storm: { name: "Thunder Straits", sea: "#6684a6", ground: ["#55697f", "#8ba0b8", "#303d4c"], tall: ["🗼", "🪨"], low: ["⚓", "🪵"], water: ["🐋"], air: ["⛈️", "⚡"] },
  sky: { name: "Sky Harbor", sea: "#9fc8ff", ground: ["#9bb9d8", "#e2eefb", "#5f7c9c"], tall: ["🏰", "🌈"], low: ["🎈", "🕊️"], air: ["🪁", "🦅"] },
  deep: { name: "Kraken Deep", sea: "#3c78d8", ground: ["#2d5189", "#5c8bcb", "#182f54"], tall: ["🦪", "🪨"], low: ["🐚", "💎"], water: ["🐙", "🦑"] },
  candy: { name: "Candy Cay", sea: "#d9a8ff", ground: ["#8c62a5", "#c79bdd", "#553766"], tall: ["🍭", "🧁"], low: ["🍬", "🍓"], water: ["🍩"] },
};
export const THEME_ORDER: ThemeId[] = ["shallows", "coral", "kelp", "pirate", "ice", "jungle", "volcano", "night", "sky", "storm", "candy", "deep"];
export const themeFor = (worldIndex: number): ThemeId => THEME_ORDER[worldIndex % THEME_ORDER.length];
