import { useColorScheme } from 'react-native';

// Large, readable type and roomy tap targets are the default, not an option.
// The app is used at the bench, often with glasses off and hands busy.

// "Sunlit Cathedral": a bright lavender ground like a white studio wall with sun
// coming through stained glass, deep purple for buttons and links, and a dark
// "lead" line (like the came between glass pieces) around swatches and key buttons.
// Dark mode is the same window at night: deep violet with gold.
const light = {
  background: '#F7F3FB', // sunlit lavender
  surface: '#FFFFFF',
  text: '#241833', // plum ink
  muted: '#6E5F80',
  border: '#E2D6F0',
  accent: '#5B2E91', // deep purple for links, icons and labels
  accentText: '#241833',
  fill: '#5B2E91', // purple buttons and selected chips
  onFill: '#FFFFFF',
  coe90: '#2D7F55', // emerald
  coe96: '#9A5A0E', // amber
  danger: '#B0283F', // ruby
  onDanger: '#FFFFFF',
  accentSoft: '#EFE8F7',
  input: '#FFFFFF',
  lead: '#2A1E3A', // the dark line between glass pieces
};

const dark: typeof light = {
  background: '#170A2B', // the window at night
  surface: '#23123D',
  text: '#F3ECFB',
  muted: '#CBB8E8',
  border: '#3A2460',
  accent: '#E9C46A', // gold
  accentText: '#170A2B',
  fill: '#E9C46A',
  onFill: '#170A2B',
  coe90: '#86D9AC',
  coe96: '#F2A877',
  danger: '#FF9AA9',
  onDanger: '#170A2B',
  accentSoft: '#2B1650',
  input: '#1C0D33',
  lead: '#0B0614',
};

/** Jewel tones from the window, for decoration only (never text). */
export const jewels = ['#8F6BE0', '#F0C55C', '#5D8BE8', '#E06A9E', '#2A9D8F'] as const;

/** The serif used for screen titles. Loaded in the root layout. */
export const fonts = { display: 'CormorantGaramond_600SemiBold', displayItalic: 'CormorantGaramond_600SemiBold_Italic' } as const;

export type Colors = typeof light;

export const type = {
  title: 30,
  heading: 22,
  body: 19,
  label: 16,
  small: 14,
} as const;

/** Screen titles: the Cormorant serif runs small, so it gets a larger size than type.title. */
export const displayTitle = { fontFamily: fonts.display, fontSize: 36, lineHeight: 42 } as const;

export const space = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
} as const;

/** Minimum height for anything tappable. Apple's guideline is 44pt; we go larger. */
export const tapTarget = 52;

export function useColors(): Colors {
  return useColorScheme() === 'dark' ? dark : light;
}
