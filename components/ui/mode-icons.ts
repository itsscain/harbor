import { Apple, BellRing, BookOpen, Gift, HandHelping, House, MessageCircle, MonitorOff, Moon, Sprout, Trees, Tv, VolumeX, type LucideIcon } from "lucide-react";
import type { HouseMode } from "@/lib/command";

// The line icons for Harbor's own switches and asks. (lib/command.ts stays free of React, so the
// icons live here; the picture keys it carries are for the kid-facing drawings on the wall.)

/** Each house mode's icon: the phone's chips, the wall's rail badge, a kid's pill. */
export const HOUSE_MODE_ICON: Record<HouseMode, LucideIcon> = { normal: House, homework: BookOpen, quiet: VolumeX, bedtime: Moon, screen_free: MonitorOff };

/** What a kid asked a grown-up for, as an icon in the grown-up's app. */
export const REQUEST_ICON: Record<string, LucideIcon> = { screen_time: Tv, reward: Gift, snack: Apple, outside: Trees, help: HandHelping, other: MessageCircle, grounded_done: Sprout, focus_stuck: BellRing };
export const requestIcon = (kind: string): LucideIcon => REQUEST_ICON[kind] ?? MessageCircle;
