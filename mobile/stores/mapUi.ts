import { create } from 'zustand';
import type { MapFilter } from '../selectors/map';
import type { MapTarget } from './session';
import type { Point } from '../types/api';

/** Map tab state shared by the Map tab and the full-screen landscape map, so a route survives the switch. */
interface MapUiStore {
  filter: MapFilter;
  pin: MapTarget | null;
  walkingTo: MapTarget | null;
  focus: Point | null;
  viewMode: '2d' | '3d';
  showOfficial: boolean;
  /** Vendor whose Report Queue sheet is open. */
  reportId: string | null;
  /** Real NIBIRU brand whose crowd queue sheet is open. */
  crowdId: string | null;
  set: (patch: Partial<Omit<MapUiStore, 'set'>>) => void;
}

export const useMapUi = create<MapUiStore>((set) => ({
  filter: 'All',
  pin: null,
  walkingTo: null,
  focus: null,
  viewMode: '2d',
  showOfficial: true,
  reportId: null,
  crowdId: null,
  set: (patch) => set(patch),
}));
