"use client";

import { useState } from "react";
import { Check, ChevronDown, Plus, X } from "lucide-react";
import { Sheet } from "@/components/ui/Sheet";
import { Button, Input } from "@/components/ui/primitives";
import { ChipGroup } from "@/components/ui/Chips";
import { Stepper } from "@/components/ui/Stepper";
import { useQuickAction } from "@/components/ui/useQuickAction";
import { savePlan } from "@/app/app/(parent)/slips/slip-actions";
import { JOBS_MOST, JOB_STARTERS, PRESETS, RUNGS_MOST, STEP_SHORT, nth, planJson, planLines, presetOf, presetPlan, type Plan, type Step } from "@/lib/discipline";
import { cn } from "@/lib/cn";

const STEP_OPTIONS = (["job", "bin", "ground", "calm"] as Step[]).map((s) => ({ value: s, label: STEP_SHORT[s] }));
const LADDER = [
  { value: "off", label: "Off" },
  { value: "ask", label: "Remind me" },
  { value: "auto", label: "Do it" },
];
const MORNING = ["06:00", "07:00", "08:00", "09:00"].map((v) => ({ value: v, label: `${Number(v.slice(0, 2))}:00 AM` }));

function Row({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 py-3">
      <div className="min-w-0">
        <p className="text-[15px] font-medium leading-snug text-fg">{title}</p>
        {hint && <p className="text-[13px] leading-snug text-fg-muted">{hint}</p>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

/** The family's plan: what a slip brings, the same every time. Three plans to start from, sized
 *  to what a finished step earns in THIS house, and every detail a family can make its own.
 *  Nothing here can be made long: the database ends everything by the next morning. */
export function PlanSheet({ open, onClose, plan, step }: { open: boolean; onClose: () => void; plan: Plan; step: number }) {
  const { run, pending } = useQuickAction();
  const [draft, setDraft] = useState<Plan>(plan);
  const [details, setDetails] = useState(false);
  const [job, setJob] = useState("");
  const which = presetOf(draft, step);
  const set = (patch: Partial<Plan>) => setDraft((d) => ({ ...d, ...patch }));
  const setStars = (patch: Partial<Plan["stars"]>) => setDraft((d) => ({ ...d, stars: { ...d.stars, ...patch } }));
  // Said for a kid old enough for all of it, with something that could go in the bin.
  const lines = planLines(draft, { age: null, hasThings: true, checkAt: 19 * 60 }, "grownup");
  const nextRung = () => Math.min(8, Math.max(2, ...draft.rungs.map((r) => r.at + 1), 3));
  const addJob = () => {
    const title = job.trim().slice(0, 60);
    if (!title || draft.jobs.some((j) => j.title.toLowerCase() === title.toLowerCase()) || draft.jobs.length >= JOBS_MOST) return;
    set({ jobs: [...draft.jobs, { title, icon: null }] });
    setJob("");
  };
  const starters = JOB_STARTERS.filter((s) => !draft.jobs.some((j) => j.title === s.title));

  return (
    <Sheet open={open} onClose={onClose} title="What a slip brings" description="Decide once. Harbor does the same thing every time, whoever logs the slip, and every kid sees the plan on their own screen.">
      <div className="space-y-5">
        <div className="space-y-2.5">
          {PRESETS.map((p) => {
            const on = which === p.key;
            return (
              <button
                key={p.key}
                type="button"
                onClick={() => setDraft(presetPlan(p.key, step, draft))}
                aria-pressed={on}
                className={cn("tap flex w-full items-start gap-3 rounded-2xl border px-3.5 py-3 text-left transition", on ? "border-accent bg-accent/[0.08]" : "border-line bg-surface hover:bg-surface-2/50")}
              >
                <span className={cn("mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full border", on ? "border-accent bg-accent text-accent-fg" : "border-line-strong")}>{on && <Check className="h-4 w-4" strokeWidth={3} aria-hidden />}</span>
                <span className="min-w-0">
                  <span className="block text-[15px] font-semibold text-fg">{p.name}</span>
                  <span className="block text-sm leading-relaxed text-fg-muted">{p.blurb}</span>
                </span>
              </button>
            );
          })}
          {which === "own" && <p className="text-sm font-medium text-fg-muted">Your own plan, as set below.</p>}
        </div>

        {draft.on && (
          <>
            <div className="rounded-2xl border border-line bg-surface-2/40 px-3.5 py-3">
              <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-fg-subtle">What happens</p>
              <ul className="space-y-1.5">
                {lines.map((l) => (
                  <li key={l} className="text-sm leading-relaxed text-fg">
                    {l}
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-[13px] leading-relaxed text-fg-muted">
                A finished step earns about {step} {step === 1 ? "star" : "stars"} in your house, so the costs are sized to that. Nothing is ever taken below zero, from a kid who hasn&apos;t been earning, or past a third of a kid&apos;s usual day.
              </p>
            </div>

            <div>
              <button type="button" onClick={() => setDetails((v) => !v)} aria-expanded={details} className="tap flex min-h-11 w-full items-center justify-between rounded-xl text-left text-[15px] font-semibold text-fg">
                Change the details
                <ChevronDown className={cn("h-4 w-4 text-fg-subtle transition-transform duration-300", details && "rotate-180")} aria-hidden />
              </button>
              {details && (
                <div className="row-settle divide-y divide-line">
                  <Row title="A broken rule costs" hint="Stars, taken at once.">
                    <Stepper label="Stars for a broken rule" value={draft.stars.rule} min={0} max={20} onChange={(n) => setStars({ rule: n })} />
                  </Row>
                  <Row title="A serious slip costs" hint="Hurting, breaking on purpose, not telling the truth.">
                    <Stepper label="Stars for a serious slip" value={draft.stars.serious} min={0} max={50} onChange={(n) => setStars({ serious: n })} />
                  </Row>
                  <Row title="A small one left undone costs" hint="Only if it's still not made right at the evening check.">
                    <Stepper label="Stars for a small slip left undone" value={draft.stars.undone} min={0} max={20} onChange={(n) => setStars({ undone: n })} />
                  </Row>
                  <Row title="The most in one day" hint="0 leaves it to the third-of-a-day limit.">
                    <Stepper label="Most stars in a day" value={draft.cap} min={0} max={100} onChange={(n) => set({ cap: n })} />
                  </Row>
                  <Row title="Half back when made right inside" hint="Minutes. 0 switches it off.">
                    <Stepper label="Minutes to make it right for half back" value={draft.fast} min={0} max={60} step={5} onChange={(n) => set({ fast: n })} />
                  </Row>

                  <div className="py-3">
                    <p className="text-[15px] font-medium text-fg">When slips pile up in one day</p>
                    <p className="mb-2 text-[13px] leading-snug text-fg-muted">One short step at a slip you choose. Remind me: Harbor tells you, and you decide each time.</p>
                    <ChipGroup value={draft.ladder} ariaLabel="The day's steps" options={LADDER} onChange={(v) => set({ ladder: (v[0] as Plan["ladder"]) ?? "off" })} />
                    {draft.ladder !== "off" && (
                      <ul className="mt-3 space-y-3">
                        {draft.rungs.map((r, i) => (
                          <li key={i} className="rounded-xl border border-line px-3 py-2.5">
                            <div className="flex items-center justify-between gap-3">
                              <p className="text-sm font-semibold text-fg">The {nth(r.at)} slip of a day</p>
                              <div className="flex items-center gap-1">
                                <Stepper label="Which slip of the day" value={r.at} min={2} max={8} onChange={(n) => set({ rungs: draft.rungs.map((x, j) => (j === i ? { ...x, at: n } : x)) })} />
                                <button type="button" onClick={() => set({ rungs: draft.rungs.filter((_, j) => j !== i) })} aria-label={`Remove the step at the ${nth(r.at)} slip`} className="tap grid h-11 w-11 place-items-center rounded-xl text-fg-subtle transition hover:bg-surface-2">
                                  <X className="h-4 w-4" aria-hidden />
                                </button>
                              </div>
                            </div>
                            <ChipGroup className="mt-2" value={r.do} ariaLabel={`What the ${nth(r.at)} slip brings`} options={STEP_OPTIONS} onChange={(v) => v[0] && set({ rungs: draft.rungs.map((x, j) => (j === i ? { ...x, do: v[0] as Step } : x)) })} />
                          </li>
                        ))}
                        {draft.rungs.length < RUNGS_MOST && (
                          <li>
                            <Button type="button" variant="secondary" size="sm" onClick={() => set({ rungs: [...draft.rungs, { at: nextRung(), do: "job" }] })}>
                              <Plus className="h-4 w-4 text-accent" aria-hidden /> Add a step
                            </Button>
                          </li>
                        )}
                      </ul>
                    )}
                  </div>

                  <div className="py-3">
                    <p className="text-[15px] font-medium text-fg">A serious slip also brings</p>
                    <p className="mb-2 text-[13px] leading-snug text-fg-muted">At once, whatever the day&apos;s count.</p>
                    <ChipGroup value={draft.serious ?? "none"} ariaLabel="A serious slip's own step" options={[{ value: "none", label: "Nothing" }, ...STEP_OPTIONS]} onChange={(v) => set({ serious: !v[0] || v[0] === "none" ? null : (v[0] as Step) })} />
                  </div>

                  <div className="py-3">
                    <p className="text-[15px] font-medium text-fg">Make-up jobs</p>
                    <p className="mb-2 text-[13px] leading-snug text-fg-muted">Five to twenty minutes, not anyone&apos;s usual chore. Given in turn, one a day, and a grown-up says when it&apos;s done.</p>
                    <ul className="space-y-1.5">
                      {draft.jobs.map((j) => (
                        <li key={j.title} className="flex min-h-11 items-center justify-between gap-2 rounded-xl bg-surface-2/60 pl-3.5 pr-1">
                          <span className="min-w-0 truncate text-sm font-medium text-fg">{j.title}</span>
                          <button type="button" onClick={() => set({ jobs: draft.jobs.filter((x) => x.title !== j.title) })} aria-label={`Remove ${j.title}`} className="tap grid h-11 w-11 shrink-0 place-items-center rounded-xl text-fg-subtle transition hover:bg-surface-2">
                            <X className="h-4 w-4" aria-hidden />
                          </button>
                        </li>
                      ))}
                    </ul>
                    {draft.jobs.length < JOBS_MOST && (
                      <>
                        {starters.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-2">
                            {starters.map((s) => (
                              <button key={s.title} type="button" onClick={() => set({ jobs: [...draft.jobs, s] })} className="tap inline-flex min-h-11 items-center gap-1.5 rounded-full border border-line-strong px-3.5 text-sm font-medium text-fg-muted transition hover:border-accent/50 hover:text-fg">
                                <Plus className="h-3.5 w-3.5" aria-hidden /> {s.title}
                              </button>
                            ))}
                          </div>
                        )}
                        <div className="mt-2 flex gap-2">
                          <Input value={job} onChange={(e) => setJob(e.target.value)} maxLength={60} placeholder="A job of your own" aria-label="A make-up job of your own" />
                          <Button type="button" variant="secondary" onClick={addJob} disabled={job.trim().length < 2}>
                            Add
                          </Button>
                        </div>
                      </>
                    )}
                  </div>

                  <div className="py-3">
                    <p className="text-[15px] font-medium text-fg">It&apos;s all over by</p>
                    <p className="mb-2 text-[13px] leading-snug text-fg-muted">The next morning: a thing comes out of the bin and a grounding ends. Under 8, a thing is back within three hours.</p>
                    <ChipGroup value={draft.until} ariaLabel="When it's over the next morning" options={MORNING} onChange={(v) => v[0] && set({ until: v[0] })} />
                  </div>

                  <Row title="Stars, jobs and grounding from age" hint="Younger kids: making it right, a calm-down, a thing put away for a few hours.">
                    <Stepper label="From age" value={draft.from} min={4} max={12} onChange={(n) => set({ from: n })} />
                  </Row>
                </div>
              )}
            </div>
          </>
        )}

        <p className="text-[13px] leading-relaxed text-fg-subtle">
          What makes a consequence work is that it&apos;s the same every time and comes at once, not that it&apos;s big or long. Bigger and longer are not shown to work better.
        </p>
        <Button type="button" className="w-full" disabled={pending} onClick={() => run(() => savePlan({ plan: planJson(draft) }), { onDone: onClose })}>
          Save the plan
        </Button>
      </div>
    </Sheet>
  );
}
