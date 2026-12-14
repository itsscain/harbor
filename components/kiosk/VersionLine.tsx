"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, CloudOff, Download } from "lucide-react";
import { BUILD_ID } from "@/lib/kiosk/deviceState";

/** In the wall's Settings: is this wall on the newest version? A wall loads new versions by
 *  itself while it rests (lib/kiosk/autoUpdate.ts); this says so, and offers to load one now
 *  when a grown-up is standing right there. A plain reload, like the one it does on its own. */
export function VersionLine() {
  const [state, setState] = useState<"asking" | "current" | "newer" | "unknown">("asking");
  useEffect(() => {
    let alive = true;
    void (async () => {
      let next: "current" | "newer" | "unknown" = "unknown";
      if (BUILD_ID === "dev") next = "current";
      else if (typeof navigator === "undefined" || navigator.onLine) {
        try {
          const res = await fetch("/api/version", { cache: "no-store" });
          const live = res.ok ? (((await res.json()) as { build?: string }).build ?? null) : null;
          if (live) next = live === BUILD_ID ? "current" : "newer";
        } catch {
          /* offline or mid-release: say so */
        }
      }
      if (alive) setState(next);
    })();
    return () => {
      alive = false;
    };
  }, []);

  if (state === "asking") return <p className="min-h-11 px-1 pt-3 text-[15px] text-kmute">Checking for a newer version…</p>;
  if (state === "newer") {
    return (
      <div className="tide-fade mt-3 flex items-center gap-3 rounded-xl bg-kwater/12 py-2.5 pl-4 pr-2.5 ring-1 ring-kwater/30">
        <p className="min-w-0 flex-1 text-[15px] font-medium leading-snug text-ktext">A newer version is ready. It loads by itself while the wall rests.</p>
        <button type="button" onClick={() => window.location.reload()} className="kiosk-tap inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl bg-kwater px-4 text-[15px] font-semibold text-konwater">
          <Download className="h-[18px] w-[18px]" /> Load it now
        </button>
      </div>
    );
  }
  return (
    <p className="tide-fade flex min-h-11 items-center gap-2 px-1 pt-3 text-[15px] font-medium text-kmute">
      {state === "current" ? (
        <>
          <CheckCircle2 className="h-[18px] w-[18px] text-kgood" /> This wall is on the newest version.
        </>
      ) : (
        <>
          <CloudOff className="h-[18px] w-[18px]" /> Couldn&apos;t check for a newer version. The wall will check again by itself.
        </>
      )}
    </p>
  );
}
