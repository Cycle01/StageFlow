import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { currentMockLive, mockMode, bundledPack } from '../services/api';
import { festivalOffset } from '../services/clock';
import type { LiveState } from '../types/api';

const initial = mockMode('liveState') ? currentMockLive() : bundledPack.live;
export const useLive = create<{
  data: LiveState; savedAt: string | null; clockOffset: number; refreshing: boolean;
}>(() => ({
  data: initial,
  savedAt: null,
  clockOffset: festivalOffset(initial.clock),
  refreshing: false,
}));

export function useClock() {
  const offset = useLive((state) => state.clockOffset);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(interval);
  }, []);
  return { festivalNow: Math.max(now, Date.now()) + offset, realNow: Math.max(now, Date.now()) };
}

/** Festival time right now, outside React (same clock as useClock). */
export const festivalClockNow = () => Date.now() + useLive.getState().clockOffset;
