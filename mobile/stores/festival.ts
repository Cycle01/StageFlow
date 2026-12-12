import { create } from 'zustand';
import type { Bootstrap } from '../types/api';
import { bundledPack } from '../services/api';

export const useFestival = create<{ pack: Bootstrap }>(() => ({ pack: bundledPack }));
