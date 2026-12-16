"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Check } from "lucide-react";
import type { useKiosk } from "../useKiosk";
import type { KioskChild } from "@/lib/kiosk/types";
import { trustedNow, tzOf } from "@/lib/kiosk/time";
import { dayKeyInTz } from "@/lib/tz";
import { firstName } from "@/lib/members";
import { childColor } from "@/lib/kiosk/colors";
import { SLIP_AREAS, SLIP_DAY_MOST, SLIP_HARD_DAY, SLIP_LEVELS, readSlipSettings, slipChoices, tallyDay, type SlipChoice } from "@/lib/slips";
import { readPlan } from "@/lib/discipline";
import { KButton, KSheet } from "../ui";
import { StepPic } from "../StepPic";

type Kiosk = ReturnType<typeof useKiosk>;
type Choice = SlipChoice;

/** A grown-up logs a slip at the wall (the PIN was asked before this opens). One tap on what
 *  happened: it lands on the kid's own screen with what makes it right, and syncs to the phones.
 *  The list is the family's named slips, then their house rules; a family with no named slips
 *  yet gets Harbor's own list, by area. What the slip sets off is the family's plan: the
 *  database does it when the slip arrives, the same as from a phone. */
export function SlipLog({ kiosk, child, onClose }: { kiosk: Kiosk; child: KioskChild; onClose: () => void }) {
  const { state } = kiosk;
  const [logged, setLogged] = useState<string | null>(null);
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  if (!state) return null;
  const name = firstName(child.name);
  const choices: Choice[] = slipChoices(state.snapshot.house_rules, readSlipSettings(child.settings).focus);
  const now = trustedNow(state);
  const today = tallyDay(state.snapshot.slips, child.id, dayKeyInTz(now, tzOf(state)), tzOf(state));
  const full = today.count >= SLIP_DAY_MOST;
  const planOn = readPlan(state.snapshot.household.settings).on;
  // The family's own, in their order; Harbor's list by area; house rules last.
  const groups: { name: string | null; list: Choice[] }[] = [
    { name: null, list: choices.filter((c) => !c.rule && !c.area) },
    ...SLIP_AREAS.map((a) => ({ name: a.name, list: choices.filter((c) => c.area === a.key) })),
    { name: "House rules", list: choices.filter((c) => c.rule) },
  ].filter((g) => g.list.length > 0);

  const log = (c: Choice) => {
    if (full || logged) return;
    kiosk.addSlip(child.id, { rule_id: c.rule_id, label: c.label, emoji: c.emoji, fix: c.fix, level: c.level });
    setLogged(c.label);
    timer.current = window.setTimeout(onClose, 1300);
  };

  return (
    <KSheet
      title={`A slip for ${name}`}
      accent={childColor(child)}
      onClose={onClose}
      footer={
        <KButton variant="tonal" onClick={onClose} className="w-full">
          {logged ? "Done" : "Cancel"}
        </KButton>
      }
    >
      <div className="px-5 pb-3 pt-1">
        {logged ? (
          <div className="tide-in flex flex-col items-center gap-3 py-8 text-center" role="status">
            <span className="grid h-16 w-16 place-items-center rounded-full bg-kgood/16 text-kgood">
              <Check className="h-8 w-8" strokeWidth={2.8} />
            </span>
            <p className="font-display text-[22px] font-bold text-ktext">{logged}</p>
            <p className="text-[16px] font-medium text-kmute">
              It&apos;s on {name}&apos;s own screen, with what makes it right.{planOn ? " Your plan does the rest, and your phone says what it did." : ""}
            </p>
          </div>
        ) : (
          <>
            <p className="pb-3 text-[15px] font-medium leading-snug text-kmute">
              {full
                ? `That's ${SLIP_DAY_MOST} today, the most Harbor counts in a day. Tomorrow starts fresh.`
                : today.count >= SLIP_HARD_DAY
                  ? `That's ${today.count} today. It may be a hard day: a calm break can do more than another slip.`
                  : `Tap what happened. ${name} sees it on their own screen, with what makes it right.`}
            </p>
            {groups.map((g, gi) => (
              <section key={g.name ?? "own"} className={gi > 0 ? "pt-4" : undefined}>
                {g.name && <h3 className="pb-2 text-[14px] font-bold uppercase tracking-wide text-kmute">{g.name}</h3>}
                <ul className="grid gap-2 sm:grid-cols-2">
                  {g.list.map((c, i) => (
                    <li key={c.key} className="tide-in" style={{ "--i": Math.min(i, 8) } as CSSProperties}>
                      <button type="button" disabled={full} onClick={() => log(c)} className="slip-pick kiosk-tap">
                        <span className="slip-pick__pic">{c.emoji ? <StepPic e={c.emoji} className="h-8 w-8 text-[26px]" /> : null}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block font-display text-[17px] font-bold leading-tight text-ktext">{c.label}</span>
                          <span className="mt-0.5 block text-[14px] font-medium leading-snug text-kmute">{c.rule ? "A house rule" : c.fix}</span>
                        </span>
                        <span className="slip-pick__level" data-level={c.level}>
                          <i aria-hidden />
                          {SLIP_LEVELS[c.level - 1].name}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </>
        )}
      </div>
    </KSheet>
  );
}
