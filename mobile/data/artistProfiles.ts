// Line-up artists: real NIBIRU 2026 (and one Beach, Please! 2026) artists, with the official press photos from
// Media_Nibiru_si_BP where we use them. The pack keeps its stable ids (performances, favourites and the AI use them); this file
// gives each id its real name, genre and photo, and is applied to every pack the app loads (bundled, cached or
// from the server), so the line-up is right even before the server database is re-seeded.
// An id with no photo here keeps the "upcoming artist" placeholder.
import type { ImageSourcePropType } from 'react-native';
import type { Bootstrap } from '../types/api';

export const ARTIST_PROFILES: Record<string, { name: string; genre: string; photo?: ImageSourcePropType }> = {
  tomis_wave: { name: 'Theo Rose', genre: 'pop', photo: require('../assets/artists/tomis_wave.webp') },
  ruxi_b: { name: 'Irina Rimes', genre: 'pop', photo: require('../assets/artists/ruxi_b.webp') },
  vlad_ardeal: { name: 'Smiley', genre: 'pop', photo: require('../assets/artists/vlad_ardeal.webp') },
  kronos_808: { name: 'Alex Velea', genre: 'pop', photo: require('../assets/artists/kronos_808.webp') },
  nord2sud: { name: 'Babasha', genre: 'manele', photo: require('../assets/artists/nord2sud.webp') },
  farul_nou: { name: 'Tzanca Uraganu', genre: 'manele' },
  mara_lux: { name: 'Don Toliver', genre: 'r&b' },
  sapte_valuri: { name: 'Bogdan de la Ploiești', genre: 'manele', photo: require('../assets/artists/sapte_valuri.webp') },
  briza_soundsystem: { name: 'Costel Biju', genre: 'manele', photo: require('../assets/artists/briza_soundsystem.webp') },
  dj_sirena: { name: 'Alex Botea', genre: 'pop', photo: require('../assets/artists/dj_sirena.webp') },
  ecou_modular: { name: 'Iuly Neamțu', genre: 'stand-up comedy', photo: require('../assets/artists/ecou_modular.webp') },
};

export const artistPhoto = (id: string) => ARTIST_PROFILES[id]?.photo ?? null;

/** The pack with real artist names and genres (same object back when nothing changes). */
export function withArtistProfiles(pack: Bootstrap): Bootstrap {
  const stale = pack.artists.some((a) => ARTIST_PROFILES[a.id] && (ARTIST_PROFILES[a.id].name !== a.name || ARTIST_PROFILES[a.id].genre !== a.genre));
  if (!stale) return pack;
  return { ...pack, artists: pack.artists.map((a) => ARTIST_PROFILES[a.id] ? { ...a, name: ARTIST_PROFILES[a.id].name, genre: ARTIST_PROFILES[a.id].genre } : a) };
}
