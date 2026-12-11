"use client";

import { useEffect, useState } from "react";
import { Lock, X } from "lucide-react";
import { PinPad } from "./PinPad";
import { haptic, HAPTIC, play } from "@/lib/kiosk/feedback";
import { KIconButton } from "./ui";
import { cn } from "@/lib/cn";
import { notePinRight, notePinWrong, readPinTries } from "@/lib/kiosk/pinTries";

/** Full-screen PIN challenge. Calls onSuccess() when the PIN verifies. */
export function ParentGate({
  verify,
  onSuccess,
  onCancel,
  title = "Enter your PIN",
  subtitle = "Enter your PIN to continue.",
}: {
  verify: (pin: string) => Promise<boolean>;
  onSuccess: () => void;
  onCancel: () => void;
  title?: string;
  subtitle?: string;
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

  async function handle(pin: string) {
    if (locked) return;
    if (await verify(pin)) {
      notePinRight();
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

  return (
    <div
      className="ksheet-scrim fixed inset-0 z-50 flex items-center justify-center overflow-y-auto px-6 py-4 text-ktext backdrop-blur-md"
      style={{ background: "var(--k-scrim)" }}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="ksheet-panel relative flex w-full max-w-[390px] flex-col items-center rounded-[32px] bg-kpanel px-8 pb-7 pt-9 shadow-k-pop ring-1 ring-kline/60">
        <KIconButton variant="ghost" onClick={onCancel} className="kiosk-tap absolute right-3 top-3 rounded-full" aria-label="Close">
          <X className="h-6 w-6" />
        </KIconButton>
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-kwater/12">
          <Lock className="h-6 w-6 text-kwater" strokeWidth={2.2} />
        </span>
        <h2 className="mt-4 text-balance text-center font-display text-[26px] font-extrabold leading-tight tracking-tight text-ktext">{title}</h2>
        <p className={cn("mt-1.5 text-balance text-center text-[16px] transition-colors duration-500", error ? "font-semibold text-kwarn" : "text-kmute")} aria-live="polite">
          {locked ? `Let’s try again in a bit · ${secsLeft}s` : error ? "Not quite. Try again." : subtitle}
        </p>
        {!locked && (
          <div className="mt-7">
            <PinPad onComplete={handle} shake={error} />
          </div>
        )}
      </div>
    </div>
  );
}
