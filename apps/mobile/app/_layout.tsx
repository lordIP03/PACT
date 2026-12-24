import { Stack } from 'expo-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import '@/services/backgroundLocation';
import { AuthProvider } from '@/features/auth/AuthContext';
import { COLORS } from '@/constants/theme';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 2, staleTime: 1000 * 30 },
  },
});

export default function RootLayout() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: COLORS.ivory },
            headerShadowVisible: false,
            statusBarColor: COLORS.ivory,
            statusBarStyle: 'dark',
            headerTintColor: COLORS.forest,
            headerTitleStyle: { fontWeight: '700' },
            contentStyle: { backgroundColor: COLORS.ivory },
          }}
        >
          <Stack.Screen name="index" options={{ headerShown: false }} />
          <Stack.Screen name="(auth)" options={{ headerShown: false }} />
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        </Stack>
      </AuthProvider>
    </QueryClientProvider>
  );
}
