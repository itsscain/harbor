// Harbor 3 — one family, one list of members. Kids (children) and grown-ups/older
// siblings (people) become the same colour-coded profile so every surface — the wall's
// top-bar filter, Today, the calendar, chores — treats the whole family alike. Kids earn
// stars; grown-ups never do. Pure: shared by the wall (client) and the parent app.

import type { KioskChild, KioskPerson } from "@/lib/kiosk/types";
import { childColor } from "@/lib/kiosk/colors";

export type MemberKind = "child" | "person";

export type Member = {
  id: string;
  kind: MemberKind;
  name: string;
  /** Emoji avatar (fallback when there's no photo). */
  avatar: string | null;
  photoUrl: string | null;
  /** Resolved display color — stored, else a stable palette pick from the id. */
  color: string;
  /** 'child' for kids; 'parent' | 'caregiver' | 'sibling' for people. */
  role: string;
  earnsPoints: boolean;
  sortOrder: number;
};

type ChildLike = Pick<KioskChild, "id" | "name" | "avatar" | "photo_url" | "color" | "sort_order">;
type PersonLike = Pick<KioskPerson, "id" | "name" | "avatar" | "photo_url" | "color" | "role" | "sort_order">;

export function childToMember(c: ChildLike): Member {
  return {
    id: c.id,
    kind: "child",
    name: c.name,
    avatar: c.avatar,
    photoUrl: c.photo_url ?? null,
    color: childColor(c),
    role: "child",
    earnsPoints: true,
    sortOrder: c.sort_order ?? 0,
  };
}

export function personToMember(p: PersonLike): Member {
  return {
    id: p.id,
    kind: "person",
    name: p.name,
    avatar: p.avatar,
    photoUrl: p.photo_url ?? null,
    color: childColor(p),
    role: p.role || "parent",
    earnsPoints: false,
    sortOrder: p.sort_order ?? 0,
  };
}

/** Grown-ups first (like a family photo), then kids — each group in its saved order. */
export function toMembers(src: { children: ChildLike[]; people?: PersonLike[] | null }): Member[] {
  const people = [...(src.people ?? [])].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)).map(personToMember);
  const kids = [...src.children].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)).map(childToMember);
  return [...people, ...kids];
}

export function memberMap(members: Member[]): Map<string, Member> {
  return new Map(members.map((m) => [m.id, m]));
}

/** Members for a list of ids (unknown ids dropped, order kept). */
export function resolveMembers(ids: (string | null | undefined)[] | null | undefined, byId: Map<string, Member>): Member[] {
  const out: Member[] = [];
  for (const id of ids ?? []) {
    const m = id ? byId.get(id) : undefined;
    if (m && !out.includes(m)) out.push(m);
  }
  return out;
}

/** "Ana" → "A", "Mary Jo" → "MJ" — the monogram when there's no photo or emoji. */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
  return (parts[0].charAt(0) + parts[1].charAt(0)).toUpperCase();
}

export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? name;
}

/* ── Who an event is for ─────────────────────────────────────────────────────
   An event belongs to its assignees (kids and/or grown-ups, 0084); a row written before
   assignees existed belongs to its child, or to the members its free-text labels name ("Dad",
   "Mom & Cade"); otherwise to everyone. */

type EventLike = {
  child_id?: string | null;
  assignee_ids?: string[] | null;
  person_label?: string | null;
  responsible_label?: string | null;
};

/** Does a family-level label ("Dad", "Mom & Cade") name this member? */
function labelNames(label: string | null | undefined, m: Member): boolean {
  if (!label) return false;
  const want = firstName(m.name).toLowerCase();
  if (want.length < 2) return false;
  return label
    .toLowerCase()
    .split(/[^a-z0-9']+/i)
    .some((w) => w === want);
}

/** The people an event is for: its child, else members its labels name. Empty = everyone. */
export function eventMembers(e: EventLike, members: Member[], byId: Map<string, Member>): Member[] {
  if (e.assignee_ids?.length) {
    const who = resolveMembers(e.assignee_ids, byId);
    if (who.length) return who;
  }
  if (e.child_id) {
    const m = byId.get(e.child_id);
    return m ? [m] : [];
  }
  return members.filter((m) => labelNames(e.person_label, m) || labelNames(e.responsible_label, m));
}

/** Whether an event belongs in a member-filtered view (family-wide events always do). */
export function eventInvolves(_e: EventLike, who: Member[], memberId: string): boolean {
  return who.length === 0 || who.some((m) => m.id === memberId);
}
