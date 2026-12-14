// The Harbor Voice (Voice/TTS) — free, offline, and snappy on cheap tablets. The voice
// is Kokoro "af_bella", but it is PRE-GENERATED on a capable machine (scripts/gen-voice-
// kokoro.mjs) and shipped as tiny static WAVs in /public/voice, indexed by /voice-manifest.json.
// The tablet just PLAYS them — no 92MB model download, no on-device synthesis. Cascade:
//
//   1. Device cache (IndexedDB)            — instant, offline, holds anything played before
//   2. Shared library (static Bella WAV)   — instant Bella for the common vocabulary
//   3. OS voice NOW + background Kokoro     — novel/custom text: never wait, never silent;
//                                            Bella is generated quietly for next time
//
// All playback runs through ONE shared AudioContext (same as the chime) so if the chime
// is audible the voice is too.
//
// The cascade HEALS ITSELF (2026-12): a saved clip the tablet can no longer read is thrown away
// and fetched again, never trusted. A wall reloads itself for each release now, and Safari can
// hand back a saved Blob that no longer reads after a reload — which used to leave that phrase
// silent for good (the saved copy was found, wouldn't play, and nothing else was tried). So
// clips are kept as plain bytes (ArrayBuffer), every step of the cascade falls through to the
// next when it can't actually PLAY, and the wall keeps a count of what happened
// (`voiceHealthNote`, sent to the server as the screen's status note).

import { openDB, type IDBPDatabase } from "idb";
import { getAudioCtx } from "./audioctx";

/** The Harbor Voice — Kokoro voice id. Bella is warm + gentle (af_sarah is the alt). */
export const HARBOR_VOICE = "af_bella";

// ── text normalization (§12.3) — keep byte-identical to scripts/gen-voice-kokoro.mjs ──
const EMOJI_RE =
  /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2190}-\u{21FF}\u{2B00}-\u{2BFF}\u{FE00}-\u{FE0F}\u{1F1E6}-\u{1F1FF}\u{200D}]/gu;
const ONES = [
  "zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten",
  "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen", "twenty",
];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];

function numToWords(n: number): string {
  if (n <= 20) return ONES[n];
  if (n < 100) {
    const t = Math.floor(n / 10);
    const o = n % 10;
    return o ? `${TENS[t]} ${ONES[o]}` : TENS[t];
  }
  return String(n);
}

export function normalizeForSpeech(text: string): string {
  let t = (text || "").replace(EMOJI_RE, " ").replace(/[*_`#~]/g, "");
  t = t.replace(/\b(\d{1,2}):(\d{2})\b/g, (_m, h, m) => {
    const hh = numToWords(Number(h));
    const min = Number(m);
    if (min === 0) return `${hh} o'clock`;
    return min < 10 ? `${hh} oh ${numToWords(min)}` : `${hh} ${numToWords(min)}`;
  });
  t = t.replace(/\b\d{1,2}\b/g, (m) => numToWords(Number(m)));
  return t.replace(/\s+/g, " ").trim();
}

// ── OS voice fallback ────────────────────────────────────────────────────────────
let cachedVoice: SpeechSynthesisVoice | null | undefined;
const PREFER = [
  /samantha/i, /aria/i, /jenny/i, /sonia/i, /libby/i, /google us english/i,
  /google uk english female/i, /karen/i, /moira/i, /serena/i, /tessa/i,
  /zira/i, /\bfemale\b/i, /google/i,
];

if (typeof window !== "undefined" && "speechSynthesis" in window) {
  try {
    window.speechSynthesis.onvoiceschanged = () => {
      cachedVoice = undefined;
    };
  } catch {
    /* ignore */
  }
}

export function harborVoice(): SpeechSynthesisVoice | null {
  if (cachedVoice !== undefined) return cachedVoice;
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    cachedVoice = null;
    return null;
  }
  const voices = window.speechSynthesis.getVoices().filter((v) => /^en/i.test(v.lang));
  if (!voices.length) return null;
  for (const re of PREFER) {
    const v = voices.find((x) => re.test(x.name));
    if (v) {
      cachedVoice = v;
      return v;
    }
  }
  cachedVoice = voices[0];
  return cachedVoice;
}

