import { Star } from "lucide-react";
import { cn } from "@/lib/cn";

/** A score out of three (a Learn level's stars): filled for earned, hollow for the rest. */
export function Stars({ value, of = 3, size = 14, className }: { value: number; of?: number; size?: number; className?: string }) {
  const n = Math.max(0, Math.min(of, Math.round(value)));
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-0.5", className)} role="img" aria-label={`${n} of ${of} stars`}>
      {Array.from({ length: of }, (_, i) => (
        <Star key={i} width={size} height={size} strokeWidth={2} className={i < n ? "fill-beacon text-beacon" : "text-fg-subtle opacity-50"} aria-hidden />
      ))}
    </span>
  );
}
