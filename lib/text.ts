// Plain words. Harbor never chooses an emoji — its own lines (the bedside buddy, a notification,
// a toast) are words only, and pictures are Harbor's drawings. This takes emoji out of a line of
// Harbor's own (or of one a model wrote for it), leaving ordinary symbols (★ ✓ ©) alone.

const KEEP = "©®™★☆✓✔✕✖▶◀↔↗↘‼";
const EMOJI = /[\p{Extended_Pictographic}\u{FE0F}\u{200D}\u{20E3}\u{1F3FB}-\u{1F3FF}\u{1F1E6}-\u{1F1FF}]/gu;

export function plainWords(s: string): string {
  return s
    .replace(EMOJI, (m) => (KEEP.includes(m) ? m : ""))
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\s+([.,!?;:])/g, "$1")
    .trim();
}
