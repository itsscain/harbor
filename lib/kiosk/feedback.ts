"use client";

// On-device multi-sensory feedback: text-to-speech, a soft success chime, and
// haptics. All best-effort and gated by per-child settings; zero network.

import { playHarborVoice, playHarborVoiceAfter, stopHarborVoice } from "./voice";
import { getAudioCtx } from "./audioctx";
import { STEP_PRAISE, pickLine } from "./coach";

/** Read text aloud in the Harbor Voice via the cache-first cascade (Tier 0 shared
 *  library → device cache → OS voice). No-op if disabled. */
export function speak(text: string, enabled = true) {
  if (!enabled) return;
  playHarborVoice(text);
}

/** A short, varied line for a finished step — praise for the effort (lib/kiosk/coach.ts),
 *  never the same twice in a row. */
export function cheer() {
  return pickLine(STEP_PRAISE);
}

// The Harbor Voice only ever SPEAKS phrases that are in the pre-generated library
// (so it's always warm Bella, never robotic/slow). The screen shows the specifics
// (name, step); the voice picks from these fixed, library-backed lines.
const GREETINGS = ["Welcome back", "Good morning", "Ready for the day", "You made it"];
const DONES = ["You did it", "All done for today", "So proud of you", "Way to go"];

/** A warm library greeting for opening a child's screen. */
export function greetLine() {
  return GREETINGS[Math.floor(Math.random() * GREETINGS.length)];
}

/** A warm library line for finishing a whole routine. */
export function doneLine() {
  return DONES[Math.floor(Math.random() * DONES.length)];
}

/** Say this after what's being said now has finished (a line that follows another, like the next
 *  step after "Nice work"), instead of on a timer that can cut the first one off. */
export function speakAfter(text: string, enabled = true, gapMs = 350) {
  if (!enabled) return;
  playHarborVoiceAfter(text, gapMs);
}

export function stopSpeaking() {
  stopHarborVoice();
}

/* ── The soundscape ────────────────────────────────────────────────────────────
   Everything Harbor plays lives in ONE soft room: warm mallet tones (nothing buzzy), in one
   key (C pentatonic, so any two sounds that overlap are in tune), with the sharp top rolled
   off, a breath of reverb, and a compressor so a flurry of taps never gets loud. Made on the
   tablet — no audio files. */

type Room = { ctx: AudioContext; in: GainNode };
let room: Room | null = null;

/** A short, warm reverb: decaying noise, smoothed so it whispers instead of hissing. */
function impulse(ctx: AudioContext): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * 1.5);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let last = 0;
    for (let i = 0; i < len; i++) {
      last = last * 0.55 + (Math.random() * 2 - 1) * 0.45;
      d[i] = last * Math.pow(1 - i / len, 3.4);
    }
  }
  return buf;
}

function roomFor(ctx: AudioContext): AudioNode {
  if (room?.ctx === ctx) return room.in;
  const input = ctx.createGain();
  const warm = ctx.createBiquadFilter();
  warm.type = "lowpass";
  warm.frequency.value = 4600;
  warm.Q.value = 0.3;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -22;
  comp.knee.value = 18;
  comp.ratio.value = 4;
  comp.attack.value = 0.004;
  comp.release.value = 0.25;
  const verb = ctx.createConvolver();
  verb.buffer = impulse(ctx);
  const wet = ctx.createGain();
  wet.gain.value = 0.34;
  input.connect(warm);
  warm.connect(comp);
  warm.connect(verb).connect(wet).connect(comp);
  comp.connect(ctx.destination);
  room = { ctx, in: input };
  return input;
}

// Sensory intensity scales loudness (set per-call by play()); every tone reads it.
let curGain = 1;

/** One sine partial with a soft rise and a natural, ringing fall. */
function partial(ctx: AudioContext, freq: number, at: number, dur: number, vol: number, rise = 0.012) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.value = freq;
  const t0 = ctx.currentTime + at;
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol * curGain), t0 + rise);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain).connect(roomFor(ctx));
  osc.start(t0);
  osc.stop(t0 + dur + 0.03);
}

