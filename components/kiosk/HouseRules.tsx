"use client";

import type { CSSProperties } from "react";
import { ScrollText, Volume2, X } from "lucide-react";
import type { KioskHouseRule } from "@/lib/kiosk/types";
import { speak } from "@/lib/kiosk/feedback";
import { Pressable } from "./Pressable";
import { StepPic } from "./StepPic";
import { KButton, KEmpty, KPageHead } from "./ui";

/** The family's rules, on the wall for everyone to read: what we do here, and — calmly, in
 *  order — what happens when a choice slips. Nothing to tick; tap one to hear it. */
export function HouseRules({ rules, onClose }: { rules: KioskHouseRule[]; onClose: () => void }) {
  const list = [...rules].sort((a, b) => a.sort_order - b.sort_order);
  const ours = list.filter((r) => r.kind === "rule");
  const ladder = list.filter((r) => r.kind === "consequence");
  const say = (r: KioskHouseRule, n?: number) => speak(`${n ? `Step ${n}. ` : ""}${r.title}. ${r.detail ?? ""}`);

  return (
    <div className="tab-in fixed inset-0 z-40 flex flex-col gap-3 overflow-hidden bg-kbg px-6 pb-6 pt-4 text-ktext" role="dialog" aria-modal="true" aria-label="House rules">
      <KPageHead
        title="House rules"
        sub="Tap one to hear it"
        right={
          <KButton variant="panel" onClick={onClose} className="h-[52px] rounded-[18px]">
            <X className="h-5 w-5" /> Close
          </KButton>
        }
      />
      {ours.length + ladder.length === 0 ? (
        <div className="grid min-h-0 flex-1 place-items-center pb-16">
          <KEmpty icon={ScrollText} title="No house rules yet" hint="A grown-up can add them in the Harbor app." />
        </div>
      ) : (
        <div className="soft-scroll -mx-2 min-h-0 flex-1 overflow-y-auto px-2 pb-2 pt-1">
          <div className="mx-auto grid max-w-[1100px] items-start gap-x-8 gap-y-7 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
            {ours.length > 0 && (
              <section>
                <h2 className="tide-fade pb-3 pl-1 font-display text-[21px] font-bold text-ktext">In our home</h2>
                <ul className="space-y-2.5">
                  {ours.map((r, i) => (
                    <li key={r.id} className="tide-in" style={{ "--i": i + 1 } as CSSProperties}>
                      <Pressable haptics onClick={() => say(r)} className="rules-row">
                        <span className="rules-row__pic">{r.emoji ? <StepPic e={r.emoji} className="h-9 w-9 text-[30px]" /> : <ScrollText className="h-6 w-6 text-kwater" />}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block font-display text-[22px] font-bold leading-tight text-ktext">{r.title}</span>
                          {r.detail && <span className="mt-0.5 block text-[16px] leading-snug text-kmute">{r.detail}</span>}
                        </span>
                        <Volume2 className="h-5 w-5 shrink-0 text-kmute/70" aria-hidden />
                      </Pressable>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {ladder.length > 0 && (
              <section>
                <h2 className="tide-fade pl-1 font-display text-[21px] font-bold text-ktext">If a choice slips</h2>
                <p className="tide-fade pb-3 pl-1 text-[15px] font-medium text-kmute">The same calm steps, every time. No surprises.</p>
                <ol className="rules-ladder">
                  {ladder.map((r, i) => (
                    <li key={r.id} className="tide-in" style={{ "--i": ours.length + i + 1 } as CSSProperties}>
                      <Pressable haptics onClick={() => say(r, i + 1)} className="rules-row">
                        <span className="rules-row__step">{i + 1}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block font-display text-[20px] font-bold leading-tight text-ktext">{r.title}</span>
                          {r.detail && <span className="mt-0.5 block text-[16px] leading-snug text-kmute">{r.detail}</span>}
                        </span>
                        {r.emoji && <StepPic e={r.emoji} className="h-8 w-8 shrink-0 text-[26px]" />}
                      </Pressable>
                    </li>
                  ))}
                </ol>
              </section>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