/** Say it in the tablet's own voice. False when this tablet has none to say it with. */
function speakOS(spoken: string, onEnded?: () => void): boolean {
  try {
    if (!("speechSynthesis" in window)) return false;
    // (Safari can swallow an utterance that follows a cancel() in the same breath: only cancel
    // when something is really being said.)
    const ss = window.speechSynthesis;
    if (ss.speaking || ss.pending) ss.cancel();
    const u = new SpeechSynthesisUtterance(spoken);
    u.rate = 0.9;
    u.pitch = 1.02;
    const v = harborVoice();
    if (v) u.voice = v;
    if (onEnded) {
      // (Some tablet voices never say they've finished: about how long the words take, then on.)
      const guess = window.setTimeout(onEnded, Math.min(12_000, 900 + spoken.split(/\s+/).length * 430));
      u.onend = u.onerror = () => {
        window.clearTimeout(guess);
        onEnded();
      };
    }
    ss.speak(u);
    return true;
  } catch {
    return false;
  }
}

// ── shared library manifest (static Bella WAVs) ──────────────────────────────────
type Manifest = { version?: string; voice?: string; phrases: Record<string, string> };
let manifestPromise: Promise<Manifest> | null = null;

const BUILD = process.env.NEXT_PUBLIC_BUILD_ID || "dev";

async function readManifest(url: string, cache: RequestCache): Promise<Manifest> {
  const r = await fetch(url, { cache });
  if (!r.ok) throw new Error(String(r.status));
  const j = (await r.json()) as Manifest;
  if (!j || typeof j.phrases !== "object" || !j.phrases) throw new Error("not a manifest");
  return j;
}

/** The list of recorded phrases. Asked for by THIS build's name and checked with the server, so a
 *  wall that has just loaded a release knows that release's new lines at once (the plain address
 *  used to come back from the tablet's cache, a release behind). Offline it's the saved copy; and
 *  a list that couldn't be read at all isn't remembered, so the next line tries again. */
function loadManifest(): Promise<Manifest> {
  if (!manifestPromise) {
    const p: Promise<Manifest> =
      typeof fetch === "undefined"
        ? Promise.resolve({ phrases: {} } as Manifest)
        : readManifest(`/voice-manifest.json?v=${BUILD}`, "no-cache")
            .catch(() => readManifest("/voice-manifest.json", "force-cache"))
            .catch(() => {
              if (manifestPromise === p) manifestPromise = null;
              return { phrases: {} } as Manifest;
            });
    manifestPromise = p;
  }
  return manifestPromise;
}

/** A WAV's first bytes ("RIFF"). Anything else that came back (a sign-in page, an error page)
 *  isn't a clip, whatever its status said. */
function looksLikeAudio(buf: ArrayBuffer | null | undefined): buf is ArrayBuffer {
  if (!buf || buf.byteLength < 64) return false;
  const b = new Uint8Array(buf, 0, 4);
  return b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46;
}

async function fetchStatic(url: string): Promise<ArrayBuffer | null> {
  try {
    if (typeof navigator !== "undefined" && !navigator.onLine) return null;
    const r = await fetch(url, { cache: "force-cache" });
    if (!r.ok) return null;
    const buf = await r.arrayBuffer();
    return looksLikeAudio(buf) ? buf : null;
  } catch {
    return null;
  }
}

// ── what happened (for the Debug panel, and the screen's status note) ────────────
const health = { cache: 0, library: 0, device: 0, healed: 0, blocked: 0, silent: 0, last: "" };

/** One short line about how the voice has been doing on this screen since it loaded: how many
 *  lines played from the tablet's saved clips, from the library, in the tablet's own voice; how
 *  many saved clips were unreadable and replaced; how many couldn't sound at all. */
