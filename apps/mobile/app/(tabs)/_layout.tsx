import { Tabs, Redirect } from 'expo-router';
import { Text } from 'react-native';
import { useAuth } from '@/features/auth/AuthContext';
import { COLORS } from '@/constants/theme';

export default function TabsLayout() {
  const { user, isLoading } = useAuth();

  if (!isLoading && !user) {
    return <Redirect href="/" />;
  }

  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: COLORS.forest },
        headerTintColor: COLORS.ivory,
        headerTitleStyle: { fontWeight: '800' },
        tabBarStyle: {
          backgroundColor: COLORS.ivory,
          borderTopColor: COLORS.border,
          height: 62,
          paddingBottom: 8,
        },
        tabBarActiveTintColor: COLORS.forest,
        tabBarInactiveTintColor: COLORS.forestMuted,
        tabBarLabelStyle: { fontWeight: '700', fontSize: 12 },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Dashboard',
          tabBarIcon: ({ color }) => <Text style={{ color, fontWeight: '800' }}>●</Text>,
        }}
      />
      <Tabs.Screen
        name="create"
        options={{
          title: 'New Pact',
          tabBarIcon: ({ color }) => <Text style={{ color, fontWeight: '800' }}>+</Text>,
        }}
      />
      <Tabs.Screen
        name="wallet"
        options={{
          title: 'Wallet',
          tabBarIcon: ({ color }) => <Text style={{ color, fontWeight: '800' }}>₹</Text>,
        }}
      />
    </Tabs>
  );
}
