"use client";

import { useState } from "react";
import { ShieldCheck } from "lucide-react";
import { PinPad } from "./PinPad";
import { NightHarbor } from "./rest/NightHarbor";

/** The last first-run step: a 4-digit PIN for the grown-ups, under the lit lighthouse. */
export function PinSetup({ onDone }: { onDone: (pin: string) => Promise<void> }) {
  const [first, setFirst] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function handle(pin: string) {
    if (!first) {
      setFirst(pin);
      setError(null);
      return;
    }
    if (pin !== first) {
      setError("Those didn't match. Let's try again.");
      setFirst(null);
      return;
    }
    void onDone(pin);
  }

  return (
    <NightHarbor lit>
      <div className="first-run__panel first-run__panel--card tide-in items-center text-center">
        <span className="grid h-16 w-16 place-items-center rounded-full bg-kwater/15 text-kwater ring-1 ring-kwater/30">
          <ShieldCheck className="h-8 w-8" />
        </span>
        <h1 key={first ? "again" : "first"} className="tide-fade mt-4 font-display text-[30px] font-extrabold leading-tight tracking-tight text-white">
          {first ? "One more time" : "Choose a grown-up PIN"}
        </h1>
        <p className="mt-2 max-w-[22rem] text-[17px] leading-snug text-white/65">{first ? "Type the same four numbers again." : "Four numbers that keep settings safe from little hands. Kids never need it."}</p>
        <p role="alert" className="mt-3 min-h-6 text-[16px] font-semibold text-kdanger">
          {error}
        </p>
        <div className="mt-2">
          <PinPad onComplete={handle} shake={!!error} />
        </div>
      </div>
    </NightHarbor>
  );
}
