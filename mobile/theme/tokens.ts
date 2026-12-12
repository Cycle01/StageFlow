import type { TextStyle } from 'react-native';
import type { QueueLevel } from '../types/api';

// Layout: "Night Poster" (Dec 2026): flat ink cards, sharp corners, condensed uppercase headings (Anton).
// Colours: unchanged "Neon Glass" palette, blush pink on a warm near-black.
// Queue colours stay distinct in lightness as well as hue, and every queue level also shows its minutes as text.
export const color = {
  canvas: '#100810', surface: '#1E0E1B', surfaceRaised: '#2A1526', hairline: '#FFC4E12E',
  text: '#FFF4FA', textMuted: '#D3B3C7', accent: '#FF9ACB', onAccent: '#2A0A1F',
  accent2: '#FFC4E1', plum: '#B4669F', sea: '#1E3A48',
  mint: '#7FE6D4', amber: '#FFC266', crimson: '#FF7A72', cyan: '#8EDBF5',
  glass: '#FFEAF50D',
  // Hero and highlight panels: a plum glass gradient with a blush glow in the corner.
  panelTop: '#351A30', panelBottom: '#180B15',
};
export const space = { xs: 4, sm: 8, md: 14, lg: 20, xl: 24, '2xl': 28, '3xl': 36, '4xl': 44 };
// Sharp, poster-like corners. "pill" is kept as a name for chips and buttons but is no longer round.
export const radius = { sm: 3, md: 6, lg: 8, pill: 4, round: 999 };
export const font = { display: 'Anton_400' };
export const type = {
  displayXl: { fontFamily: 'Anton_400', fontSize: 44, lineHeight: 50, letterSpacing: 0.2, textTransform: 'uppercase' },
  displayLg: { fontFamily: 'Anton_400', fontSize: 24, lineHeight: 30, letterSpacing: 0.3, textTransform: 'uppercase' },
  displayMd: { fontFamily: 'Inter_600', fontSize: 18, lineHeight: 24, letterSpacing: -0.3 },
  bodyLg: { fontFamily: 'Inter_500', fontSize: 18, lineHeight: 27 },
  body: { fontFamily: 'Inter_400', fontSize: 16, lineHeight: 24 },
  caption: { fontFamily: 'Inter_500', fontSize: 14, lineHeight: 20, fontVariant: ['tabular-nums'] },
  micro: { fontFamily: 'Inter_600', fontSize: 12, lineHeight: 16, letterSpacing: 1.4, textTransform: 'uppercase', fontVariant: ['tabular-nums'] },
  numberHero: { fontFamily: 'Anton_400', fontSize: 64, lineHeight: 70, letterSpacing: 0, fontVariant: ['tabular-nums'] },
  numberMd: { fontFamily: 'Inter_700', fontSize: 18, lineHeight: 24, fontVariant: ['tabular-nums'] },
} satisfies Record<string, TextStyle>;
export const queueColor: Record<QueueLevel, string> = {
  short: color.mint, moderate: color.amber, surge: color.crimson, unknown: color.textMuted,
};

export const aurora = [color.accent, color.accent2, color.plum] as const;
