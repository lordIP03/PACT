import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import {
  calculateCancellationDeadline, calculateLatestStartAt, COMMITMENT_RULES, formatRunGoal, getRunRequirements,
} from '@pact/shared';
import { formatRupees } from '@/constants/theme';
import { createThemedStyles } from '@/constants/ui';
import type { PactGoal } from '@/services/apiClient';
import { formatTime, goalDetails } from './pact';

const date = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short' });

type Props = {
  compact: boolean;
  start: Date;
  now: Date;
  goal: PactGoal;
  stake: number;
  accepted: boolean;
  disabled: boolean;
  onAccept: () => void;
};

export function goalRule(goal: PactGoal) {
  const { minimumDurationSeconds, minimumDistanceMeters } = getRunRequirements(goalDetails(goal));
  const km = minimumDistanceMeters / 1000;
  if (!minimumDurationSeconds) return `Cover ${km} km at any pace with GPS on.`;
  const minutes = Math.floor(minimumDurationSeconds / 60);
  const seconds = minimumDurationSeconds % 60;
  const time = [minutes && `${minutes} min`, seconds && `${seconds} sec`].filter(Boolean).join(' ');
  return `Run at least ${time} (${COMMITMENT_RULES.MINIMUM_DURATION_PERCENT}%) and ${km} km by GPS.`;
}

export function ReviewPact({ start, now, goal, stake, accepted, disabled, onAccept, compact }: Props) {
  const { styles: s, ui } = useStyles();
  const deadline = calculateCancellationDeadline(start);
  const latest = calculateLatestStartAt(start);
  const showDay = (time: Date) => time.toDateString() === start.toDateString()
    ? formatTime(time) : `${date.format(time)}, ${formatTime(time)}`;
  const rules = [
    `Start ${formatTime(start)} – ${showDay(latest)}.`,
    goalRule(goal),
    deadline > now ? `Cancel before ${showDay(deadline)} for a refund.`
      : 'This pact locks immediately. No cancellations.',
    `Meet your goal to get ${formatRupees(stake)} back. Miss it and your stake goes to simulated charity.`,
  ];

  return <>
    <View style={[ui.hero, compact && s.compactHero]}>
      <Text style={ui.eyebrow}>{date.format(start).toUpperCase()}  ·  {formatTime(start)}</Text>
      <View style={ui.row}>
        <Text style={s.goal}>{formatRunGoal(goalDetails(goal))}</Text>
        <Text style={s.stake}>{formatRupees(stake)} demo stake</Text>
      </View>
    </View>
    <View style={[s.rules, compact && s.compactRules]}>
      {rules.map((rule, index) => (
        <View style={s.line} key={index}>
          <View style={s.dot} />
          <Text style={s.text}>{rule}</Text>
        </View>
      ))}
    </View>
    <TouchableOpacity accessibilityRole="checkbox" disabled={disabled}
      accessibilityLabel="I agree to the pact rules" accessibilityState={{ checked: accepted, disabled }}
      onPress={onAccept} style={s.agree}>
      <View style={[s.box, accepted && s.checked]}>{accepted && <Text style={s.tick}>✓</Text>}</View>
      <Text style={s.label}>I agree to the pact rules</Text>
    </TouchableOpacity>
  </>;
}

const useStyles = createThemedStyles(({ colors, ui }) => StyleSheet.create({
  goal: { ...ui.title, color: colors.onHero },
  compactHero: { padding: 12, gap: 4 },
  compactRules: { gap: 6 },
  stake: { fontWeight: '700', fontSize: 16, color: colors.onHero },
  rules: { gap: 12, paddingHorizontal: 6 },
  line: { flexDirection: 'row', gap: 12 },
  dot: { width: 6, height: 6, borderRadius: 3, marginTop: 8, backgroundColor: colors.accent },
  text: { ...ui.body, flex: 1, fontSize: 15, color: colors.text },
  agree: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 6, minHeight: 48 },
  label: { flex: 1, fontWeight: '700', color: colors.text, fontSize: 16 },
  box: { width: 25, height: 25, borderRadius: 8, borderWidth: 2, borderColor: colors.accent,
    alignItems: 'center', justifyContent: 'center' },
  checked: { backgroundColor: colors.accent },
  tick: { color: colors.onPrimary, fontSize: 16, fontWeight: '800' },
}));
