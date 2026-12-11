import { serviceDay } from "./time";
import type { KioskState } from "./types";

type Asker = { state: KioskState | null; requestSomething: (childId: string, kind: string) => void };

/** A grounded kid finished every routine today → ask the grown-ups to lift it, once a day per
 *  kid. They get a push and can lift it with one tap — it stays their call. */
export function reportGroundedDayDone(kiosk: Asker, childId: string) {
  if (!kiosk.state) return;
  const today = serviceDay(kiosk.state);
  const key = `harbor-grounded-done-${childId}`;
  try {
    if (localStorage.getItem(key) === today) return;
    localStorage.setItem(key, today);
  } catch {
    /* storage blocked: the pending-request check below still stops repeats */
  }
  const pending = (kiosk.state.snapshot.requests ?? []).some((r) => r.child_id === childId && r.kind === "grounded_done" && r.status === "pending");
  if (!pending) kiosk.requestSomething(childId, "grounded_done");
}
