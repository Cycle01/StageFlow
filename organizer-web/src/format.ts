import type { NewsKind, QueueLevel } from "./types";

/** Word shown next to every queue colour, so the level never depends on colour alone. */
export const levelLabel: Record<QueueLevel, string> = {
  short: "Short",
  moderate: "Moderate",
  surge: "Surge",
  unknown: "No data",
};

export const newsKindLabel: Record<NewsKind, string> = {
  announcement: "Announcement",
  schedule_change: "Schedule change",
  flash_offer: "Flash offer",
  safety: "Safety",
};

/** Festival local time (Europe/Bucharest); conversion happens only in UI (MAP.md conventions). */
export function festivalClock(iso: string): { day: string; time: string } {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Bucharest",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(iso));
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "00";
  return { day: get("weekday"), time: `${get("hour")}:${get("minute")}:${get("second")}` };
}

export function clockTime(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Bucharest", hour: "2-digit", minute: "2-digit" }).format(
    new Date(iso),
  );
}

/** Remaining time as mm:ss for the flash-offer countdown. */
export function countdown(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

export function prettyVendorId(id: string): string {
  return id.replace(/_/g, " ");
}
