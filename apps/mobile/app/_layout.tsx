import { Stack } from 'expo-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import '@/services/backgroundLocation';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 2, staleTime: 1000 * 30 },
  },
});

export default function RootLayout() {
  return (
    <QueryClientProvider client={queryClient}>
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: '#173F35' },
          headerTintColor: '#F2EBDD',
          headerTitleStyle: { fontWeight: 'bold' },
          contentStyle: { backgroundColor: '#F2EBDD' },
        }}
      />
    </QueryClientProvider>
  );
}
