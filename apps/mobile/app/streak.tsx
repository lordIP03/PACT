import { ui } from '@/constants/ui';
import { useCallback, useState } from 'react';
import { ActivityIndicator, AppState, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Redirect, Stack, useFocusEffect } from 'expo-router';
import { COLORS } from '@/constants/theme';
import { useAuth } from '@/features/auth/AuthContext';
import { getStreak, streakMessage } from '@/features/dashboard/streak';
import { useRuns } from '@/features/dashboard/useRuns';

const dayLabel = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' });
const weekdays = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

export default function StreakScreen() {
  const { user, isLoading } = useAuth();
  const { data, refetch, isError } = useRuns();
  const [refreshing, setRefreshing] = useState(false);
  const [now, setNow] = useState(Date.now);
  useFocusEffect(useCallback(() => {
    let timer: ReturnType<typeof setTimeout>;
    function update() {
      clearTimeout(timer);
      const date = new Date();
      setNow(date.getTime());
      const midnight = new Date(date).setHours(24, 0, 0, 0);
      timer = setTimeout(update, midnight - date.getTime());
    }
    update();
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') {
        update();
        void refetch();
      }
    });
    return () => {
      clearTimeout(timer);
      subscription.remove();
    };
  }, [refetch]));

  if (!user && !isLoading) return <Redirect href="/" />;
  const streak = getStreak(data ?? [], now);
  const { current, best, weeks } = streak;
  return (
    <ScrollView style={s.page} contentContainerStyle={s.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => {
        setRefreshing(true);
        try { await refetch(); } finally { setRefreshing(false); }
      }} />}>
      <Stack.Screen options={{ title: 'Run streak' }} />
      {isError && <TouchableOpacity accessibilityRole="button" onPress={() => void refetch()}>
        <Text style={s.error}>Couldn’t refresh your runs. Tap to retry.</Text>
      </TouchableOpacity>}
      {!data && !isError && <ActivityIndicator color={COLORS.forest} />}
      {data && <>
        <View style={s.hero}>
          <View style={s.stats}>
            <View style={s.stat}>
              <Text style={ui.eyebrow}>CURRENT</Text>
              <Text style={s.number} adjustsFontSizeToFit numberOfLines={1}>{current}</Text>
              <Text style={s.unit}>{current === 1 ? 'day' : 'days'}</Text>
            </View>
            <View style={s.stat}>
              <Text style={s.best}>BEST</Text>
              <Text style={s.number} adjustsFontSizeToFit numberOfLines={1}>{best}</Text>
              <Text style={s.unit}>{best === 1 ? 'day' : 'days'}</Text>
            </View>
          </View>
          <Text style={s.message}>{streakMessage(streak)}</Text>
        </View>
        <View style={s.card}>
          <Text style={s.title}>Activity calendar</Text>
          <Text style={s.body}>{dayLabel.format(weeks[0][0].date)} – {dayLabel.format(weeks[4][6].date)}</Text>
          <View style={s.week}>
            {weekdays.map((day, index) => <Text key={index} style={s.weekday}>{day}</Text>)}
          </View>
          {weeks.map(week => <View key={week[0].date.getTime()} style={s.week}>
            {week.map(day => (
              <View key={day.date.getTime()} style={s.cell} accessible
                accessibilityLabel={[dayLabel.format(day.date), day.today && 'Today',
                  day.done ? 'Run completed' : day.future ? 'Upcoming' : 'No qualifying run'].filter(Boolean).join(', ')}>
                <View style={[s.circle, day.done && s.done, day.today && s.today, day.future && s.future]}>
                  <Text maxFontSizeMultiplier={1.25} style={[s.day, day.done && s.white, day.future && s.muted]}>
                    {day.date.getUTCDate()}
                  </Text>
                </View>
              </View>
            ))}
          </View>)}
          <View style={s.legend}>
            <View style={[s.dot, s.done]} /><Text style={s.body}>Run completed</Text>
            <View style={[s.dot, s.today]} /><Text style={s.body}>Today</Text>
          </View>
        </View>
        <Text style={s.body}>Successful and approved runs count once per day in your phone’s local time. Miss a full day and your current streak resets. Your personal best stays.</Text>
      </>}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  page: ui.page,
  content: ui.content,
  hero: ui.hero,
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  stat: { flexBasis: 100, flexGrow: 1, alignItems: 'center' },
  number: { ...ui.value, color: COLORS.white, fontSize: 54 },
  unit: { color: COLORS.ivoryMuted, fontSize: 15 },
  best: { ...ui.eyebrow, color: COLORS.peach },
  message: { ...ui.body, marginTop: 10, textAlign: 'center', color: COLORS.white },
  card: { ...ui.card, gap: 9, padding: 14 },
  title: ui.heading,
  body: ui.body,
  week: { flexDirection: 'row' },
  weekday: { flex: 1, textAlign: 'center', fontSize: 12, fontWeight: '700', color: COLORS.forestMuted, marginTop: 7 },
  cell: { flex: 1, alignItems: 'center' },
  circle: { width: '90%', maxWidth: 38, aspectRatio: 1, borderRadius: 24, backgroundColor: COLORS.ivory,
    justifyContent: 'center', alignItems: 'center' },
  day: { fontSize: 12, color: COLORS.forest, fontWeight: '600' },
  white: { color: COLORS.white },
  done: { backgroundColor: COLORS.green },
  today: { borderWidth: 2, borderColor: '#C26D16' },
  future: { backgroundColor: 'transparent' },
  muted: { color: COLORS.forestMuted },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, alignItems: 'center', justifyContent: 'center', marginTop: 8 },
  dot: { width: 13, height: 13, borderRadius: 7 },
  error: { padding: 12, color: COLORS.danger },
});