export function voiceHealthNote(): string {
  const ctx = getAudioCtx();
  const said = health.cache + health.library + health.device;
  if (said + health.healed + health.blocked + health.silent === 0) return "";
  return [
    `voice: said ${said} (saved ${health.cache}, library ${health.library}, device voice ${health.device})`,
    `replaced ${health.healed} unreadable`,
    `blocked ${health.blocked}`,
    `silent ${health.silent}`,
    `audio ${ctx ? ctx.state : "none"}`,
    health.last ? `last: ${health.last}` : "",
  ]
    .filter(Boolean)
    .join(" · ");
}

// ── on-device Kokoro worker (background only — for novel/custom text) ─────────────
let worker: Worker | null = null;
let modelReady = false;
let workerDead = false;
let reqId = 0;
let lastError: string | null = null;
const pending = new Map<number, (blob: Blob | null) => void>();
let readyResolvers: Array<() => void> = [];

function getWorker(): Worker | null {
  if (workerDead || typeof window === "undefined" || typeof Worker === "undefined") return null;
  if (!worker) {
    try {
      worker = new Worker(new URL("./tts.worker.ts", import.meta.url), { type: "module" });
      worker.onmessage = (e: MessageEvent) => {
        const d = (e.data || {}) as { id?: number; type?: string; blob?: Blob; error?: string };
        if (d.type === "ready") {
          modelReady = true;
          readyResolvers.forEach((r) => r());
          readyResolvers = [];
        } else if (d.type === "audio" && typeof d.id === "number") {
          const r = pending.get(d.id);
          if (r) {
            pending.delete(d.id);
            r(d.blob ?? null);
          }
        } else if (d.type === "error") {
          if (d.error) lastError = d.error;
          if (typeof d.id === "number") {
            const r = pending.get(d.id);
            if (r) {
              pending.delete(d.id);
              r(null);
            }
          }
        }
      };
      worker.onerror = (e) => {
        workerDead = true;
        lastError = (e as ErrorEvent)?.message || "worker failed to start";
      };
    } catch (err) {
      worker = null;
      workerDead = true;
      lastError = String(err);
    }
  }
  return worker;
}

/** Start the one-time model load (only needed for novel/custom text). */
export function prewarmHarborVoice() {
  const w = getWorker();
  if (w) {
    try {
      w.postMessage({ type: "warm" });
    } catch {
      /* ignore */
    }
  }
}

function waitReady(ms: number): Promise<boolean> {
  if (modelReady) return Promise.resolve(true);
  if (workerDead || !getWorker()) return Promise.resolve(false);
  return new Promise((resolve) => {
    const fn = () => {
      clearTimeout(to);
      resolve(true);
    };
    const to = setTimeout(() => {
      readyResolvers = readyResolvers.filter((r) => r !== fn);
      resolve(false);
    }, ms);
    readyResolvers.push(fn);
  });
}

function generate(text: string, voice: string, timeoutMs = 60000): Promise<Blob | null> {
  const w = getWorker();
  if (!w) return Promise.resolve(null);
  const id = ++reqId;
  return new Promise((resolve) => {
    const t = setTimeout(() => {
      if (pending.has(id)) {
        pending.delete(id);
        lastError = "generation timed out";
        resolve(null);
      }
    }, timeoutMs);
    pending.set(id, (b) => {
      clearTimeout(t);
      resolve(b);
    });
    try {
      w.postMessage({ type: "gen", id, text, voice });
    } catch {
      clearTimeout(t);
      pending.delete(id);
      resolve(null);
    }
  });
}

/** Generate a novel phrase in the BACKGROUND and cache it for next time (never plays —
 *  the OS voice already spoke). Lazily loads the model only when novel text occurs. */
async function backgroundGenerate(key: string, text: string, voice: string) {
  if (workerDead || !getWorker()) return;
  if (!modelReady) {
    prewarmHarborVoice();
    const ok = await waitReady(60000);
    if (!ok) return;
  }
  const blob = await generate(text, voice, 60000);
  if (!blob) return;
  try {
    const buf = await blob.arrayBuffer();
    if (looksLikeAudio(buf)) await putCached(key, buf);
  } catch {
    /* nothing to keep */
  }
}

