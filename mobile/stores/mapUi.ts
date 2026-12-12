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
  /** Red crowd-heat layer on the 2D map (services/crowdModel.ts). */
  showHeat: boolean;
  /** Preview the heat at this local hour tonight instead of now (null = now). */
  heatHour: number | null;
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
  showHeat: false,
  heatHour: null,
  reportId: null,
  crowdId: null,
  set: (patch) => set(patch),
}));