/** A soft wooden mallet (a marimba through a wall): the note, its octave, a tap of the felt. */
function mallet(ctx: AudioContext, freq: number, at: number, dur: number, vol = 0.15) {
  partial(ctx, freq, at, dur, vol);
  partial(ctx, freq * 2, at, dur * 0.45, vol * 0.2);
  partial(ctx, freq * 3.98, at, 0.08, vol * 0.08, 0.004);
}

/** A bell out on the water: slow to arrive, slow to leave, a little shimmer. */
function bell(ctx: AudioContext, freq: number, at: number, dur: number, vol = 0.1) {
  partial(ctx, freq, at, dur, vol, 0.05);
  partial(ctx, freq * 1.003, at, dur * 0.9, vol * 0.5, 0.06); // a slow beat against itself
  partial(ctx, freq * 2.76, at, dur * 0.28, vol * 0.1, 0.02);
}

/** A drop of water: a tiny tone that slides up. */
function drip(ctx: AudioContext, freq: number, vol = 0.05) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  const t0 = ctx.currentTime;
  osc.frequency.setValueAtTime(freq * 0.72, t0);
  osc.frequency.exponentialRampToValueAtTime(freq * 1.25, t0 + 0.09);
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol * curGain), t0 + 0.014);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.16);
  osc.connect(gain).connect(roomFor(ctx));
  osc.start(t0);
  osc.stop(t0 + 0.19);
}

/** C pentatonic from middle C up — a routine climbs it, one step at a time. */
const SCALE = [261.63, 293.66, 329.63, 392, 440, 523.25, 587.33, 659.25, 783.99, 880, 1046.5];
const note = (i: number) => SCALE[Math.max(0, Math.min(SCALE.length - 1, Math.round(i)))];

/** The Harbor sonic identity — short, watery/bell timbres, each with one meaning. All gated by
 *  the child's `settings.sound`; no-op without Web Audio. */
export type SoundName =
  | "step" | "routine" | "reward" | "arrive" | "transition" | "error" | "milestone"
  | "tap" | "navigate" | "back" | "tabswitch" | "break" | "listen" | "listenend" | "select"
  | "bell" | "soon" | "undo" | "pop";

// The lightest, most-repeated sounds are debounced so rapid taps never stack into
// noise (§3.3 / Edge-Cases L3) — at most one of EACH light sound per ~45ms window
// (per-name, so a fast dock→child nav doesn't swallow the second distinct sound).
const LIGHT: ReadonlySet<SoundName> = new Set(["tap", "navigate", "back", "tabswitch", "listen", "listenend", "select"]);
const lastLight = new Map<SoundName, number>();

/** Play one. `progress` (0–1) is how far along the routine is: a finished step climbs the
 *  scale with it, so a kid can HEAR themselves getting closer. */
