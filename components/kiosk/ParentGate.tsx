"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Gift, Lock, Pill, Settings, ShieldCheck, Sprout, X, type LucideIcon } from "lucide-react";
import { PinPad } from "./PinPad";
import { StepPic } from "./StepPic";
import { haptic, HAPTIC, play } from "@/lib/kiosk/feedback";
import { KIconButton } from "./ui";
import { cn } from "@/lib/cn";
import { notePinRight, notePinWrong, readPinTries } from "@/lib/kiosk/pinTries";
import { padOpened, type PinAsk } from "@/lib/kiosk/pinAsk";

const ASK_ICON: Record<NonNullable<PinAsk["icon"]>, LucideIcon> = { settings: Settings, medicine: Pill, timeoff: Sprout, reward: Gift, check: ShieldCheck };

/** Full-screen PIN challenge. Calls onSuccess() when the PIN verifies.
 *
 *  With an `ask` it says what the PIN is FOR before anything else: who is asking, the thing
 *  itself, what it costs, and what the PIN will do. A kid sent to fetch a grown-up has usually
 *  forgotten by the time they arrive, so the wall remembers for them (lib/kiosk/pinAsk.ts). */
export function ParentGate({
  verify,
  onSuccess,
  onCancel,
  title = "Enter your PIN",
  subtitle = "Enter your PIN to continue.",
  ask = null,
  face = null,
}: {
  verify: (pin: string) => Promise<boolean>;
  onSuccess: () => void;
  onCancel: () => void;
  title?: string;
  subtitle?: string;
  /** What it's for. */
  ask?: PinAsk | null;
  /** The face of whoever is asking, beside the first line. */
  face?: ReactNode;
}) {
  const [error, setError] = useState(false);
  // PIN rate-limiting (Edge Cases §H1): after 5 wrong tries, a soft escalating
  // cooldown — never a harsh lockout, but slow enough to defeat brute force.
  // (One count for the whole wall, kept across dialogs and reloads: lib/kiosk/pinTries.ts.)
  const [lockUntil, setLockUntil] = useState(() => readPinTries(Date.now()).lockUntil);
  const [nowTs, setNowTs] = useState(() => Date.now());
  useEffect(() => {
    if (lockUntil <= nowTs) return;
    const id = setInterval(() => setNowTs(Date.now()), 500);
    return () => clearInterval(id);
  }, [lockUntil, nowTs]);
  const locked = nowTs < lockUntil;
  const secsLeft = Math.max(0, Math.ceil((lockUntil - nowTs) / 1000));

  // The wall knows a pad is up (it waits before resting), and what it was for if nobody answers.
  const asked = useRef(ask);
  const leave = useRef<ReturnType<typeof padOpened> | null>(null);
  useEffect(() => {
    const l = padOpened(asked.current);
    leave.current = l;
    return () => l();
  }, []);

  async function handle(pin: string) {
    if (locked) return;
    if (await verify(pin)) {
      notePinRight();
      leave.current?.("ok");
      onSuccess();
      return;
    }
    const tries = notePinWrong(Date.now());
    setError(true);
    haptic(HAPTIC.errorSoft); // soft, non-judgmental — never harsh (§11.1)
    play("error");
    setTimeout(() => setError(false), 600);
    if (tries.lockUntil) {
      setLockUntil(tries.lockUntil); // 30s → … → 5 min
      setNowTs(Date.now());
    }
  }
  const close = () => {
    leave.current?.("cancel");
    onCancel();
  };

  const Icon = ask?.icon ? ASK_ICON[ask.icon] : ShieldCheck;
  const line = locked ? `Let’s try again in a bit · ${secsLeft}s` : error ? "Not quite. Try again." : ask ? ask.does : subtitle;
  return (
    <div
      className="ksheet-scrim fixed inset-0 z-50 flex items-center justify-center overflow-y-auto px-6 py-4 text-ktext backdrop-blur-md"
      style={{ background: "var(--k-scrim)" }}
      role="dialog"
      aria-modal="true"
      aria-label={ask ? `${ask.lead} ${ask.what}. Enter your PIN.` : title}
    >
      <div className="ksheet-panel pin-gate" data-ask={ask ? "" : undefined}>
        <KIconButton variant="ghost" onClick={close} className="kiosk-tap absolute right-3 top-3 rounded-full" aria-label="Close">
          <X className="h-6 w-6" />
        </KIconButton>

        {ask ? (
          <div className="pin-ask">
            <p className="pin-ask__lead">
              {face && <span className="pin-ask__face">{face}</span>}
              <span className="min-w-0">{ask.lead}</span>
            </p>
            <div className="pin-ask__thing">
              <span className="pin-ask__pic" aria-hidden>
                {ask.pic ? <StepPic e={ask.pic} className="h-[62%] w-[62%]" /> : <Icon className="h-[46%] w-[46%]" strokeWidth={2} />}
              </span>
              <h2 className="pin-ask__what">{ask.what}</h2>
            </div>
            {ask.facts && ask.facts.length > 0 && (
              <ul className="pin-ask__facts">
                {ask.facts.map((f) => (
                  <li key={f}>{f}</li>
                ))}
              </ul>
            )}
          </div>
        ) : (
          <>
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-kwater/12">
              <Lock className="h-6 w-6 text-kwater" strokeWidth={2.2} />
            </span>
            <h2 className="mt-4 text-balance text-center font-display text-[26px] font-extrabold leading-tight tracking-tight text-ktext">{title}</h2>
          </>
        )}

        <div className="pin-gate__pad">
          {ask && (
            <p className="flex items-center justify-center gap-2 font-display text-[19px] font-bold leading-tight text-ktext">
              <Lock className="h-[18px] w-[18px] text-kwater" strokeWidth={2.4} /> A grown-up&apos;s PIN
            </p>
          )}
          <p className={cn("mt-1.5 text-balance text-center text-[16px] transition-colors duration-500", error ? "font-semibold text-kwarn" : "text-kmute")} aria-live="polite">
            {line}
          </p>
          {!locked && (
            <div className="mt-7">
              <PinPad onComplete={handle} shake={error} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
