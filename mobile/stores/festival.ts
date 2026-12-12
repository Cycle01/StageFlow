import { create } from 'zustand';
import type { Bootstrap } from '../types/api';
import { bundledPack } from '../services/api';
import { withArtistProfiles } from '../data/artistProfiles';

export const useFestival = create<{ pack: Bootstrap }>(() => ({ pack: withArtistProfiles(bundledPack) }));
/** Every pack goes through here, so real artist names and photos apply to bundled, cached and server packs. */
export const setPack = (pack: Bootstrap) => useFestival.setState({ pack: withArtistProfiles(pack) });
