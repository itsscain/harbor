"use client";

import { useEffect, useRef, useState } from "react";
import { Pill, ShieldCheck, Utensils } from "lucide-react";
import type { KioskMedication } from "@/lib/kiosk/types";
import { formatClock } from "@/lib/kiosk/calendar";
import { onColor } from "@/lib/kiosk/colors";
import { speak, chime, haptic, HAPTIC } from "@/lib/kiosk/feedback";
import { ParentGate } from "./ParentGate";
import { KSheet } from "./ui";
import { Pressable } from "./Pressable";
import { StepPic } from "./StepPic";
import { DrawCheck } from "./fx/DrawCheck";

/** The calm, dignified med-taking moment (§4.3). A supportive ritual — NOT a dosing
 *  system, NO points/confetti. For parent-administered meds, the confirm is PIN-gated. */
export function MedMoment({
  med,
  doseTime,
  accent,
  verifyPin,
  readAloud,
  onConfirm,
  onClose,
}: {
  med: KioskMedication;
  doseTime: string;
  accent: string;
  verifyPin: (pin: string) => Promise<boolean>;
  readAloud: boolean;
  onConfirm: (by: "child" | "parent") => void;
  onClose: () => void;
}) {
  const [gate, setGate] = useState(false);
  const [done, setDone] = useState(false);
  const spoke = useRef(false);

  useEffect(() => {
    if (!spoke.current && readAloud) {
      spoke.current = true;
      speak("Time for your medicine", readAloud);
    }
  }, [readAloud]);

  function confirm(by: "child" | "parent") {
    if (done) return;
    setDone(true);
    chime(true);
    haptic(HAPTIC.arrive, true);
    if (readAloud) speak("Nice. That's looking after yourself.", readAloud);
    window.setTimeout(() => onConfirm(by), 1900);
  }

  const big = "flex min-h-[68px] w-full items-center justify-center gap-2.5 rounded-[22px] font-display text-[21px] font-extrabold";
  return (
    <>
      <div data-wall="night">
        <KSheet onClose={onClose} title={done ? null : <p className="pt-1 text-[15px] font-semibold text-kmute">Medicine time · {formatClock(doseTime)}</p>}>
          {done ? (
            <div className="tide-in flex flex-col items-center px-8 py-14 text-center">
              <span className="flex h-28 w-28 items-center justify-center rounded-full" style={{ background: `${accent}2e`, color: accent }}>
                <DrawCheck className="h-14 w-14" />
              </span>
              <p className="mt-6 text-balance font-display text-[28px] font-extrabold leading-tight text-ktext">Nice. That&apos;s looking after yourself.</p>
            </div>
          ) : (
            <div className="flex flex-col items-center px-7 pb-7 text-center">
              <span className="flex h-32 w-32 items-center justify-center rounded-full" style={{ background: `${accent}24`, color: accent }}>
                {med.icon ? <StepPic e={med.icon} className="h-[74px] w-[74px] text-[64px]" /> : <Pill className="h-14 w-14" strokeWidth={1.8} />}
              </span>
              <h2 className="mt-5 text-balance font-display text-[32px] font-extrabold leading-tight tracking-tight text-ktext">{med.name}</h2>
              {med.dose && <p className="mt-1.5 text-[19px] font-medium text-kmute">{med.dose}</p>}
              {med.with_food && (
                <p className="mt-3 inline-flex items-center gap-2 rounded-full bg-kraise px-4 py-2 text-[16px] font-bold text-ktext">
                  <Utensils className="h-[18px] w-[18px] text-kmute" /> Take it with food
                </p>
              )}
              {med.helps_note && <p className="mt-4 w-full text-balance rounded-[20px] bg-kraise px-5 py-3.5 text-[17px] leading-snug text-ktext">{med.helps_note}</p>}
              <div className="mt-7 w-full">
                {med.parent_administered ? (
                  <>
                    <p className="mb-2.5 text-[16px] text-kmute">A grown-up helps with this one.</p>
                    <Pressable haptics onClick={() => setGate(true)} className={big} style={{ background: accent, color: onColor(accent) }}>
                      <ShieldCheck className="h-6 w-6" /> Grown-up: I gave it
                    </Pressable>
                  </>
                ) : (
                  <Pressable haptics onClick={() => confirm("child")} className={big} style={{ background: accent, color: onColor(accent) }}>
                    I took it
                  </Pressable>
                )}
                <button type="button" onClick={onClose} className="kiosk-tap mt-2 min-h-[52px] w-full rounded-[20px] text-[17px] font-semibold text-kmute">
                  Not yet
                </button>
              </div>
              <p className="mt-3 text-[14px] leading-relaxed text-kmute">A gentle reminder, not medical advice. A grown-up is in charge of medicine.</p>
            </div>
          )}
        </KSheet>
      </div>

      {gate && (
        <ParentGate
          verify={verifyPin}
          ask={{
            lead: "For a grown-up",
            what: med.name,
            pic: med.icon,
            icon: "medicine",
            facts: [med.dose, `Due at ${formatClock(doseTime)}`].filter((f): f is string => !!f),
            does: "Enter your PIN once it's been given.",
          }}
          onSuccess={() => {
            setGate(false);
            confirm("parent");
          }}
          onCancel={() => setGate(false)}
        />
      )}
    </>
  );
}
