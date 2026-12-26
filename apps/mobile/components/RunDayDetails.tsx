import { createThemedStyles } from '@/constants/ui';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { formatRunGoal } from '@pact/shared';
import { formatDurationClock, formatRupees } from '@/constants/theme';
import type { CalendarDay, DayActivity } from '@/features/dashboard/streak';

const dateLabel = new Intl.DateTimeFormat(undefined, {
  weekday: 'long', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC',
});
const timeLabel = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
const timePrefixes = { planned: 'Planned', finished: 'Finished', started: 'Started' };

const labels: Record<string, string> = {
  upcoming: 'Scheduled', ready: 'Ready to run', active: 'In progress', settling: 'Awaiting result',
  completed: 'Awaiting result', interrupted: 'Interrupted', under_review: 'Under review',
  cancelled: 'Cancelled',
};

function ActivityRow({ entry, onClose }: { entry: DayActivity; onClose: () => void }) {
  const { styles: s, ui } = useStyles();
  const { run, status, time, outcome } = entry;
  const session = run.activitySession;
  const won = outcome === 'won';
  const lost = outcome === 'forfeited';
  const title = won ? 'Won' : lost ? 'Forfeited' : labels[status] ?? 'Pending';
  const stake = formatRupees(run.stakeAmountPaise);
  const canOpen = session && !['scheduled', 'cancelled', 'in_progress'].includes(session.status);
  const missed = status === 'failed' && entry.timeKind === 'planned';
  const note = missed ? 'Run never started' : status === 'approved' ? 'Approved after review'
    : status === 'rejected' ? 'Review rejected' : null;
  const details = [
    session?.distanceMeters != null && (session.distanceMeters / 1000).toFixed(2) + ' km',
    session?.elapsedDurationSeconds != null && formatDurationClock(session.elapsedDurationSeconds) + ' elapsed',
    formatRunGoal(run) + ' planned',
  ].filter(Boolean);

  return (
    <View style={s.activity}>
      <View style={ui.row}>
        <Text style={[s.outcome, won && s.won, lost && s.lost]}>{title}</Text>
        <Text style={s.amount}>{stake} {won || status === 'cancelled' ? 'returned' : lost ? 'to charity' : 'stake'}</Text>
      </View>
      <Text style={s.time}>{timePrefixes[entry.timeKind]} {timeLabel.format(time)}{note ? '  ·  ' + note : ''}</Text>
      <Text style={ui.body}>{details.join('  ·  ')}</Text>
      {canOpen && <TouchableOpacity accessibilityRole="button" style={s.link}
        onPress={() => {
          onClose();
          router.push(('/activity/result/' + session.id) as never);
        }}>
        <Text style={s.linkText}>View run summary  ›</Text>
      </TouchableOpacity>}
    </View>
  );
}

export function RunDayDetails({ day, onClose }: { day: CalendarDay; onClose: () => void }) {
  const { styles: s, ui } = useStyles();
  const insets = useSafeAreaInsets();
  const entries = [...day.entries].sort((a, b) => a.time - b.time);
  const streakLabel = day.future ? 'Upcoming' : day.streak + '-day streak';
  return (
    <Modal transparent animationType="fade" visible onRequestClose={onClose}>
      <View style={s.overlay}>
        <Pressable style={StyleSheet.absoluteFill} accessible={false} onPress={onClose} />
        <View style={[s.sheet, { paddingBottom: Math.max(16, insets.bottom) }]} accessibilityViewIsModal>
          <View style={s.heading}>
            <Text accessibilityRole="header" style={s.date}>{dateLabel.format(day.date)}</Text>
            <TouchableOpacity accessibilityRole="button" onPress={onClose} style={s.close}>
              <Text style={s.linkText}>Close</Text>
            </TouchableOpacity>
          </View>
          <ScrollView contentContainerStyle={s.content}>
            <View style={s.banner}>
              <Text style={s.streak}>{streakLabel}</Text>
              {day.endedStreak != null && <Text style={s.hint}>Your {day.endedStreak}-day streak ended here.</Text>}
              {day.today && !day.done && <Text style={s.hint}>
                {day.streak ? 'Win a run today to keep your streak.' : 'Win a run today to start a streak.'}
              </Text>}
            </View>
            {entries.length ? <>
              <View style={ui.row}>
                <Text style={s.count}>{entries.length} {entries.length === 1 ? 'pact' : 'pacts'}</Text>
                <Text style={ui.body}>Simulated stakes</Text>
              </View>
              {entries.map(entry => <ActivityRow key={entry.run.id} entry={entry} onClose={onClose} />)}
            </> : <Text style={ui.body}>
              {day.future ? 'No runs scheduled for this day.' : 'No activity recorded for this day.'}
            </Text>}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const useStyles = createThemedStyles(({ colors, ui }) => StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(9,31,26,0.48)' },
  sheet: { width: '100%', maxWidth: 560, maxHeight: '85%', alignSelf: 'center', backgroundColor: colors.surface,
    borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingTop: 12 },
  heading: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, gap: 12 },
  date: { ...ui.heading, flex: 1 },
  close: { minHeight: 44, justifyContent: 'center' },
  content: { padding: 20, paddingTop: 10, gap: 12 },
  banner: { ...ui.hero, padding: 16, borderRadius: 18, gap: 4 },
  streak: { ...ui.value, color: colors.lime },
  hint: { ...ui.body, color: colors.onHero },
  count: { fontSize: 15, fontWeight: '700', color: colors.text },
  activity: { borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border, paddingTop: 14, gap: 6 },
  outcome: { ...ui.heading, fontSize: 17 },
  won: { color: colors.accent },
  lost: { color: colors.danger },
  amount: { fontSize: 15, fontWeight: '700', color: colors.text },
  time: { ...ui.body, color: colors.text },
  link: { minHeight: 44, justifyContent: 'center' },
  linkText: { fontSize: 15, fontWeight: '700', color: colors.accent },
}));
