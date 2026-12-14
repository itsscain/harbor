"use client";

import { Star } from "lucide-react";
import { useQuickAction } from "@/components/ui/useQuickAction";
import { useQuickAdd } from "@/components/app/quick/QuickAdd";
import { giveStars } from "@/app/app/(parent)/quick-actions";

const AMOUNTS = [1, 2, 5];

/** Stars in ONE tap: +1, +2 or +5 for this kid, said on their wall, with Undo in the toast.
 *  "More" opens the full sheet (another amount, a reason, taking stars away). */
export function QuickStars({ kidId, kidName, optimistic }: { kidId: string; kidName: string; /** Show the new total at once (runs inside the same transition). */ optimistic?: (n: number) => void }) {
  const quick = useQuickAdd();
  const { run, pending } = useQuickAction();
  const give = (n: number) =>
    run(() => giveStars({ childId: kidId, delta: n, celebrate: true }), {
      optimistic: optimistic ? () => optimistic(n) : undefined,
      undo: () => giveStars({ childId: kidId, delta: -n, reason: "Undo", celebrate: false }),
    });
  return (
    <div className="flex items-center gap-2" role="group" aria-label={`Give ${kidName} stars`}>
      {AMOUNTS.map((n) => (
        <button
          key={n}
          type="button"
          disabled={pending}
          onClick={() => give(n)}
          aria-label={`Give ${kidName} ${n} ${n === 1 ? "star" : "stars"}`}
          className="tap flex min-h-12 flex-1 items-center justify-center gap-1 rounded-xl border border-beacon/45 bg-beacon/10 text-[16px] font-bold tabular-nums text-fg transition hover:bg-beacon/20 active:scale-[0.97] disabled:opacity-60"
        >
          +{n} <Star className="h-4 w-4 fill-current text-beacon" aria-hidden />
        </button>
      ))}
      <button type="button" onClick={() => quick.open("stars", kidId)} aria-label={`More ways to give or take ${kidName}'s stars`} className="tap min-h-12 rounded-xl px-3 text-sm font-semibold text-accent transition hover:bg-surface-2">
        More
      </button>
    </div>
  );
}
