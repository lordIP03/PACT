import { createContext, useContext } from 'react';
import { StyleSheet } from 'react-native';
import { palettes, type Palette, type Scheme, type ThemePreference } from './theme';

function buildTheme(scheme: Scheme, colors: Palette) {
  const ui = StyleSheet.create({
    page: { flex: 1, backgroundColor: colors.background },
    content: {
      width: '100%', maxWidth: 560, alignSelf: 'center',
      padding: 16, paddingTop: 8, paddingBottom: 40, gap: 16,
    },
    card: { backgroundColor: colors.surface, borderRadius: 24, padding: 18, gap: 12 },
    hero: { backgroundColor: colors.hero, borderRadius: 26, padding: 20, gap: 10, overflow: 'hidden' },
    row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
    title: { color: colors.text, fontWeight: '800', fontSize: 30, letterSpacing: -0.9 },
    heading: { color: colors.text, fontSize: 19, fontWeight: '700', letterSpacing: -0.4 },
    body: { color: colors.muted, fontSize: 14, lineHeight: 21 },
    eyebrow: { color: colors.lime, fontSize: 12, fontWeight: '800', letterSpacing: 1.2 },
    value: { color: colors.text, fontWeight: '800', fontSize: 24, fontVariant: ['tabular-nums'], letterSpacing: -0.6 },
    button: {
      backgroundColor: colors.primary, borderRadius: 32, minHeight: 54, paddingHorizontal: 18,
      paddingVertical: 14, alignItems: 'center', justifyContent: 'center',
    },
    buttonText: { color: colors.onPrimary, fontSize: 16, fontWeight: '700', textAlign: 'center' },
    input: {
      minHeight: 54, backgroundColor: colors.surface, borderRadius: 16,
      paddingHorizontal: 16, paddingVertical: 12, fontSize: 16, color: colors.text,
    },
    error: { color: colors.danger, fontSize: 14, fontWeight: '600' },
  });
  return { scheme, colors, ui };
}

export const themes = {
  light: buildTheme('light', palettes.light),
  dark: buildTheme('dark', palettes.dark),
};

type Theme = ReturnType<typeof buildTheme>;
type ThemeState = Theme & {
  preference: ThemePreference;
  setPreference: (value: ThemePreference) => void;
};

export const ThemeContext = createContext<ThemeState | null>(null);

export function useTheme() {
  const theme = useContext(ThemeContext);
  if (!theme) throw new Error('Missing app theme provider');
  return theme;
}

// Build each screen's styles once per palette, including screens with live GPS updates.
export function createThemedStyles<T>(build: (theme: Theme) => T) {
  const sheets = { light: build(themes.light), dark: build(themes.dark) };
  return function useStyles() {
    const theme = useTheme();
    return { ...theme, styles: sheets[theme.scheme] };
  };
}