// ── device audio cache (IndexedDB, bounded LRU) ──────────────────────────────────
const A_DB = "harbor-voice";
const A_AUDIO = "audio";
const A_META = "meta";
const CACHE_MAX = 220;
let audioDb: Promise<IDBPDatabase> | null = null;

function getAudioDb() {
  if (!audioDb) {
    audioDb = openDB(A_DB, 2, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(A_AUDIO)) db.createObjectStore(A_AUDIO);
        if (!db.objectStoreNames.contains(A_META)) db.createObjectStore(A_META);
      },
    });
  }
  return audioDb;
}

const within = <T,>(p: Promise<T>, ms: number): Promise<T> =>
  new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("timed out")), ms);
    p.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      },
    );
  });

async function dropCached(key: string) {
  try {
    const db = await getAudioDb();
    await db.delete(A_AUDIO, key);
    await db.delete(A_META, key);
  } catch {
    /* ignore */
  }
}

/** A saved clip's bytes, or null. Clips are kept as plain bytes; one saved the old way (a Blob)
 *  is read once and re-saved as bytes — and if the tablet can't read it any more (Safari after a
 *  reload), it's dropped so the library's copy is fetched instead. */
async function getCached(key: string): Promise<ArrayBuffer | null> {
  try {
    const db = await getAudioDb();
    const v = (await db.get(A_AUDIO, key)) as unknown;
    if (v == null) return null;
    let buf: ArrayBuffer | null = null;
    if (v instanceof ArrayBuffer) buf = v;
    else if (typeof Blob !== "undefined" && v instanceof Blob) {
      try {
        buf = await within(v.arrayBuffer(), 1500);
      } catch {
        buf = null;
      }
      if (looksLikeAudio(buf)) void db.put(A_AUDIO, buf, key);
    }
    if (!looksLikeAudio(buf)) {
      health.healed++;
      health.last = "a saved clip wouldn't read";
      void dropCached(key);
      return null;
    }
    void db.put(A_META, Date.now(), key);
    return buf;
  } catch {
    return null;
  }
}

/** Once, a little after the screen loads: every clip saved the old way is read and kept as plain
 *  bytes, and any that won't read is dropped — so the first touch of each step after an update
 *  doesn't have to find that out for itself. Quiet work, one clip at a time. */
let tidied = false;
async function tidySavedClips() {
  if (tidied) return;
  tidied = true;
  try {
    const db = await getAudioDb();
    const keys = (await db.getAllKeys(A_AUDIO)) as IDBValidKey[];
    for (const k of keys) {
      const v = (await db.get(A_AUDIO, k)) as unknown;
      if (v instanceof ArrayBuffer && looksLikeAudio(v)) continue;
      let buf: ArrayBuffer | null = null;
      if (typeof Blob !== "undefined" && v instanceof Blob) {
        try {
          buf = await within(v.arrayBuffer(), 1500);
        } catch {
          buf = null;
        }
      }
      if (looksLikeAudio(buf)) await db.put(A_AUDIO, buf, k);
      else {
        health.healed++;
        health.last = "a saved clip wouldn't read";
        await dropCached(String(k));
      }
    }
  } catch {
    /* the next touch of each step sorts its own clip out */
  }
}
if (typeof window !== "undefined") window.setTimeout(() => void tidySavedClips(), 9000);

async function putCached(key: string, buf: ArrayBuffer) {
  try {
    const db = await getAudioDb();
    await db.put(A_AUDIO, buf, key);
    await db.put(A_META, Date.now(), key);
    const keys = (await db.getAllKeys(A_META)) as IDBValidKey[];
    if (keys.length > CACHE_MAX) {
      const metas = await Promise.all(
        keys.map(async (k) => ({ k, ts: ((await db.get(A_META, k)) as number) || 0 })),
      );
      metas.sort((a, b) => a.ts - b.ts);
      const drop = metas.slice(0, keys.length - CACHE_MAX);
      const tx = db.transaction([A_AUDIO, A_META], "readwrite");
      for (const d of drop) {
        void tx.objectStore(A_AUDIO).delete(d.k);
        void tx.objectStore(A_META).delete(d.k);
      }
      await tx.done;
    }
  } catch {
    /* ignore */
  }
}

