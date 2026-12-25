import { useEffect, useState } from 'react';
import { Alert, Appearance, useColorScheme } from 'react-native';
import { ThemeProvider } from '@react-navigation/native';
import { Stack } from 'expo-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import '@/services/backgroundLocation';
import { AuthProvider } from '@/features/auth/AuthContext';
import { resolveScheme, type ThemePreference } from '@/constants/theme';
import { ThemeContext, themes } from '@/constants/ui';
import { loadAppearance, saveAppearance } from '@/storage/appearance';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 2, staleTime: 1000 * 30 },
  },
});

export default function RootLayout() {
  const system = useColorScheme();
  const [preference, setMode] = useState<ThemePreference | null>(null);
  useEffect(() => {
    let active = true;
    void loadAppearance().catch(() => 'system' as const).then(value => {
      if (active) setMode(value);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (preference) Appearance.setColorScheme(preference === 'system' ? null : preference);
  }, [preference]);

  if (!preference) return null;
  const scheme = resolveScheme(preference, system);
  const theme = themes[scheme];
  const { colors } = theme;
  const dark = scheme === 'dark';

  function setPreference(value: ThemePreference) {
    setMode(value);
    void saveAppearance(value).catch(() =>
      Alert.alert('Couldn’t save appearance', 'This change may only last until you close PACT.'),
    );
  }

  return (
    <ThemeContext.Provider value={{ ...theme, preference, setPreference }}>
      <ThemeProvider value={{ dark, colors: {
        primary: colors.accent, background: colors.background, card: colors.surface,
        text: colors.text, border: colors.border, notification: colors.danger,
      } }}>
        <QueryClientProvider client={queryClient}>
          <AuthProvider>
            <Stack screenOptions={{
              headerStyle: { backgroundColor: colors.background },
              headerShadowVisible: false,
              statusBarColor: colors.background,
              statusBarStyle: dark ? 'light' : 'dark',
              headerTintColor: colors.text,
              headerTitleStyle: { fontWeight: '700' },
              contentStyle: { backgroundColor: colors.background },
            }}>
              <Stack.Screen name="index" options={{ headerShown: false }} />
              <Stack.Screen name="(auth)" options={{ headerShown: false }} />
              <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            </Stack>
          </AuthProvider>
        </QueryClientProvider>
      </ThemeProvider>
    </ThemeContext.Provider>
  );
}
