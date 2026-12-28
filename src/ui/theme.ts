import { StyleSheet, useColorScheme, useWindowDimensions, type TextStyle, type ViewStyle } from 'react-native';

import type { ActionKind } from '@/core/schemas';

/**
 * Chart paper, blue-black ink and specimen-tube cap colours.
 * - Pencil (dashed outline): proposed by the AI. Ink (solid): recorded by the physician.
 * - Each action has one cap colour, used only for that action.
 */
const light = {
  paper: '#F4F3EE',
  sheet: '#FCFBF8',
  well: '#ECEAE3',
  ink: '#17242B',
  inkSoft: '#43525A',
  inkFaint: '#5D6A72',
  pencil: '#8C979D',
  rule: 'rgba(23,36,43,0.13)',
  ruleStrong: 'rgba(23,36,43,0.30)',
  onCap: '#FFFFFF',
  scrub: '#0E665E',
  scrubTint: '#E0EDE9',
  lavender: '#64489A',
  lavenderTint: '#ECE7F4',
  amber: '#8A5608',
  amberTint: '#F6EBD6',
  alarm: '#AD2318',
  alarmTint: '#F9E3DF',
};
export type Palette = typeof light;

const dark: Palette = {
  paper: '#10171A',
  sheet: '#172024',
  well: '#0B1113',
  ink: '#E6EAE7',
  inkSoft: '#B4BEC0',
  inkFaint: '#94A1A5',
  pencil: '#6C7A80',
  rule: 'rgba(230,234,231,0.13)',
  ruleStrong: 'rgba(230,234,231,0.30)',
  onCap: '#0D1416',
  scrub: '#6CC2B5',
  scrubTint: '#17322F',
  lavender: '#B7A0E2',
  lavenderTint: '#2A2438',
  amber: '#E0AD5C',
  amberTint: '#33291A',
  alarm: '#F0897D',
  alarmTint: '#3B1F1C',
};

export const usePalette = (): Palette => (useColorScheme() === 'dark' ? dark : light);

/** Builds a stylesheet once per palette and returns the one for the current colour scheme. */
export function themed<T extends Record<string, ViewStyle | TextStyle>>(build: (p: Palette) => T): () => T {
  const sheets = new Map<Palette, T>();
  return () => {
    const palette = usePalette();
    const cached = sheets.get(palette);
    if (cached) return cached;
    const sheet = StyleSheet.create(build(palette)) as T;
    sheets.set(palette, sheet);
    return sheet;
  };
}

export const capOf = (p: Palette, action: ActionKind) =>
  ({
    check: { cap: p.scrub, tint: p.scrubTint },
    test: { cap: p.lavender, tint: p.lavenderTint },
    medicine: { cap: p.amber, tint: p.amberTint },
  })[action];

export const ACTION_NAME: Record<ActionKind, string> = {
  check: 'Check patient',
  test: 'Tests & procedures',
  medicine: 'Medicines',
};

/** 4-point grid. */
export const space = { xs: 4, s: 8, m: 12, l: 16, xl: 24, xxl: 36 };
export const radius = { control: 6, sheet: 10 };

/** Atkinson Hyperlegible keeps 1/l/I and 0/O apart, which matters for names and doses. */
export const font = {
  regular: 'AtkinsonHyperlegibleNext_400Regular',
  medium: 'AtkinsonHyperlegibleNext_500Medium',
  bold: 'AtkinsonHyperlegibleNext_700Bold',
};

export const WIDE = 1000;
export const useWide = () => useWindowDimensions().width >= WIDE;