// ── playback ─────────────────────────────────────────────────────────────────────
let currentAudio: HTMLAudioElement | null = null;
let currentUrl: string | null = null;
let currentSource: AudioBufferSourceNode | null = null;
let playSeq = 0;

// When the line being said is over. One line can then FOLLOW another ("That's focus." … "Brush
// my teeth") instead of starting on a timer and cutting the first one off.
let lineOver: Promise<boolean> = Promise.resolve(true);
let endLine: ((ended: boolean) => void) | null = null;

/** A new line begins: whatever was being said has been taken over. Returns the function that
 *  says this one is over (true = it finished by itself). */
function beginLine(): (ended: boolean) => void {
  endLine?.(false);
  let over = false;
  let settle: (v: boolean) => void = () => {};
  lineOver = new Promise<boolean>((r) => {
    settle = r;
  });
  const end = (ended: boolean) => {
    if (over) return;
    over = true;
    if (endLine === end) endLine = null;
    settle(ended);
  };
  endLine = end;
  return end;
}

export function stopHarborVoice() {
  playSeq++;
  endLine?.(false);
  try {
    if (currentSource) {
      try {
        currentSource.stop();
      } catch {
        /* already stopped */
      }
      try {
        currentSource.disconnect();
      } catch {
        /* ignore */
      }
      currentSource = null;
    }
    if (currentAudio) {
      currentAudio.pause();
      currentAudio.src = "";
      currentAudio = null;
    }
    if (currentUrl) {
      URL.revokeObjectURL(currentUrl);
      currentUrl = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
  } catch {
    /* ignore */
  }
}

/** How playing a clip went: it's sounding · something newer was asked for meanwhile · the
 *  bytes aren't a clip this tablet can play (get another copy) · the tablet won't let anything
 *  sound yet (nobody has touched the screen since it loaded). */
type Played = "played" | "stale" | "bad" | "blocked";

/** Decode a clip. (The callback form too: older iPad Safari has no promise form.) */
function decode(ctx: AudioContext, data: ArrayBuffer): Promise<AudioBuffer> {
  return new Promise<AudioBuffer>((resolve, reject) => {
    try {
      const p = ctx.decodeAudioData(data, resolve, reject) as Promise<AudioBuffer> | undefined;
      if (p && typeof p.then === "function") p.then(resolve, reject);
    } catch (e) {
      reject(e);
    }
  });
}

/** The plain audio element: for a tablet with no Web Audio, or one that can't decode a clip. */
async function playWithElement(buf: ArrayBuffer, onEnded?: () => void): Promise<boolean> {
  try {
    const url = URL.createObjectURL(new Blob([buf], { type: "audio/wav" }));
    const audio = new Audio(url);
    currentAudio = audio;
    currentUrl = url;
    audio.onended = () => {
      if (currentAudio === audio) currentAudio = null;
      if (currentUrl === url) {
        URL.revokeObjectURL(url);
        currentUrl = null;
      }
      onEnded?.();
    };
    await audio.play();
    return true;
  } catch {
    return false;
  }
}

async function playBuffer(buf: ArrayBuffer, seq: number, onEnded?: () => void): Promise<Played> {
  // The shared AudioContext — the SAME path as the chime (unlocked by a touch).
  const ctx = getAudioCtx();
  if (ctx) {
    // Wake it if it's asleep ("suspended", or Safari's "interrupted"), but never wait for good:
    // with no touch since the page loaded it can't wake, and a line that hangs here would
    // sound out of the blue at the next touch.
    if (ctx.state !== "running") {
      try {
        await within(ctx.resume(), 700);
      } catch {
        /* still asleep */
      }
    }
    if (seq !== playSeq) return "stale";
    if (ctx.state !== "running") return "blocked";
    let audioBuf: AudioBuffer;
    try {
      // (A copy: decoding empties the buffer it's given, and these bytes may be saved next.)
      audioBuf = await decode(ctx, buf.slice(0));
    } catch {
      // It won't decode here. One more way to sound it; if that fails too, these bytes are no good.
      if (seq !== playSeq) return "stale";
      return (await playWithElement(buf, onEnded)) ? "played" : "bad";
    }
    if (seq !== playSeq) return "stale";
    try {
      if (currentSource) {
        try {
          currentSource.stop();
        } catch {
          /* ignore */
        }
      }
      const src = ctx.createBufferSource();
      src.buffer = audioBuf;
      src.connect(ctx.destination);
      src.onended = () => {
        if (currentSource === src) currentSource = null;
        onEnded?.();
      };
      currentSource = src;
      src.start();
      return "played";
    } catch {
      return "blocked";
    }
  }
  // No Web Audio at all: the plain audio element.
  return (await playWithElement(buf, onEnded)) ? "played" : "blocked";
}

/** Speak in the Harbor Voice via the cascade. Fire-and-forget; never blocks. */
export function playHarborVoice(text: string, voice: string = HARBOR_VOICE) {
  if (typeof window === "undefined") return;
  const spoken = normalizeForSpeech(text);
  if (!spoken) return;
  stopHarborVoice();
  const seq = ++playSeq;
  const key = `${voice}|${spoken}`;
  const end = beginLine();
  const over = () => end(true);
  const asleep = () => {
    health.blocked++;
    health.last = "audio asleep (no touch since the screen loaded)";
    over();
  };
  void (async () => {
    // 1) the tablet's saved copy → instant. One that turns out not to play is thrown away, and
    //    the cascade carries on as if nothing had been saved (it used to end here, in silence).
    const cached = await getCached(key);
    if (seq !== playSeq) return;
    if (cached) {
      const r = await playBuffer(cached, seq, over);
      if (r === "stale") return;
      if (r === "blocked") return asleep();
      if (r === "played") {
        health.cache++;
        health.last = "saved clip";
        return;
      }
      health.healed++;
      health.last = "a saved clip wouldn't play";
      void dropCached(key);
    }
    // 2) the shared library (Bella) → fetch, keep, play
    const url = (await loadManifest()).phrases?.[spoken];
    if (seq !== playSeq) return;
    if (url) {
      const buf = await fetchStatic(url);
      if (buf) {
        void putCached(key, buf);
        if (seq !== playSeq) return;
        const r = await playBuffer(buf, seq, over);
        if (r === "stale") return;
        if (r === "blocked") return asleep();
        if (r === "played") {
          health.library++;
          health.last = "library clip";
          return;
        }
        void dropCached(key); // (it wouldn't play after all: not worth keeping)
      }
      if (seq !== playSeq) return;
    }
    // 3) anything else → the tablet's own voice now; Bella is made quietly for next time.
    if (speakOS(spoken, over)) {
      health.device++;
      health.last = url ? "device voice (the library clip didn't arrive)" : "device voice";
    } else {
      health.silent++;
      health.last = "nothing to say it with";
      over();
    }
    void backgroundGenerate(key, spoken, voice);
  })();
}

/** Say this once what's being said now is over, a breath later — never on top of it. If
 *  anything else is said (or the voice is stopped) meanwhile, it's dropped. */
export function playHarborVoiceAfter(text: string, gapMs = 350, voice: string = HARBOR_VOICE) {
  if (typeof window === "undefined") return;
  const seq = playSeq;
  void lineOver.then((ended) => {
    if (!ended || seq !== playSeq) return;
    window.setTimeout(() => {
      if (seq === playSeq) playHarborVoice(text, voice);
    }, gapMs);
  });
}

// ── debug / diagnostics (Parent menu → Debug tools) ──────────────────────────────
let manifestCount = 0;
let manifestVersion = "";
function refreshManifestStats() {
  void loadManifest().then((m) => {
    manifestCount = Object.keys(m.phrases || {}).length;
    manifestVersion = m.version || "";
  });
}
refreshManifestStats();

export type VoiceStatus = {
  supported: boolean;
  secureContext: boolean;
  libraryPhrases: number;
  libraryVersion: string;
  audioContext: string;
  osVoice: string | null;
  modelReady: boolean;
  modelLoading: boolean;
  lastError: string | null;
};

export function getVoiceStatus(): VoiceStatus {
  const ctx = getAudioCtx();
  return {
    supported: typeof window !== "undefined",
    secureContext: typeof window !== "undefined" ? window.isSecureContext : false,
    libraryPhrases: manifestCount,
    libraryVersion: manifestVersion,
    audioContext: ctx ? ctx.state : "none",
    osVoice: harborVoice()?.name ?? null,
    modelReady,
    modelLoading: !!worker && !modelReady && !workerDead,
    lastError,
  };
}

export async function voiceCacheCount(): Promise<number> {
  try {
    const db = await getAudioDb();
    return (await db.getAllKeys(A_AUDIO)).length;
  } catch {
    return 0;
  }
}

/** Run the cascade for a known LIBRARY phrase and report which tier played — the
 *  parent "Test voice" button. The tap also unlocks audio. */
export async function speakDiag(
  text = "You did it",
  voice: string = HARBOR_VOICE,
): Promise<{ tier: "cache" | "library" | "os" | "kokoro" | "none"; ok: boolean; ms: number; detail: string }> {
  const t0 = Date.now();
  const ms = () => Date.now() - t0;
  if (typeof window === "undefined") return { tier: "none", ok: false, ms: 0, detail: "no window" };
  const spoken = normalizeForSpeech(text);
  if (!spoken) return { tier: "none", ok: false, ms: 0, detail: "empty text" };
  stopHarborVoice();
  const seq = ++playSeq;
  const key = `${voice}|${spoken}`;
  try {
    const ctx = getAudioCtx();
    if (ctx && ctx.state !== "running") await within(ctx.resume(), 700);
  } catch {
    /* ignore */
  }

  const cached = await getCached(key);
  if (cached) {
    const r = await playBuffer(cached, seq);
    if (r === "played") return { tier: "cache", ok: true, ms: ms(), detail: "played from this tablet's saved clips" };
    if (r === "blocked") return { tier: "cache", ok: false, ms: ms(), detail: "audio is asleep — touch the screen and try again" };
    if (r === "bad") void dropCached(key); // (unreadable: the library's copy is fetched below)
  }

  const url = (await loadManifest()).phrases?.[spoken];
  if (url) {
    const buf = await fetchStatic(url);
    if (buf) {
      void putCached(key, buf);
      const r = await playBuffer(buf, seq);
      return {
        tier: "library",
        ok: r === "played",
        ms: ms(),
        detail:
          r === "played"
            ? cached
              ? "the saved clip was unreadable — replaced it and played the Harbor voice (Bella)"
              : "played the Harbor voice (Bella)"
            : r === "blocked"
              ? "audio is asleep — touch the screen and try again"
              : "downloaded but playback failed — check Audio state",
      };
    }
    return { tier: "library", ok: false, ms: ms(), detail: "couldn't download the clip — check Wi-Fi" };
  }

  speakOS(spoken);
  return { tier: "os", ok: "speechSynthesis" in window, ms: ms(), detail: "phrase not in library — used device voice" };
}

export async function reloadVoiceEngine(clearModel = false): Promise<void> {
  manifestPromise = null;
  try {
    worker?.terminate();
  } catch {
    /* ignore */
  }
  worker = null;
  modelReady = false;
  workerDead = false;
  lastError = null;
  readyResolvers = [];
  pending.clear();
  refreshManifestStats();
  if (clearModel && typeof caches !== "undefined") {
    try {
      await caches.delete("transformers-cache");
      await caches.delete("kokoro-voices");
    } catch {
      /* ignore */
    }
  }
}

export async function clearVoiceCache(): Promise<void> {
  try {
    const db = await getAudioDb();
    await db.clear(A_AUDIO);
    await db.clear(A_META);
  } catch {
    /* ignore */
  }
}