export function play(name: SoundName, enabled = true, gain = 1, progress = 0) {
  if (!enabled) return;
  const ctx = getAudioCtx();
  if (!ctx) return;
  if (LIGHT.has(name)) {
    const now = typeof performance !== "undefined" ? performance.now() : 0;
    if (now - (lastLight.get(name) ?? 0) < 45) return;
    lastLight.set(name, now);
  }
  curGain = Math.max(0.35, Math.min(1.4, gain)); // intensity → gentle loudness scaling
  try {
    if (ctx.state !== "running") void ctx.resume().catch(() => {}); // ("suspended", or Safari's "interrupted")
    switch (name) {
      case "step": {
        // Two warm notes; the pair climbs as the routine fills up.
        const base = 3 + Math.round(Math.max(0, Math.min(1, progress)) * 5);
        mallet(ctx, note(base), 0, 0.7, 0.17);
        mallet(ctx, note(base + 2), 0.12, 0.9, 0.13);
        break;
      }
      case "routine": // rising 3-note motif — the "Harbor theme" seed
        [523.25, 659.25, 783.99].forEach((f, i) => mallet(ctx, f, i * 0.15, 0.9, 0.14));
        break;
      case "reward": // a little sparkle, rounded off
        [659.25, 783.99, 1046.5].forEach((f, i) => mallet(ctx, f, i * 0.09, 0.7, 0.11));
        break;
      case "arrive": // the harbor bell and everything that rings with it (day complete)
        bell(ctx, 261.63, 0, 2.6, 0.12);
        mallet(ctx, 392, 0.16, 1.5, 0.12);
        mallet(ctx, 523.25, 0.34, 1.5, 0.12);
        mallet(ctx, 659.25, 0.54, 1.8, 0.1);
        bell(ctx, 783.99, 0.8, 2.4, 0.06);
        break;
      case "milestone": // celebratory rising cadence
        [523.25, 587.33, 659.25, 783.99, 1046.5].forEach((f, i) => mallet(ctx, f, i * 0.11, 0.9, 0.12));
        break;
      case "transition": // soft single chime
        bell(ctx, 440, 0, 1.4, 0.1);
        break;
      case "error": // a soft, non-judgmental low wood knock
        mallet(ctx, 196, 0, 0.5, 0.1);
        break;
      case "bell": // a routine's time has come: two slow bells, like a buoy
        bell(ctx, 392, 0, 2.8, 0.11);
        bell(ctx, 587.33, 0.7, 3, 0.09);
        break;
      case "soon": // a little time left: one quiet bell
        bell(ctx, 523.25, 0, 2.4, 0.07);
        break;
      case "pop": // a bubble: a round little note, wherever `progress` is up the scale
        mallet(ctx, note(2 + Math.round(Math.max(0, Math.min(1, progress)) * 7)), 0, 0.8, 0.12);
        drip(ctx, 659.25, 0.03);
        break;
      case "undo": // a step back down
        mallet(ctx, 392, 0, 0.4, 0.09);
        mallet(ctx, 329.63, 0.1, 0.5, 0.08);
        break;
      // ── micro-interaction palette (§3.2) — soft, warm, one key, lovely on repeat ──
      case "tap": // water-drop tick (every press) — must be lovely on the 50th tap
        drip(ctx, 587.33, 0.05);
        break;
      case "navigate": // gentle rising swell — opening a screen
        mallet(ctx, 523.25, 0, 0.5, 0.06);
        mallet(ctx, 659.25, 0.07, 0.6, 0.05);
        break;
      case "back": // soft descending
        mallet(ctx, 523.25, 0, 0.45, 0.055);
        mallet(ctx, 392, 0.07, 0.55, 0.05);
        break;
      case "tabswitch": // one small drop
        drip(ctx, 659.25, 0.05);
        break;
      case "break": // calming descending pad — entering the calm corner
        bell(ctx, 392, 0, 1.8, 0.07);
        bell(ctx, 329.63, 0.35, 2, 0.06);
        bell(ctx, 261.63, 0.75, 2.6, 0.06);
        break;
      case "listen": // soft "open" tone — mic on
        mallet(ctx, 587.33, 0, 0.3, 0.06);
        break;
      case "listenend": // soft "close" tone — mic off
        mallet(ctx, 440, 0, 0.3, 0.05);
        break;
      case "select": // picking a tab / option
        drip(ctx, 523.25, 0.05);
        break;
    }
  } catch {
    /* ignore */
  }
}

/** A gentle two-note success chime (kept for older callers). */
export function chime(enabled = true) {
  play("step", enabled, 1, 0.5);
}

/** Soft, low noise (the sound of far-off water), looped without a seam. */
function softNoise(ctx: AudioContext): AudioBufferSourceNode {
  const size = 4 * ctx.sampleRate;
  const fade = Math.floor(ctx.sampleRate / 2); // the end blends into the start
  const raw = new Float32Array(size + fade);
  let last = 0;
  for (let i = 0; i < raw.length; i++) {
    last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; // integrate → brown noise
    raw[i] = last * 3.2;
  }
  const buffer = ctx.createBuffer(1, size, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < size; i++) {
    const k = i < fade ? i / fade : 1;
    data[i] = k < 1 ? raw[i] * Math.sqrt(k) + raw[size + i] * Math.sqrt(1 - k) : raw[i];
  }
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.loop = true;
  return src;
}

export type BreathSea = { breathe: (phase: "in" | "out", secs: number) => void; stop: () => void };

