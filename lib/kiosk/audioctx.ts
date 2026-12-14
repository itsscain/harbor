"use client";

// One shared Web Audio context for ALL kiosk sound — the success chime AND the Harbor
// Voice. Tablets gate HTMLAudioElement.play() and speechSynthesis separately from Web
// Audio, so a refresh could leave the chime audible but voice silent. Routing voice
// through this same context means: if the chime plays, the voice plays too. The context
// is unlocked/resumed on the first user gesture (see resumeAudioCtx).

let audioCtx: AudioContext | null = null;

export function getAudioCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  try {
    if (!audioCtx) {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      audioCtx = new Ctor();
    }
    return audioCtx;
  } catch {
    return null;
  }
}

/** Resume the context (call on any user gesture so later sound/voice can play). Anything but
 *  "running" needs it: "suspended", and Safari's "interrupted" (after the tablet locked, or
 *  another app took the audio), which doesn't always wake by itself. */
export function resumeAudioCtx(): void {
  const ctx = getAudioCtx();
  if (ctx && ctx.state !== "running") void ctx.resume().catch(() => {});
}

/** iPad Safari only lets the tablet's own voice speak once it has been asked to from inside a
 *  touch. Harbor asks a moment AFTER the touch (it looks for a recorded clip first), so the first
 *  touch after a load says an empty line: from then on the device voice may speak. */
let speechPrimed = false;
function primeSpeech(): void {
  if (speechPrimed) return;
  speechPrimed = true;
  try {
    const ss = window.speechSynthesis;
    if (!ss || ss.speaking || ss.pending) return;
    const u = new SpeechSynthesisUtterance("");
    u.volume = 0;
    ss.speak(u);
  } catch {
    /* no device voice here */
  }
}

// Unlock audio on the first user gesture so the chime AND voice can play afterwards
// (mobile/tablet browsers start the context suspended until a gesture).
if (typeof window !== "undefined") {
  try {
    const unlock = () => {
      resumeAudioCtx();
      primeSpeech();
    };
    window.addEventListener("pointerdown", unlock, { passive: true });
    window.addEventListener("touchstart", unlock, { passive: true });
    window.addEventListener("keydown", unlock);
  } catch {
    /* ignore */
  }
}
