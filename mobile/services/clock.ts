import type { FestivalClock } from '../types/api';

const localClock = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Bucharest',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

export const localTime = (time: number | string) =>
  localClock.format(typeof time === 'string' ? Date.parse(time) : time);
export const minutesUntil = (time: string, now: number) => Math.ceil((Date.parse(time) - now) / 60_000);
export const festivalOffset = (clock: FestivalClock, now = Date.now()) => Date.parse(clock.festival_now) - now;
