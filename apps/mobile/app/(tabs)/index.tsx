import { useState } from 'react';
import {
  ActivityIndicator, Alert, Image, RefreshControl, ScrollView, StatusBar,
  StyleSheet, Text, TouchableOpacity, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useIsFocused } from '@react-navigation/native';
import { COMMITMENT_RULES } from '@pact/shared';
import { COLORS, formatDateTime, formatRupees } from '@/constants/theme';
import { canCancel, runState } from '@/features/dashboard/runs';
import { useDashboard } from '@/features/dashboard/useDashboard';
import type { CommitmentItem } from '@/services/apiClient';

const time = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
const date = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
const minStake = COMMITMENT_RULES.MINIMUM_STAKE_PAISE;
const openWallet = () => router.push('/(tabs)/wallet');
const planRun = () => router.push('/(tabs)/create');
const openRun = (id: string) => router.push(('/activity/' + id) as never);

function summary(run: CommitmentItem) {
  return Math.round(run.plannedDurationSeconds / 60) + ' min  ·  ' + formatRupees(run.stakeAmountPaise);
}

function showDetails(run: CommitmentItem, cancel: (id: string) => void) {
  const allowed = canCancel(run, Date.now());
  const details = [
    summary(run) + ' simulated stake',
    'Start ' + formatDateTime(run.scheduledStartAt),
    'Start by ' + formatDateTime(run.latestStartAt),
    allowed ? 'Cancel before ' + formatDateTime(run.cancellationDeadlineAt) : 'Cancellation closed',
  ].join('\n');
  Alert.alert('Run details', details, allowed ? [
    { text: 'Close', style: 'cancel' },
    { text: 'Cancel pact', onPress: () => Alert.alert(
      'Cancel this run?', 'Your simulated stake will return to your available balance.',
      [{ text: 'Keep run', style: 'cancel' },
        { text: 'Cancel pact', style: 'destructive', onPress: () => cancel(run.id) }],
    ) },
  ] : [{ text: 'Close' }]);
}

function statusLabel(state: string) {
  if (state === 'successful' || state === 'approved') return 'Completed';
  if (state === 'ready') return 'Start run';
  if (state === 'settling') return 'Awaiting result';
  return state.charAt(0).toUpperCase() + state.slice(1).replace(/_/g, ' ');
}

