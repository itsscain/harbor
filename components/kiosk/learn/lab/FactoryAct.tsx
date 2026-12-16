"use client";

import { useState } from "react";
import { ArrowRight, Check, Play, X } from "lucide-react";
import { cn } from "@/lib/cn";
import type { FactoryRule } from "@/lib/learn/types";
import { condTest, factoryWins, route } from "@/lib/learn/codelab";
import { SAY } from "@/lib/learn/script";
import { say } from "@/lib/learn/audio";
import { sfx } from "@/lib/learn/sfx";
import { Chunk } from "../kit";
import type { ActProps } from "../acts/common";
import { PromptRow, useLater, usePrompt } from "../acts/common";
import { Glyph, GlyphRow, WithGlyphs } from "../art/Glyph";

// Sorting Factory: things roll down a conveyor belt, and YOUR rule decides where each one goes.
// "For each thing: IF it's red → red bin, ELSE → blue bin." Tap the chips to build the rule, run
// the factory, and watch the sensor check every rule, line by line, for every item. Wrong bins get
// a red ✗, so the bug in the rule is easy to see. If/else, else-if and AND — and the hidden loop.

export function FactoryAct({ act, fx, onDone }: ActProps<"factory">) {
  const voiced = fx.voice !== "keys";
  usePrompt(fx, voiced ? [act.prompt, "~", SAY.factoryIntro] : [act.prompt], voiced ? 420 : -1);
  const later = useLater();
  const [rules, setRules] = useState<FactoryRule[]>(() => act.answer.map(() => ({ cond: "", bin: "" })));
  const [elseBin, setElseBin] = useState("");
  const [phase, setPhase] = useState<"edit" | "run" | "oops" | "won">("edit");
  const [cur, setCur] = useState(-1); // item on the sensor
  const [line, setLine] = useState<{ i: number; yes: boolean } | null>(null); // rule being checked (-1 = else)
  const [placed, setPlaced] = useState<{ id: string; bin: string; ok: boolean }[]>([]);
  const [misses, setMisses] = useState(0);
  const editing = phase === "edit" || phase === "oops";
  const ready = rules.every((r) => r.cond && r.bin) && !!elseBin;

  const cycle = <T,>(list: T[], v: T | "", next: (t: T) => void) => {
    const i = list.indexOf(v as T);
    next(list[(i + 1) % list.length]);
  };
  const touch = () => {
    if (phase === "oops") {
      setPhase("edit");
      setPlaced([]);
      setCur(-1);
      setLine(null);
    }
  };
  const setCond = (k: number) => {
    if (!editing) return;
    touch();
    sfx("pick");
    cycle(act.conds.map((c) => c.id), rules[k].cond, (id) => setRules((rs) => rs.map((r, j) => (j === k ? { ...r, cond: id } : r))));
  };
  const setBin = (k: number) => {
    if (!editing) return;
    touch();
    sfx("pick");
    cycle(act.bins.map((b) => b.id), k < 0 ? elseBin : rules[k].bin, (id) => (k < 0 ? setElseBin(id) : setRules((rs) => rs.map((r, j) => (j === k ? { ...r, bin: id } : r)))));
  };

  const run = () => {
    if (!ready) return;
    setPhase("run");
    setPlaced([]);
    sfx("whoosh");
    let t = 400;
    const step = fx.voice === "all" ? 520 : 400;
    act.items.forEach((it, n) => {
      later(() => (setCur(n), setLine(null), sfx("move")), t);
      t += step;
      // The sensor checks each rule in order until one says yes.
      let landed = elseBin;
      for (let i = 0; i < rules.length; i++) {
        const yes = condTest(it, act.conds.find((c) => c.id === rules[i].cond));
        const ii = i;
        later(() => (setLine({ i: ii, yes }), sfx("beep")), t);
        t += step * 0.75;
        if (yes) {
          landed = rules[i].bin;
          break;
        }
        if (i === rules.length - 1) {
          later(() => setLine({ i: -1, yes: true }), t);
          t += step * 0.6;
        }
      }
      const ok = landed === route(it, act.answer, act.elseBin, act.conds);
      later(() => {
        setPlaced((p) => [...p, { id: it.id, bin: landed, ok }]);
        sfx(ok ? "pop" : "soft-fail");
      }, t);
      t += step * 0.6;
    });
    later(() => {
      setCur(-1);
      setLine(null);
      if (factoryWins(act.items, rules, elseBin, act.conds, act.answer, act.elseBin)) {
        setPhase("won");
        fx.right(null, [SAY.factoryWin]);
        later(() => onDone(misses), 2400);
      } else {
        setPhase("oops");
        setMisses((m) => m + 1);
        fx.miss();
        void say(SAY.factoryWrong);
      }
    }, t + 300);
  };

  const binOf = (id: string) => act.bins.find((b) => b.id === id);
  const condOf = (id: string) => act.conds.find((c) => c.id === id);
  const waiting = act.items.filter((it) => !placed.some((p) => p.id === it.id));
  return (
    <div className="flex w-full max-w-[1180px] flex-col gap-4">
      <PromptRow parts={[act.prompt]}>{act.prompt}</PromptRow>
      {/* The factory floor: belt → sensor → bins */}
      <div className="l-panel flex w-full flex-col items-center gap-3 !rounded-[30px] p-4" data-flat>
        <div className="flex w-full items-center gap-3">
          <div className="relative flex min-h-[86px] flex-1 items-center gap-2 overflow-hidden rounded-[20px] bg-[#0b1524] px-3 py-2 shadow-[inset_0_0_0_1px_rgba(214,228,245,0.1)]" style={{ backgroundImage: "repeating-linear-gradient(90deg, rgba(214,228,245,0.06) 0 18px, transparent 18px 36px)" }}>
            {waiting.map((it) => (
              <span key={it.id} className={cn("flex h-16 w-16 shrink-0 items-center justify-center rounded-[18px] bg-white transition-all duration-300", act.items[cur]?.id === it.id && "-translate-y-1 scale-110 ring-[3px] ring-[var(--l-gold)]")} title={it.name}>
                <GlyphRow s={it.emoji} size={50} />
              </span>
            ))}
          </div>
          <span className={cn("flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-[#22304a] shadow-[inset_0_0_0_1px_rgba(214,228,245,0.2)] transition-shadow", line && (line.yes ? "ring-[4px] ring-[var(--l-green)]" : "ring-[4px] ring-[var(--l-coral)]"))}>
            <Glyph e="📡" size={44} />
          </span>
        </div>
        <div className="flex w-full flex-wrap justify-center gap-3">
          {act.bins.map((b) => (
            <div key={b.id} className="flex min-w-[160px] flex-1 flex-col items-center gap-1 rounded-[20px] bg-[rgba(214,228,245,0.06)] p-2.5 shadow-[inset_0_0_0_1.5px_rgba(214,228,245,0.16)]">
              <span className="font-display text-[18px] font-bold text-[var(--l-ink)]">
                <GlyphRow s={b.emoji} size={30} className="mr-1 align-[-0.3em]" />
                {b.label}
              </span>
              <div className="flex min-h-[58px] flex-wrap justify-center gap-1">
                {placed
                  .filter((p) => p.bin === b.id)
                  .map((p) => (
                    <span key={p.id} className="l-pop-in relative">
                      <GlyphRow s={act.items.find((x) => x.id === p.id)?.emoji ?? ""} size={46} />
                      {!p.ok && <Glyph e="❌" size={28} className="absolute -right-2 -top-2" />}
                    </span>
                  ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* The rule */}
      {/* (The rule on the left, Run beside it: the whole factory stays on one screen.) */}
      <div className="l-panel l-console w-full !flex-row flex-wrap items-end !gap-4 !p-4" data-flat>
        <div className="flex min-w-[min(100%,520px)] flex-1 flex-col gap-1.5">
        <span className="flex items-center gap-2 font-display text-[18px] font-bold text-[var(--l-ink-2)]"><Glyph e="🔁" size={24} /> For each thing on the belt</span>
        {rules.map((r, k) => (
          <RuleRow key={k} lead={k === 0 ? "IF" : "ELSE IF"} active={line?.i === k ? line.yes : null}>
            <Pick onClick={() => setCond(k)} disabled={!editing} empty={!r.cond} tone="violet">
              <WithGlyphs text={r.cond ? `${condOf(r.cond)?.icon} ${condOf(r.cond)?.label}` : "Pick a test"} />
            </Pick>
            <ArrowRight className="h-6 w-6 shrink-0 text-[var(--l-ink-2)]" strokeWidth={2.8} aria-label="goes to" />
            <Pick onClick={() => setBin(k)} disabled={!editing} empty={!r.bin} tone="teal">
              <WithGlyphs text={r.bin ? `${binOf(r.bin)?.emoji} ${binOf(r.bin)?.label}` : "Pick a bin"} />
            </Pick>
          </RuleRow>
        ))}
        <RuleRow lead="ELSE" active={line?.i === -1 ? true : null}>
          <Pick onClick={() => setBin(-1)} disabled={!editing} empty={!elseBin} tone="teal">
            <WithGlyphs text={elseBin ? `${binOf(elseBin)?.emoji} ${binOf(elseBin)?.label}` : "Pick a bin"} />
          </Pick>
        </RuleRow>
        </div>
        <Chunk tone="green" disabled={!editing || !ready} onClick={run} className={cn("flex h-16 grow items-center justify-center gap-2.5 rounded-full px-8 font-display text-[21px] font-extrabold sm:grow-0", editing && ready && "l-pulse", !ready && "opacity-60")}>
          <Play className="h-6 w-6 fill-current" strokeWidth={0} /> {phase === "oops" ? "Run it again" : "Run the factory"}
        </Chunk>
      </div>
    </div>
  );
}

function RuleRow({ lead, active, children }: { lead: string; active: boolean | null; children: React.ReactNode }) {
  return (
    <div className={cn("flex flex-wrap items-center gap-3 rounded-2xl px-2 py-1.5 transition-colors", active === true && "bg-[var(--l-green)]/20", active === false && "bg-[var(--l-coral)]/20")}>
      <span className="w-[110px] font-mono text-[20px] font-bold text-[var(--l-violet-ink)]">{lead}</span>
      {children}
      {active !== null && <span className="l-pop-in">{active ? <Check className="h-6 w-6 text-[var(--l-green-ink)]" strokeWidth={3} /> : <X className="h-6 w-6 text-[var(--l-coral-ink)]" strokeWidth={3} />}</span>}
    </div>
  );
}

function Pick({ children, onClick, disabled, empty, tone }: { children: React.ReactNode; onClick: () => void; disabled: boolean; empty: boolean; tone: "violet" | "teal" }) {
  return (
    <Chunk tone={empty ? "glass" : tone} disabled={disabled} onClick={onClick} className={cn("flex h-14 items-center rounded-[16px] px-5 font-display text-[18px] font-bold", empty && "outline-dashed outline-2 -outline-offset-2 outline-[rgba(214,228,245,0.4)]")}>
      {children}
    </Chunk>
  );
}

