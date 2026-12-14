"use client";

// Being shown around: the wall's tour (once per tablet, right after it's connected) and a kid's
// first time on their own screen (once per kid per tablet). Kept on the device, like the wall's
// other choices (wallPrefs.ts): it's about what THIS screen has shown the people in front of it.

const WALL_DONE = "harbor-wall-tour";
const WALL_OFFER = "harbor-tour-offer";
const KID_SEEN = "harbor-kid-intro";

/** This tablet was just connected: offer the look around once the wall opens. */
export function offerWallTour() {
  try {
    sessionStorage.setItem(WALL_OFFER, "1");
  } catch {
    /* private mode: no offer */
  }
}

/** Is the look around waiting to be offered? (Read once, as the wall opens.) */
export function wallTourWaiting(): boolean {
  try {
    return sessionStorage.getItem(WALL_OFFER) === "1" && localStorage.getItem(WALL_DONE) !== "done";
  } catch {
    return false;
  }
}

/** Finished, skipped or turned down: it's never offered again (Settings → Show me around replays it). */
export function wallTourDone() {
  try {
    localStorage.setItem(WALL_DONE, "done");
    sessionStorage.removeItem(WALL_OFFER);
  } catch {
    /* private mode */
  }
}

function seenKids(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(KID_SEEN) ?? "[]") as unknown;
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function kidIntroSeen(childId: string): boolean {
  return seenKids().includes(childId);
}

export function markKidIntroSeen(childId: string) {
  try {
    const all = seenKids();
    if (!all.includes(childId)) localStorage.setItem(KID_SEEN, JSON.stringify([...all, childId].slice(-40)));
  } catch {
    /* private mode */
  }
}
