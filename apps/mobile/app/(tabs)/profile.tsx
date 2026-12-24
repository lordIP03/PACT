import { ui } from '@/constants/ui';
import { RunWeek } from '@/components/RunWeek';
import { useRuns } from '@/features/dashboard/useRuns';
import { getStreak } from '@/features/dashboard/streak';
import { Alert, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useAuth } from '@/features/auth/AuthContext';
import { router } from 'expo-router';
import { COLORS } from '@/constants/theme';

export default function ProfileScreen() {
  const { user, signOut } = useAuth();
  const { data } = useRuns();
  const streak = data && getStreak(data, Date.now());
  const name = user?.name?.trim();
  function confirmSignOut() {
    Alert.alert('Sign out of PACT?', 'You’ll need to sign in again on this device.', [
      { text: 'Stay signed in', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: () => {
        void signOut().catch(() => Alert.alert('Could not sign out', 'Please try again.'));
      } },
    ]);
  }
  return (
    <ScrollView style={ui.page} contentContainerStyle={ui.content}>
      <View style={styles.identity}>
        <View style={styles.avatar}>
          <Text style={styles.initial}>{(name || user?.email)?.[0]?.toUpperCase()}</Text>
        </View>
        <Text style={styles.name}>{name || 'Your account'}</Text>
        <Text style={styles.email}>{user?.email}</Text>
        {streak && (
          <Text style={styles.best}>Longest streak  ·  {streak.best} {streak.best === 1 ? 'day' : 'days'}</Text>
        )}
      </View>
      {streak ? <RunWeek streak={streak} /> : (
        <TouchableOpacity accessibilityRole="button" style={ui.card} onPress={() => router.push('/streak')}>
          <Text style={ui.heading}>Run streak  ›</Text>
        </TouchableOpacity>
      )}
      <TouchableOpacity accessibilityRole="button" style={styles.signOut} onPress={confirmSignOut}>
        <Text style={styles.label}>Sign out</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  identity: { ...ui.hero, alignItems: 'center', paddingVertical: 30, gap: 6 },
  avatar: {
    width: 80, height: 80, borderRadius: 40, backgroundColor: COLORS.lime,
    alignItems: 'center', justifyContent: 'center', marginBottom: 8,
  },
  initial: { color: COLORS.forest, fontSize: 32, fontWeight: '800' },
  name: { ...ui.title, color: COLORS.white, textAlign: 'center' },
  email: { color: COLORS.ivoryMuted, textAlign: 'center' },
  best: { marginTop: 14, color: COLORS.lime, fontWeight: '700' },
  signOut: { alignSelf: 'center', padding: 16 },
  label: { color: COLORS.danger, fontWeight: '700', fontSize: 16 },
});
