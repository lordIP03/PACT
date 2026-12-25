import { createThemedStyles } from '@/constants/ui';
import { useCallback, useState } from 'react';
import { ActivityIndicator, AppState, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Redirect, Stack, useFocusEffect } from 'expo-router';
import { useAuth } from '@/features/auth/AuthContext';
import { getStreak, streakMessage } from '@/features/dashboard/streak';
import { useRuns } from '@/features/dashboard/useRuns';
import { RunCalendar } from '@/components/RunCalendar';

export default function StreakScreen() {
  const { styles: s, colors, ui } = useStyles();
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
  const { current, best } = streak;
  return (
    <ScrollView style={s.page} contentContainerStyle={s.content}
      refreshControl={<RefreshControl tintColor={colors.accent} colors={[colors.accent]} progressBackgroundColor={colors.surface} refreshing={refreshing} onRefresh={async () => {
        setRefreshing(true);
        try { await refetch(); } finally { setNow(Date.now()); setRefreshing(false); }
      }} />}>
      <Stack.Screen options={{ title: 'Run streak' }} />
      {isError && <TouchableOpacity accessibilityRole="button" onPress={() => void refetch()}>
        <Text style={s.error}>Couldn’t refresh your runs. Tap to retry.</Text>
      </TouchableOpacity>}
      {!data && !isError && <ActivityIndicator color={colors.text} />}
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
          <RunCalendar streak={streak} />
        </View>
        <Text style={s.body}>Tap any date to see your streak and run details. Successful and approved runs count once per day in your phone’s local time. Miss a full day and your current streak resets. Your personal best stays.</Text>
      </>}
    </ScrollView>
  );
}

const useStyles = createThemedStyles(({ colors, ui }) => StyleSheet.create({
  page: ui.page,
  content: ui.content,
  hero: ui.hero,
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  stat: { flexBasis: 100, flexGrow: 1, alignItems: 'center' },
  number: { ...ui.value, color: colors.onHero, fontSize: 54 },
  unit: { color: colors.heroMuted, fontSize: 15 },
  best: { ...ui.eyebrow, color: colors.peach },
  message: { ...ui.body, marginTop: 10, textAlign: 'center', color: colors.onHero },
  card: { ...ui.card, gap: 9, padding: 14 },
  body: ui.body,
  error: { padding: 12, color: colors.danger },
}));
