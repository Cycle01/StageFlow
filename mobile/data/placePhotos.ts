// Photos of NIBIRU places, supplied by the team. Matched by name so both the official map places
// (nibiru_arena, NIBIRU ARENA, …) and the pack's stage zones (main_stage = "Nibiru Arena") find them.
import type { ImageSourcePropType } from 'react-native';

export const PHOTOS = {
  arena: require('../assets/places/nibiru-arena.webp') as ImageSourcePropType,
  centralStage: require('../assets/places/central-stage.webp') as ImageSourcePropType,
  busMusicSpot: require('../assets/places/bus-music-spot.webp') as ImageSourcePropType,
  transport: require('../assets/places/transport.webp') as ImageSourcePropType,
  camping: require('../assets/places/camping.webp') as ImageSourcePropType,
  festivalCityNight: require('../assets/places/festival-city-night.webp') as ImageSourcePropType,
  logo: require('../assets/brand/nibiru-logo.png') as ImageSourcePropType,
};

const BY_NAME: [RegExp, ImageSourcePropType][] = [
  [/arena/i, PHOTOS.arena],
  [/central stage/i, PHOTOS.centralStage],
  [/\bthe bus\b|bus music/i, PHOTOS.busMusicSpot],
  [/bus station|statie autobuz|shuttle/i, PHOTOS.transport],
];

/** The photo for a place or zone name, if we have one. */
export function placePhoto(name?: string | null): ImageSourcePropType | null {
  if (!name) return null;
  return BY_NAME.find(([pattern]) => pattern.test(name))?.[1] ?? null;
}
