import { createThemedStyles } from '@/constants/ui';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import type { RunStreak } from '@/features/dashboard/streak';
import { RunCalendar } from './RunCalendar';

export function RunWeek({ streak }: { streak: RunStreak }) {
  const { styles, ui } = useStyles();
  const { runs, meters, seconds } = streak.weeklyTotals;
  const distance = (meters / 1000).toFixed(2);
  const minutes = Math.round(seconds / 60);
  return (
    <View style={ui.card}>
      <TouchableOpacity style={styles.header} accessibilityRole="button" onPress={() => router.push('/streak')}
        accessibilityHint="Open your run calendar">
        <Text style={ui.heading}>This week</Text>
        <Text style={styles.link}>{streak.current}-day streak  ›</Text>
      </TouchableOpacity>
      <RunCalendar streak={streak} weekly />
      <TouchableOpacity style={styles.summary} accessibilityRole="button" onPress={() => router.push('/streak')}
        accessibilityLabel={`${runs} completed runs, ${distance} km, ${minutes} minutes. Open run calendar`}>
        {[
          ['Runs', runs],
          ['Distance', distance + ' km'],
          ['Time', minutes + ' min'],
        ].map(([label, value]) => (
          <View style={styles.stat} key={label}>
            <Text style={styles.value}>{value}</Text>
            <Text style={styles.caption}>{label}</Text>
          </View>
        ))}
      </TouchableOpacity>
    </View>
  );
}

const useStyles = createThemedStyles(({ colors, ui }) => StyleSheet.create({
  summary: { ...ui.row, borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 12 },
  stat: { gap: 3 },
  value: { ...ui.value, fontSize: 19 },
  caption: { color: colors.muted, fontSize: 13 },
  link: { fontSize: 14, fontWeight: '700', color: colors.accent },
  header: { ...ui.row, minHeight: 44 },
}));
