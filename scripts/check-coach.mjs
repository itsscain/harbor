// The coach's lines (lib/kiosk/coach.ts) must all be in the pre-recorded voice library, or the
// wall falls back to the device's robot voice for them.
//   node scripts/check-coach.mjs          → reports any line missing from the library
//   node scripts/check-coach.mjs --write  → adds missing lines to scripts/voice-phrases.json
//                                           ("coach"); then run node scripts/gen-voice-kokoro.mjs
import { createJiti } from "jiti";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..");
// (jiti, as the other checks use: coach.ts imports the starter slips through the "@/" alias.)
const jiti = createJiti(import.meta.url, { alias: { "@/": ROOT.split("\\").join("/") + "/" } });
const { COACH_LINES } = await jiti.import(pathToFileURL(join(ROOT, "lib/kiosk/coach.ts")).href);

// MUST stay byte-identical to normalizeForSpeech in lib/kiosk/voice.ts + gen-voice-kokoro.mjs.
const EMOJI_RE =
  /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2190}-\u{21FF}\u{2B00}-\u{2BFF}\u{FE00}-\u{FE0F}\u{1F1E6}-\u{1F1FF}\u{200D}]/gu;
const ONES = ["zero","one","two","three","four","five","six","seven","eight","nine","ten","eleven","twelve","thirteen","fourteen","fifteen","sixteen","seventeen","eighteen","nineteen","twenty"];
const TENS = ["","","twenty","thirty","forty","fifty","sixty","seventy","eighty","ninety"];
function numToWords(n) {
  if (n <= 20) return ONES[n];
  if (n < 100) { const t = Math.floor(n / 10), o = n % 10; return o ? `${TENS[t]} ${ONES[o]}` : TENS[t]; }
  return String(n);
}
function normalizeForSpeech(text) {
  let t = (text || "").replace(EMOJI_RE, " ").replace(/[*_`#~]/g, "");
  t = t.replace(/\b(\d{1,2}):(\d{2})\b/g, (_m, h, m) => {
    const hh = numToWords(Number(h)), min = Number(m);
    if (min === 0) return `${hh} o'clock`;
    return min < 10 ? `${hh} oh ${numToWords(min)}` : `${hh} ${numToWords(min)}`;
  });
  t = t.replace(/\b\d{1,2}\b/g, (m) => numToWords(Number(m)));
  return t.replace(/\s+/g, " ").trim();
}

const phrasesPath = join(__dirname, "voice-phrases.json");
const phrases = JSON.parse(readFileSync(phrasesPath, "utf8"));
const inPhrases = new Set(Object.values(phrases).filter(Array.isArray).flat().map(normalizeForSpeech));
const manifest = JSON.parse(readFileSync(join(ROOT, "public", "voice-manifest.json"), "utf8"));
const recorded = new Set(Object.keys(manifest.phrases ?? {}));

const notListed = COACH_LINES.filter((l) => !inPhrases.has(normalizeForSpeech(l)));
const notRecorded = COACH_LINES.filter((l) => !recorded.has(normalizeForSpeech(l)));

if (process.argv.includes("--write") && notListed.length) {
  phrases.coach = [...new Set([...(phrases.coach ?? []), ...notListed])];
  writeFileSync(phrasesPath, JSON.stringify(phrases, null, 2) + "\n");
  console.log(`Added ${notListed.length} lines to voice-phrases.json → now run: node scripts/gen-voice-kokoro.mjs`);
} else if (notListed.length) {
  console.log(`Not in voice-phrases.json (${notListed.length}):\n  ${notListed.join("\n  ")}`);
}
if (notRecorded.length) {
  console.log(`Not recorded yet (${notRecorded.length}) — run node scripts/gen-voice-kokoro.mjs`);
  process.exit(1);
}
console.log(`All ${COACH_LINES.length} coach lines are recorded.`);
