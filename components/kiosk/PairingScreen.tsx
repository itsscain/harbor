"use client";

import { useEffect, useRef, useState } from "react";
import { LighthouseMark } from "@/components/brand/Logo";
import { KButton } from "./ui";
import { NightHarbor } from "./rest/NightHarbor";

const STEPS = ["On your phone, open the Harbor app.", "Tap More, then Screens, then Add a screen.", "Type the code it shows you, right here."];

/** A wall's very first screen: the harbor at night with its lighthouse dark, and three plain
 *  steps to connect it. (Connecting is what lights it — LightingMoment.) */
export function PairingScreen({ onPair }: { onPair: (code: string) => Promise<void> }) {
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const autoTried = useRef(false);

  async function attempt(value: string) {
    setBusy(true);
    setError(null);
    try {
      await onPair(value);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
      setBusy(false);
    }
  }

  // A one-time setup link (/kiosk?code=XXXX) prefills and auto-pairs.
  useEffect(() => {
    if (autoTried.current) return;
    const c = new URLSearchParams(window.location.search).get("code");
    if (c) {
      autoTried.current = true;
      const normalized = c.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setCode(normalized);
      void attempt(normalized);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <NightHarbor lit={false}>
      <div className="first-run__panel tide-in">
        <p className="flex items-center gap-3 text-[15px] font-bold uppercase tracking-[0.14em] text-kbeacon">
          <LighthouseMark className="h-9 w-9 text-kbeacon" /> First-time setup
        </p>
        <h1 className="mt-4 text-balance font-display text-[clamp(34px,5.4vmin,52px)] font-extrabold leading-[1.04] tracking-tight text-white">Let&apos;s light your Harbor</h1>
        <ol className="mt-6 space-y-3">
          {STEPS.map((s, i) => (
            <li key={s} className="tide-in flex items-center gap-3.5 text-[clamp(17px,2.5vmin,21px)] font-medium leading-snug text-white/85" style={{ ["--i" as string]: i + 2 }}>
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/10 font-display text-[17px] font-bold text-white ring-1 ring-white/15">{i + 1}</span>
              {s}
            </li>
          ))}
        </ol>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void attempt(code);
          }}
          className="tide-in mt-7 space-y-4"
          style={{ ["--i" as string]: 5 }}
        >
          <input
            value={code.length > 4 ? `${code.slice(0, 4)}-${code.slice(4, 8)}` : code}
            onChange={(e) => setCode(e.target.value.replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 8))}
            placeholder="ABCD-EFGH"
            aria-label="The code from your phone"
            autoCapitalize="characters"
            autoCorrect="off"
            autoComplete="off"
            spellCheck={false}
            inputMode="text"
            className="first-run__code"
          />
          {error && (
            <p role="alert" className="tide-fade rounded-2xl bg-kdanger/15 px-4 py-3 text-[16px] font-medium text-kdanger ring-1 ring-kdanger/30">
              {error}
            </p>
          )}
          <KButton type="submit" variant="beacon" size="lg" disabled={busy || code.trim().length < 4} className="kiosk-tap h-[68px] w-full rounded-[22px] text-[21px]">
            {busy ? "Connecting…" : "Connect this screen"}
          </KButton>
        </form>

        <p className="mt-5 text-[15px] leading-relaxed text-white/55">New to Harbor? Make your free account on your phone first. After this one step, the wall works with or without the internet.</p>
      </div>
    </NightHarbor>
  );
}
