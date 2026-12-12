import type { LoadLevel, QueueLevel } from "./types";

export const queueTint: Record<QueueLevel, string> = {
  short: "tint-mint",
  moderate: "tint-amber",
  surge: "tint-crimson",
  unknown: "tint-muted",
};

export const loadColor: Record<LoadLevel, string> = {
  low: "var(--sf-mint)",
  moderate: "var(--sf-amber)",
  high: "var(--sf-crimson)",
};

/** Festival local time (Europe/Bucharest); conversion happens only in UI (MAP.md conventions). */
export function festivalTime(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Bucharest",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(new Date(iso));
}

export function clockTime(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Bucharest", hour: "2-digit", minute: "2-digit" }).format(
    new Date(iso),
  );
}

export function minutesLeft(iso: string, nowMs: number): number {
  return Math.max(0, Math.ceil((new Date(iso).getTime() - nowMs) / 60000));
}

export function prettyVendorId(id: string): string {
  return id.replace(/_/g, " ");
}
