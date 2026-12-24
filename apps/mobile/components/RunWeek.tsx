import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { COLORS } from '@/constants/theme';
import { ui } from '@/constants/ui';
import type { getStreak } from '@/features/dashboard/streak';

const dayName = new Intl.DateTimeFormat(undefined, { weekday: 'short', timeZone: 'UTC' });
const dayDate = new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });

export function RunWeek({ streak }: { streak: ReturnType<typeof getStreak> }) {
  const days = streak.weeks[streak.weeks.length - 1];
  const { runs, meters, seconds } = streak.weeklyTotals;
  const distance = (meters / 1000).toFixed(2);
  const minutes = Math.round(seconds / 60);
  const summary = days.map(day =>
    [dayDate.format(day.date), day.today && 'today', day.done && 'completed'].filter(Boolean).join(', '),
  ).join('. ');
  return (
    <TouchableOpacity style={ui.card} accessibilityRole="button" onPress={() => router.push('/streak')}
      accessibilityLabel={`This week. ${runs} completed runs, ${distance} km, ${minutes} minutes. ${streak.current} day streak. ${summary}`}
      accessibilityHint="Open your run calendar">
      <View style={ui.row}>
        <Text style={ui.heading}>This week</Text>
        <Text style={styles.link}>{streak.current}-day streak  ›</Text>
      </View>
      <View style={styles.days}>
        {days.map(day => (
          <View key={day.date.getTime()} style={styles.day}>
            <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={styles.weekday}>
              {dayName.format(day.date).slice(0, 1)}
            </Text>
            <View style={[styles.ring, day.today && styles.today, day.done && styles.done]}>
              <Text maxFontSizeMultiplier={1.2} style={[styles.number, day.done && styles.tick]}>
                {day.done ? '✓' : day.date.getUTCDate()}
              </Text>
            </View>
            <View style={[styles.dot, day.today && styles.marker]} />
          </View>
        ))}
      </View>
      <View style={styles.summary}>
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
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  summary: { ...ui.row, borderTopColor: COLORS.border, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 12 },
  stat: { gap: 3 },
  value: { ...ui.value, fontSize: 19 },
  caption: { color: COLORS.forestMuted, fontSize: 13 },
  link: { fontSize: 14, fontWeight: '700', color: COLORS.green },
  days: { flexDirection: 'row' },
  day: { flex: 1, gap: 6, alignItems: 'center' },
  weekday: { color: COLORS.forestMuted, fontWeight: '600', fontSize: 12 },
  ring: {
    width: '92%', maxWidth: 40, aspectRatio: 1, borderRadius: 30,
    borderWidth: 2, borderColor: COLORS.ivory, justifyContent: 'center', alignItems: 'center',
  },
  today: { borderColor: COLORS.green, backgroundColor: COLORS.mint },
  done: { backgroundColor: COLORS.forest, borderColor: COLORS.forest },
  number: { fontSize: 13, color: COLORS.forest, fontWeight: '700' },
  tick: { color: COLORS.lime },
  dot: { width: 5, height: 5, borderRadius: 3 },
  marker: { backgroundColor: COLORS.green },
});