export default function DashboardScreen() {
  const { user, now, runs, wallet, refresh, cancel, next, upcoming, history, completed, localId } = useDashboard();
  const focused = useIsFocused();
  const [refreshing, setRefreshing] = useState(false);
  const [limit, setLimit] = useState(5);
  const hour = new Date(now).getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const name = user?.name?.trim().split(/\s+/)[0];
  const state = next && runState(next, now);
  const active = state === 'active';
  const ready = state === 'ready';
  const lowBalance = wallet.data && wallet.data.availableBalancePaise < minStake;
  const loading = !runs.data && runs.isPending;
  const unavailable = !runs.data && runs.isError;

  function openItem(run: CommitmentItem) {
    const current = runState(run, Date.now());
    if (current === 'active' || current === 'ready') openRun(run.id);
    else if (current === 'upcoming') showDetails(run, cancel.mutate);
    else if (current !== 'cancelled' && run.activitySession && run.activitySession.status !== 'scheduled') {
      router.push(('/activity/result/' + run.activitySession.id) as never);
    } else void refresh();
  }

  function row(run: CommitmentItem) {
    const status = runState(run, now);
    const interactive = status !== 'settling' && status !== 'cancelled' && (status === 'upcoming'
      || (run.activitySession && run.activitySession.status !== 'scheduled') || status === 'ready');
    return (
      <TouchableOpacity key={run.id} style={s.row} disabled={!interactive}
        accessibilityRole={interactive ? 'button' : undefined} onPress={() => openItem(run)}>
        <View style={s.flex}>
          <Text style={s.rowTitle}>{summary(run)}</Text>
          <Text style={s.small}>{formatDateTime(run.scheduledStartAt)}</Text>
        </View>
        <Text style={[s.badge, ['failed', 'rejected'].includes(status) && s.failed]}>
          {statusLabel(status)}
        </Text>
      </TouchableOpacity>
    );
  }

  const scheduled = next && new Date(next.scheduledStartAt);
  const deadline = next && new Date(next.latestStartAt);
  const deadlineLabel = deadline && (deadline.toDateString() === scheduled?.toDateString()
    ? time.format(deadline) : date.format(deadline) + ' ' + time.format(deadline));
  const day = scheduled?.toDateString() === new Date(now).toDateString() ? 'Today'
    : scheduled && date.format(scheduled);
  const action = active ? 'Return to run' : ready ? 'Start run' : next ? 'View run details'
    : lowBalance ? 'Add demo funds' : 'Plan a run';

  return (
    <SafeAreaView style={s.page} edges={['top', 'left', 'right']}>
      {focused && <StatusBar barStyle="dark-content" backgroundColor="#FAF7EF" />}
      <ScrollView contentContainerStyle={s.content} refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={async () => {
          setRefreshing(true);
          try { await refresh(); } finally { setRefreshing(false); }
        }} />
      }>
        <View style={s.top}>
          <View style={s.logo}>
            {[10, 15, 20].map(height => <View key={height} style={[s.stripe, { height },
              height === 20 && { backgroundColor: COLORS.amber }]} />)}
            <Text style={s.wordmark}>PACT</Text>
          </View>
          <Text style={s.date}>{date.format(now)}</Text>
        </View>
        <Text accessibilityRole="header" style={s.title} numberOfLines={2}>
          {greeting}{name ? ', ' + name : ''}
        </Text>

        {localId && !active &&
          <TouchableOpacity accessibilityRole="button" style={s.button} onPress={() => openRun(localId)}>
            <Text style={s.buttonText}>Return to GPS tracking</Text>
          </TouchableOpacity>}
        {loading ? <ActivityIndicator style={s.loader} color={COLORS.forest} /> :
          unavailable ? <TouchableOpacity accessibilityRole="button" style={s.panel} onPress={refresh}>
            <Text style={s.rowTitle}>Couldn’t load your runs. Tap to retry.</Text>
          </TouchableOpacity> :
          <View style={s.hero}>
            <Image source={require('../../assets/trail.png')} style={s.art} resizeMode="stretch" />
            <View style={s.heroTop}>
              <Text style={s.eyebrow}>{active ? 'IN PROGRESS' : ready ? 'READY TO RUN' : next ? 'NEXT RUN' : 'NEXT PACT'}</Text>
              <Text style={s.headline} adjustsFontSizeToFit numberOfLines={1}>
                {scheduled ? time.format(scheduled) : 'Plan a run'}
              </Text>
              <Text style={s.meta}>{next ? day : 'No runs scheduled'}</Text>
              {next && <Text style={s.meta}>{summary(next)}</Text>}
            </View>
            <Text style={s.hint}>{next
              ? active ? 'GPS session in progress' : 'Start by ' + deadlineLabel
              : lowBalance ? 'Add ' + formatRupees(minStake) + ' or more to your demo wallet.'
                : 'Choose a time and stake from ' + formatRupees(minStake) + ' in demo funds.'}</Text>
            <TouchableOpacity accessibilityRole="button" style={s.button} disabled={cancel.isPending}
              onPress={next ? () => openItem(next) : lowBalance ? openWallet : planRun}>
              <Text style={s.buttonText}>{cancel.isPending ? 'Cancelling…' : action}</Text>
              <Text style={s.arrow}>→</Text>
            </TouchableOpacity>
          </View>}
        {(wallet.isError || (runs.isError && runs.data)) &&
          <TouchableOpacity accessibilityRole="button" onPress={refresh}>
            <Text style={s.warning}>Some data may be out of date. Tap to retry.</Text>
          </TouchableOpacity>}

        <TouchableOpacity accessibilityRole="button" style={s.panel} onPress={openWallet}>
          <View style={s.top}>
            <Text style={s.rowTitle}>Wallet <Text style={s.small}> · Simulated</Text></Text>
            <Text style={s.arrow}>›</Text>
          </View>
          <View style={s.balances}>
            <View style={s.flex}>
              <Text style={s.small}>Available</Text>
              <Text style={s.amount}>{wallet.data ? formatRupees(wallet.data.availableBalancePaise) : '—'}</Text>
            </View>
            <View style={[s.flex, s.locked]}>
              <Text style={s.small}>Committed</Text>
              <Text style={s.amount}>{wallet.data ? formatRupees(wallet.data.lockedBalancePaise) : '—'}</Text>
            </View>
          </View>
        </TouchableOpacity>

        {upcoming.length > 0 && <View>
          <Text style={s.section}>Upcoming</Text>
          {upcoming.map(row)}
        </View>}
        {runs.data && <View>
          <View style={s.top}>
            <Text style={s.section}>Run history</Text>
            <Text style={s.small}>{completed} completed</Text>
          </View>
          {history.length === 0 && <Text style={s.empty}>Your run results will appear here.</Text>}
          {history.slice(0, limit).map(row)}
          {history.length > limit && <TouchableOpacity accessibilityRole="button" style={s.more}
            onPress={() => setLimit(limit + 10)}><Text style={s.rowTitle}>Show more runs</Text></TouchableOpacity>}
        </View>}
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#FAF7EF' },
  content: { padding: 16, gap: 16, paddingBottom: 32, maxWidth: 560, width: '100%', alignSelf: 'center' },
  flex: { flex: 1 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' },
  logo: { flexDirection: 'row', alignItems: 'center', gap: 3, marginLeft: 3 },
  stripe: { width: 5, borderRadius: 1, transform: [{ skewX: '-18deg' }], backgroundColor: COLORS.forest },
  wordmark: { marginLeft: 5, color: COLORS.forest, fontWeight: '900', fontSize: 19, letterSpacing: 1.4 },
  date: { color: COLORS.forestMuted, fontSize: 13, fontWeight: '600' },
  title: { fontSize: 25, color: COLORS.forest, fontWeight: '800', letterSpacing: -0.7 },
  loader: { minHeight: 200 },
  hero: { backgroundColor: COLORS.forest, borderRadius: 23, padding: 18, overflow: 'hidden' },
  art: { position: 'absolute', top: 0, right: 0, width: '100%', height: undefined, aspectRatio: 360 / 190 },
  heroTop: { width: '64%', minHeight: 113, gap: 3 },
  eyebrow: { color: '#FFC88B', fontSize: 11, fontWeight: '800', letterSpacing: 1.4 },
  headline: { color: '#FFFDF6', fontSize: 32, fontWeight: '800', letterSpacing: -1, marginVertical: 2 },
  meta: { color: '#FFFDF6', fontWeight: '600', fontSize: 14 },
  hint: { color: '#E0EDE5', fontSize: 13, marginTop: 10, marginBottom: 13 },
  button: { backgroundColor: '#FFCB89', borderRadius: 14, paddingHorizontal: 16, paddingVertical: 10,
    minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  buttonText: { color: COLORS.forest, fontSize: 16, fontWeight: '800', flexShrink: 1 },
  arrow: { color: COLORS.forest, fontSize: 21, fontWeight: '700' },
  panel: { borderRadius: 19, backgroundColor: '#FFFEFA', borderWidth: 1, borderColor: '#E7E4DA',
    paddingHorizontal: 16, paddingVertical: 12, gap: 10 },
  balances: { flexDirection: 'row', gap: 8 },
  locked: { borderLeftWidth: 1, borderLeftColor: COLORS.border, paddingLeft: 14 },
  amount: { color: COLORS.forest, fontSize: 21, fontWeight: '800', marginTop: 3 },
  small: { color: COLORS.forestMuted, fontSize: 12, fontWeight: '500' },
  section: { color: COLORS.forest, fontSize: 19, fontWeight: '800' },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 15, gap: 8,
    borderBottomColor: COLORS.border, borderBottomWidth: StyleSheet.hairlineWidth },
  rowTitle: { fontSize: 15, fontWeight: '700', color: COLORS.forest, marginBottom: 3 },
  badge: { fontSize: 12, fontWeight: '700', borderRadius: 12, overflow: 'hidden', maxWidth: '45%',
    backgroundColor: '#E0EBDF', color: COLORS.forest, paddingHorizontal: 10, paddingVertical: 5 },
  failed: { backgroundColor: '#F9E6D6', color: COLORS.danger },
  warning: { color: COLORS.danger, paddingVertical: 8 },
  empty: { color: COLORS.forestMuted, marginTop: 12 },
  more: { alignItems: 'center', padding: 16 },
});
