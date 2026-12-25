import { Tabs, Redirect } from 'expo-router';
import { Image, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@/features/auth/AuthContext';
import { COLORS } from '@/constants/theme';

function icon(source: number) {
  return function TabIcon({ color, focused }: { color: string; focused: boolean }) {
    return (
      <View style={{ paddingHorizontal: 13, paddingVertical: 4, borderRadius: 16,
        backgroundColor: focused ? COLORS.lime : 'transparent' }}>
        <Image source={source} style={{ width: 22, height: 22, tintColor: color }} />
      </View>
    );
  };
}

export default function TabsLayout() {
  const { user, isLoading } = useAuth();
  const { bottom } = useSafeAreaInsets();
  if (!isLoading && !user) return <Redirect href="/" />;

  return (
    <Tabs screenOptions={{
      headerStyle: { backgroundColor: COLORS.ivory },
      headerShadowVisible: false,
      headerTitleAlign: 'left',
      headerTintColor: COLORS.forest,
      headerTitleStyle: { fontWeight: '800', fontSize: 28, letterSpacing: -0.8 },
      tabBarStyle: {
        backgroundColor: COLORS.white, borderTopColor: COLORS.border,
        height: 72 + bottom, paddingTop: 5, paddingBottom: 8 + bottom,
      },
      tabBarActiveTintColor: COLORS.forest,
      tabBarInactiveTintColor: COLORS.forestMuted,
      tabBarLabelStyle: { fontWeight: '700', fontSize: 12 },
    }}>
      <Tabs.Screen name="index" options={{
        title: 'Home', headerShown: false, tabBarIcon: icon(require('../../assets/home.png')),
      }} />
      <Tabs.Screen name="create" options={{
        title: 'New Pact', tabBarIcon: icon(require('../../assets/create.png')),
      }} />
      <Tabs.Screen name="weather" options={{
        title: 'Weather',
        tabBarIcon: ({ color, focused }) => (
          <View style={{ paddingHorizontal: 13, borderRadius: 16, backgroundColor: focused ? COLORS.lime : 'transparent' }}>
            <Text style={{ color, fontSize: 24, lineHeight: 30 }}>☀︎</Text>
          </View>
        ),
      }} />
      <Tabs.Screen name="wallet" options={{
        title: 'Wallet', tabBarIcon: icon(require('../../assets/wallet.png')),
      }} />
      <Tabs.Screen name="profile" options={{
        title: 'Profile', tabBarIcon: icon(require('../../assets/profile.png')),
      }} />
    </Tabs>
  );
}
