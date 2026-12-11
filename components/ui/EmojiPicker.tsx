"use client";

import { useState } from "react";
import { ImagePlus, Search } from "lucide-react";
import { Sheet } from "./Sheet";
import { Pic, usePictures } from "./Pic";
import { cn } from "@/lib/cn";

// Pick a picture by tapping — Harbor's own drawings, never an emoji keyboard. The choice is
// stored as the key the drawing is filed under (see components/ui/Pic.tsx), so every picture a
// family can choose here is one Harbor can draw on every screen.

type Group = { label: string; keys: string[] };

const GROUPS: Group[] = [
  { label: "Routine", keys: ["🪥", "🛁", "🚿", "🧼", "🚽", "👕", "👚", "👖", "🧦", "👟", "🎒", "🛏️", "🪮", "🍳", "🥣", "🥛", "💧", "💊", "📚", "✏️", "🧸", "😴", "🌙", "☀️", "⏰", "🧴"] },
  { label: "Chores", keys: ["🧹", "🧺", "🍽️", "🗑️", "🐶", "🐱", "🐟", "🪴", "🧽", "🛒", "📦", "🧻", "♻️", "🌿", "🧤", "🚗"] },
  { label: "Food", keys: ["🍎", "🍌", "🍇", "🍓", "🥕", "🥦", "🍕", "🍝", "🌮", "🍔", "🌭", "🥪", "🥗", "🍲", "🍜", "🍗", "🍣", "🥡", "🥞", "🍪", "🧁", "🍦", "🍿"] },
  { label: "Fun and rewards", keys: ["🎮", "📺", "🎨", "⚽", "🏀", "🚲", "🛹", "🎁", "🎉", "⭐", "🏆", "🎟️", "🍬", "🧩", "🎵", "🏊", "🛝", "🎬", "📱", "🪁"] },
  { label: "Places and events", keys: ["🎂", "🏫", "🏥", "🦷", "🩺", "🚌", "✈️", "🏟️", "🎭", "🎤", "📅", "🛍️", "⛪", "🏕️", "🏖️", "🎈"] },
  { label: "Feelings", keys: ["😀", "😊", "🥰", "😴", "😢", "😡", "😰", "🤗", "👍", "👏", "💪", "❤️", "🙌", "👋", "🤝", "💬"] },
  { label: "Animals and nature", keys: ["🦊", "🐬", "🦁", "🐼", "🐸", "🦄", "🐢", "🐝", "🦋", "🐙", "🐧", "🐻", "🐰", "🦖", "🌈", "🌸", "🌊", "🌻", "🌙"] },
];

/** Characters for a kid's face (their wall avatar when there's no photo). */
const FACES: Group[] = [
  { label: "Animals", keys: ["🦊", "🐻", "🐼", "🐨", "🐯", "🦁", "🐶", "🐱", "🐰", "🐸", "🐵", "🐧", "🦉", "🐢", "🐬", "🐳", "🦈", "🐙", "🦄", "🦖", "🦕", "🐝", "🦋", "🐞", "🦒", "🐘"] },
  { label: "Things they love", keys: ["⭐", "🚀", "⚽", "🏀", "🎨", "🎸", "🎮", "📚", "🌈", "🌻", "🌙", "⚓", "⛵", "🚲", "🏆", "🧩"] },
  { label: "Faces", keys: ["😀", "😊", "😎", "🥳", "🤠", "🤖"] },
];