/** The sea, breathing along: it swells and brightens as they breathe in, and draws all the way
 *  back as they breathe out. Started from a tap; null where there's no Web Audio. */
export function startBreathSea(): BreathSea | null {
  const ctx = getAudioCtx();
  if (!ctx) return null;
  try {
    if (ctx.state !== "running") void ctx.resume().catch(() => {}); // ("suspended", or Safari's "interrupted")
    const src = softNoise(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 280;
    filter.Q.value = 0.4;
    const gain = ctx.createGain();
    gain.gain.value = 0.0001;
    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start();
    const glide = (p: AudioParam, to: number, secs: number) => {
      const t = ctx.currentTime;
      p.cancelScheduledValues(t);
      p.setValueAtTime(Math.max(0.0001, p.value), t);
      p.exponentialRampToValueAtTime(to, t + secs);
    };
    const loud = 0.5 + 0.5 * (fxDefaults.quiet ? 0.2 : 1);
    glide(gain.gain, 0.02 * loud, 2);
    return {
      breathe(phase, secs) {
        glide(gain.gain, (phase === "in" ? 0.15 : 0.018) * loud, secs);
        glide(filter.frequency, phase === "in" ? 980 : 240, secs);
      },
      stop() {
        try {
          glide(gain.gain, 0.0001, 1.4);
          src.stop(ctx.currentTime + 1.5);
        } catch {
          /* already stopped */
        }
      },
    };
  } catch {
    return null;
  }
}

/** Sleep sound machine (HARBOR_V2 §9.2.17) — a gentle looping brown-noise "waves"
 *  bed for bedtime, matching Buddy's nightlight/sound-machine for free. Started on
 *  an explicit tap (autoplay-safe). Returns a stop() fn, or null if unavailable. */
export function startSoundMachine(): (() => void) | null {
  const ctx = getAudioCtx();
  if (!ctx) return null;
  try {
    if (ctx.state !== "running") void ctx.resume().catch(() => {}); // ("suspended", or Safari's "interrupted")
    const src = softNoise(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 550; // muffle into a calm "waves" wash
    const gain = ctx.createGain();
    gain.gain.value = 0.0001;
    gain.gain.exponentialRampToValueAtTime(0.1, ctx.currentTime + 1.2); // fade in
    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start();
    return () => {
      try {
        gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.6);
        src.stop(ctx.currentTime + 0.7);
      } catch {
        /* ignore */
      }
    };
  } catch {
    return null;
  }
}

/** A soft single tone — used for transition warnings. */
export function tone(enabled = true) {
  play("transition", enabled);
}

export function haptic(pattern: number | readonly number[] = 30, enabled = true) {
  if (!enabled || typeof navigator === "undefined" || !("vibrate" in navigator)) return;
  try {
    navigator.vibrate(pattern as number | number[]);
  } catch {
    /* ignore */
  }
}

/** Haptic vocabulary (HARBOR_V2 §5) — distinct patterns the body learns to read.
 *  `navigator.vibrate` arrays in ms. Android-only (iOS no-ops cleanly). Pass each
 *  to haptic() with the child's `settings.haptics`, e.g. haptic(HAPTIC.stepDone, on). */
export const HAPTIC = {
  tapLight: 8, // every button/card press — the ambient "felt" layer
  tapMedium: 14, // primary buttons
  toggle: [0, 10, 20, 10], // switches, filter chips (tick-tick)
  select: 12, // picking an option (PIN digit, swatch, tab)
  stepDone: [0, 16, 24, 16], // routine step complete
  choreDone: [0, 18, 28, 18], // chore complete (heavier than a step)
  routineDone: [0, 30, 40, 30, 50], // whole routine — the "you did it" thud
  rewardRedeem: [0, 20, 40, 20], // store redemption
  milestone: [0, 24, 30, 24, 30, 60], // streak / voyage milestone
  errorSoft: [0, 40, 40, 40], // wrong PIN, can't afford — gentle, never harsh
  transitionWarn: 22, // 2-minute "time to switch" nudge
  unlock: [0, 12, 18, 30], // entering Harbor from the screensaver (rising)
  arrive: [0, 20, 30, 40, 60], // boat reaches harbor (day complete) — rising warmth
  breathIn: 18, // Anchor — start of inhale
  breathHold: 10, // Anchor — start of hold
  breathOut: 18, // Anchor — start of exhale
} as const;

// ── ★ The unified feedback bus (§3.6) ────────────────────────────────────────
// Device/household defaults — set once by KioskShell from the effective settings
// (sound on/off, haptics, quiet hours, sensory intensity). Hub-level events (nav,
// tabs) use these; child-scoped events pass the child's own settings to override.
let fxDefaults = { sound: true, haptics: true, intensity: 1, quiet: false };
export function setFxDefaults(d: Partial<typeof fxDefaults>) {
  fxDefaults = { ...fxDefaults, ...d };
}

function scaleHaptic(p: number | readonly number[], k: number): number | number[] {
  if (typeof p === "number") return Math.max(1, Math.round(p * k));
  return (p as readonly number[]).map((n) => Math.max(0, Math.round(n * k)));
}

/** The named feedback events (§3.2) — every interactive element triggers one. */
export type FeedbackEvent =
  | "tap" | "navigate-in" | "back" | "tab-switch" | "toggle" | "select"
  | "step-complete" | "chore-complete" | "reward" | "arrival"
  | "break" | "soft-error" | "listening-start" | "listening-end"
  | "window-open" | "time-soon" | "undo";

const FX: Record<FeedbackEvent, { sound?: SoundName; haptic?: number | readonly number[]; speaks?: boolean }> = {
  "tap": { sound: "tap", haptic: HAPTIC.tapLight },
  "navigate-in": { sound: "navigate", haptic: HAPTIC.tapMedium },
  "back": { sound: "back", haptic: HAPTIC.tapLight },
  "tab-switch": { sound: "tabswitch", haptic: HAPTIC.select },
  "toggle": { sound: "select", haptic: HAPTIC.toggle },
  "select": { sound: "select", haptic: HAPTIC.select },
  "step-complete": { sound: "step", haptic: HAPTIC.stepDone, speaks: true },
  "chore-complete": { sound: "step", haptic: HAPTIC.choreDone, speaks: true },
  "reward": { sound: "reward", haptic: HAPTIC.rewardRedeem },
  "arrival": { sound: "arrive", haptic: HAPTIC.arrive, speaks: true },
  "break": { sound: "break", haptic: HAPTIC.breathOut },
  "soft-error": { sound: "error", haptic: HAPTIC.errorSoft },
  "listening-start": { sound: "listen", haptic: HAPTIC.tapLight },
  "listening-end": { sound: "listenend" },
  // Time, gently: a routine's window opening, and a little time left.
  "window-open": { sound: "bell", speaks: true },
  "time-soon": { sound: "soon" },
  "undo": { sound: "undo", haptic: HAPTIC.tapLight },
};

/** ★ One coordinated feedback beat (§3.6): fires the sound + haptic — and the voice
 *  for meaningful events when `say` is provided — gated by sound/haptics and scaled by
 *  sensory intensity. Hub events omit opts (→ device defaults); child-scoped events
 *  pass the child's {sound, haptics, intensity}. Every interactive element calls this. */
export function feedback(
  event: FeedbackEvent,
  opts: {
    sound?: boolean;
    haptics?: boolean;
    intensity?: number;
    say?: string;
    /** 0–1 through the routine: a finished step's two notes climb with it. */
    progress?: number;
  } = {},
) {
  const m = FX[event];
  if (!m) return;
  const sound = opts.sound ?? fxDefaults.sound;
  const haptics = opts.haptics ?? fxDefaults.haptics;
  // Quiet hours DUCK every sound (hub AND child completions), softer not silent (§3.3
  // "ducked for sleep/quiet"); the device sound toggle remains the hard mute.
  const intensity = (opts.intensity ?? fxDefaults.intensity) * (fxDefaults.quiet ? 0.5 : 1);
  if (m.haptic) haptic(scaleHaptic(m.haptic, intensity), haptics);
  if (m.sound) play(m.sound, sound, intensity, opts.progress ?? 0);
  if (m.speaks && opts.say) speak(opts.say, sound);
}
