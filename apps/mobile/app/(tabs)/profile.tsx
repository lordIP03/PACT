import { createThemedStyles } from '@/constants/ui';
import { RunWeek } from '@/components/RunWeek';
import { useRuns } from '@/features/dashboard/useRuns';
import { getStreak } from '@/features/dashboard/streak';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useAuth } from '@/features/auth/AuthContext';
import { router } from 'expo-router';

export default function ProfileScreen() {
  const { styles, ui } = useStyles();
  const { user } = useAuth();
  const { data } = useRuns();
  const streak = data && getStreak(data, Date.now());
  const name = user?.name?.trim();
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
      <TouchableOpacity accessibilityRole="button" style={[ui.card, ui.row]}
        onPress={() => router.push('/settings' as never)}>
        <Text style={ui.heading}>Settings</Text>
        <Text style={styles.arrow}>›</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const useStyles = createThemedStyles(({ colors, ui }) => StyleSheet.create({
  identity: { ...ui.hero, alignItems: 'center', paddingVertical: 30, gap: 6 },
  avatar: {
    width: 80, height: 80, borderRadius: 40, backgroundColor: colors.lime,
    alignItems: 'center', justifyContent: 'center', marginBottom: 8,
  },
  initial: { color: colors.onLime, fontSize: 32, fontWeight: '800' },
  name: { ...ui.title, color: colors.onHero, textAlign: 'center' },
  email: { color: colors.heroMuted, textAlign: 'center' },
  best: { marginTop: 14, color: colors.lime, fontWeight: '700' },
  arrow: { fontSize: 24, fontWeight: '700', color: colors.accent },
}));
