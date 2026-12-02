import { createContext, useContext } from 'react';

export const palette = {
  primary: '#7C3AED',
  primary2: '#A855F7',
  violet: '#8B5CF6',
  green: '#22C55E',
  red: '#EF4444',
  orange: '#F97316',
  yellow: '#F59E0B',
  blue: '#3B82F6',
  cyan: '#06B6D4',
  pink: '#EC4899',
  indigo: '#6366F1',
  teal: '#14B8A6',
};

export const darkTheme = {
  dark: true,
  bg: '#08081D',
  card: '#121236',
  card2: '#1A1A47',
  border: '#28275F',
  text: '#F5F3FF',
  sub: '#A3A3C9',
  muted: '#6E6E99',
  input: '#161640',
  sidebar: '#0B0B25',
  sidebarText: '#D4D4F0',
  overlay: 'rgba(4,4,18,0.72)',
  ...palette,
};

export type Theme = typeof darkTheme;

export const lightTheme: Theme = {
  dark: false,
  bg: '#F4F2FC',
  card: '#FFFFFF',
  card2: '#F6F4FF',
  border: '#E8E4F6',
  text: '#1E1B4B',
  sub: '#68688A',
  muted: '#9A98B5',
  input: '#FFFFFF',
  sidebar: '#1C1846',
  sidebarText: '#E0DEF7',
  overlay: 'rgba(20,16,50,0.45)',
  ...palette,
};

export const ThemeCtx = createContext<Theme>(darkTheme);
export const useTheme = () => useContext(ThemeCtx);

/** Hex rangga shaffoflik qo'shish: alpha 0..1 */
export function alpha(hex: string, a: number) {
  const h = hex.replace('#', '');
  const v = Math.round(Math.max(0, Math.min(1, a)) * 255)
    .toString(16)
    .padStart(2, '0');
  return `#${h.slice(0, 6)}${v}`;
}