export function PicturePicker({
  name,
  defaultValue = "⭐",
  onChange,
  label = "Picture",
  kind = "any",
  optional = false,
  size = "md",
  className,
}: {
  name?: string;
  defaultValue?: string | null;
  onChange?: (key: string) => void;
  /** What's being chosen, for screen readers and the sheet's title ("Picture", "Face"). */
  label?: string;
  /** "face" leads with characters for a kid's avatar. */
  kind?: "any" | "face";
  /** A picture isn't required: it starts empty ("add a picture") and can be taken off again. */
  optional?: boolean;
  /** "sm" sits beside a text field (44px). */
  size?: "md" | "sm";
  className?: string;
}) {
  const [value, setValue] = useState(optional ? (defaultValue ?? "") : defaultValue || "⭐");
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const pics = usePictures();

  const choose = (key: string) => {
    setValue(key);
    onChange?.(key);
    setOpen(false);
    setQ("");
  };

  // Only pictures Harbor has drawn are offered (once the drawings have arrived, the rest drop out).
  const drawn = (keys: string[]) => (pics ? keys.filter(pics.has) : keys);
  const groups = (kind === "face" ? [...FACES, ...GROUPS.slice(-1)] : GROUPS).map((g) => ({ ...g, keys: drawn(g.keys) })).filter((g) => g.keys.length > 0);
  const words = q.trim().toLowerCase();
  const found =
    words.length >= 2 && pics
      ? pics
          .all()
          .flatMap((c) => c.pictures)
          .filter(([, n]) => n.toLowerCase().includes(words))
          .slice(0, 60)
      : null;

  const tile = (key: string, where: string) => (
    <button
      key={where + key}
      type="button"
      onClick={() => choose(key)}
      aria-label={pics?.name(key) || "Picture"}
      aria-pressed={value === key}
      className={cn("grid aspect-square place-items-center rounded-xl transition hover:bg-surface-2 active:scale-90", value === key && "bg-accent/15 ring-2 ring-accent")}
    >
      <Pic e={key} className="h-9 w-9" />
    </button>
  );

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={value ? `${label}: ${pics?.name(value) || "chosen"}. Change` : `Add a ${label.toLowerCase()}`}
        aria-haspopup="dialog"
        className={cn(
          "grid shrink-0 place-items-center border border-line-strong bg-surface-2 transition hover:border-accent/50 active:scale-95",
          size === "sm" ? "h-11 w-11 rounded-xl" : "h-14 w-14 rounded-2xl",
          className,
        )}
      >
        {value ? <Pic e={value} className={size === "sm" ? "h-7 w-7" : "h-9 w-9"} /> : <ImagePlus className="h-5 w-5 text-fg-subtle" aria-hidden />}
      </button>
      {name && <input type="hidden" name={name} value={value} />}
      <Sheet open={open} onClose={() => setOpen(false)} title={kind === "face" ? "Choose a character" : `Choose ${/^[aeiou]/i.test(label) ? "an" : "a"} ${label.toLowerCase()}`}>
        <div className="space-y-5">
          <label className="relative block">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-fg-subtle" aria-hidden />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              maxLength={24}
              placeholder="Search 800+ pictures: dog, pizza, soccer…"
              aria-label="Search pictures"
              className="min-h-12 w-full rounded-xl border border-line-strong bg-surface pl-10 pr-3.5 text-[15px] text-fg outline-none placeholder:text-fg-subtle focus:border-accent focus:ring-4 focus:ring-accent/20"
            />
          </label>
          {optional && value && (
            <button type="button" onClick={() => choose("")} className="min-h-11 w-full rounded-xl border border-line-strong px-3.5 text-[15px] font-semibold text-fg-muted transition hover:bg-surface-2 hover:text-fg">
              No picture
            </button>
          )}
          {found ? (
            found.length ? (
              <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-8">{found.map(([key]) => tile(key, "find"))}</div>
            ) : (
              <p className="rounded-xl border border-dashed border-line-strong px-3.5 py-4 text-center text-sm text-fg-muted">No picture by that name yet. Try another word.</p>
            )
          ) : (
            groups.map((g) => (
              <section key={g.label}>
                <h3 className="text-eyebrow mb-2 text-fg-muted">{g.label}</h3>
                <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-8">{g.keys.map((key) => tile(key, g.label))}</div>
              </section>
            ))
          )}
        </div>
      </Sheet>
    </>
  );
}

/** The old name, still used across the app's forms. */
export const EmojiPicker = PicturePicker;
