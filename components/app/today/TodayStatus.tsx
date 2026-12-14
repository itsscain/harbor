"use client";

import { useState } from "react";
import type { LucideIcon } from "lucide-react";
import { Backpack, ChevronDown } from "lucide-react";
import { Sheet } from "@/components/ui/Sheet";
import type { ChipChild } from "@/components/ui/Chips";
import { houseModeMeta } from "@/lib/command";
import { HOUSE_MODE_ICON } from "@/components/ui/mode-icons";
import type { TodayModel } from "@/lib/today";
import { HouseModeBar } from "./HouseModeBar";
import { DaysOffCard } from "./DaysOffCard";
import { cn } from "@/lib/cn";

/** The state of the house, in two chips under the greeting: the house mode and whether there's
 *  school. They used to be two whole sections at the bottom of Today; now they say what's on at a
 *  glance, and a tap opens the same controls in a sheet. */
export function TodayStatus({ mode, daysOff, kids, todayKey }: { mode: TodayModel["houseMode"]; daysOff: TodayModel["daysOff"]; kids: ChipChild[]; todayKey: string }) {
  const [open, setOpen] = useState<"mode" | "school" | null>(null);
  const meta = houseModeMeta(mode.mode);
  const on = mode.mode !== "normal";
  const until = on && mode.until ? new Date(mode.until).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : null;

  return (
    <>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-0.5 [scrollbar-width:none] sm:mx-0 sm:px-0">
        <StatusChip icon={HOUSE_MODE_ICON[mode.mode]} tint={on ? meta.tint : null} onClick={() => setOpen("mode")} label={on ? `${meta.label}${until ? ` until ${until}` : ""}` : "Normal day"} what="House mode" />
        {kids.length > 0 && (
          <StatusChip
            icon={Backpack}
            tint={daysOff.today ? "#56c7e0" : null}
            onClick={() => setOpen("school")}
            label={daysOff.today ? "No school today" : "Days off"}
            what="Days off school"
          />
        )}
      </div>

      <Sheet open={open === "mode"} onClose={() => setOpen(null)} title="House mode" description="One tap changes every screen in the house.">
        <HouseModeBar mode={mode} kids={kids} bare onApplied={() => setOpen(null)} />
      </Sheet>
      <Sheet open={open === "school"} onClose={() => setOpen(null)} title="Days off school" description="A snow day, a sick day, a whole break. School-day routines rest and the weekend ones run.">
        <DaysOffCard daysOff={daysOff} kids={kids} todayKey={todayKey} bare />
      </Sheet>
    </>
  );
}

function StatusChip({ icon: Icon, label, what, tint, onClick }: { icon: LucideIcon; label: string; what: string; tint: string | null; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`${what}: ${label}. Change it.`}
      className={cn("tap flex min-h-11 shrink-0 items-center gap-2 rounded-full border px-3.5 text-[15px] font-semibold transition active:scale-[0.97]", tint ? "text-fg" : "border-line-strong text-fg-muted hover:text-fg")}
      style={tint ? { borderColor: tint, background: `${tint}26` } : undefined}
    >
      <Icon className="h-[18px] w-[18px]" strokeWidth={2.1} style={tint ? { color: tint } : undefined} aria-hidden />
      {label}
      <ChevronDown className="h-4 w-4 text-fg-subtle" aria-hidden />
    </button>
  );
}
