import { createThemedStyles } from '@/constants/ui';
import { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import type { CalendarDay, RunStreak } from '@/features/dashboard/streak';
import { RunDayDetails } from './RunDayDetails';

const monthLabel = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' });
const dayLabel = new Intl.DateTimeFormat(undefined, { dateStyle: 'full', timeZone: 'UTC' });
const weekdays = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const markers = [
  { key: 'done', label: 'Won', color: 'accent' },
  { key: 'forfeited', label: 'Forfeited', color: 'danger' },
  { key: 'other', label: 'Other activity', color: 'muted' },
] as const;

function DayButton({ day, onSelect }: { day: CalendarDay; onSelect: (day: number) => void }) {
  const { styles: s, colors } = useStyles();
  const outcomes = markers.filter(marker => day[marker.key]);
  const label = [
    dayLabel.format(day.date), day.today && 'Today',
    ...outcomes.map(marker => marker.label),
    !outcomes.length && 'No activity', !day.future && day.streak + '-day streak',
  ].filter(Boolean).join(', ');
  return (
    <TouchableOpacity accessibilityRole="button" accessibilityLabel={label}
      accessibilityHint="View activity for this day" onPress={() => onSelect(day.day)} style={s.cell}>
      <View style={[s.date, day.done && s.won, day.today && s.today]}>
        <Text maxFontSizeMultiplier={1.25} style={[s.number, day.future && s.future]}>{day.date.getUTCDate()}</Text>
      </View>
      <View style={s.dots}>
        {outcomes.map(marker => <View key={marker.key} style={[s.dot, { backgroundColor: colors[marker.color] }]} />)}
      </View>
    </TouchableOpacity>
  );
}

export function RunCalendar({ streak, weekly = false }: { streak: RunStreak; weekly?: boolean }) {
  const { styles: s, colors, ui } = useStyles();
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const month = weekly ? null : streak.getMonth(offset);
  const weeks = month?.weeks ?? [streak.week];
  return (
    <View style={s.calendar}>
      {month && <>
        <View style={ui.row}>
          <Text style={ui.heading}>Activity calendar</Text>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Go to today"
            style={s.todayButton} onPress={() => { setOffset(0); setSelected(streak.today); }}>
            <Text style={s.jump}>Today</Text>
          </TouchableOpacity>
        </View>
        <View style={s.row}>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Previous month"
            style={s.arrow} onPress={() => setOffset(value => value - 1)}>
            <Text style={s.chevron}>‹</Text>
          </TouchableOpacity>
          <Text accessibilityLiveRegion="polite" style={s.month}>{monthLabel.format(month.date)}</Text>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Next month"
            style={s.arrow} onPress={() => setOffset(value => value + 1)}>
            <Text style={s.chevron}>›</Text>
          </TouchableOpacity>
        </View>
      </>}
      <View style={s.row}>
        {weekdays.map((day, index) => <Text key={index} style={s.weekday}>{day}</Text>)}
      </View>
      {weeks.map((week, row) => <View key={row} style={s.row}>
        {week.map((day, column) => day
          ? <DayButton key={day.day} day={day} onSelect={setSelected} />
          : <View key={'blank' + column} style={s.cell} />)}
      </View>)}
      {month && <View style={s.legend}>
        {markers.map(marker => <View key={marker.key} style={s.key}>
          <View style={[s.dot, { backgroundColor: colors[marker.color] }]} />
          <Text style={s.caption}>{marker.label}</Text>
        </View>)}
      </View>}
      {selected !== null && <RunDayDetails day={streak.getDay(selected)} onClose={() => setSelected(null)} />}
    </View>
  );
}

const useStyles = createThemedStyles(({ colors }) => StyleSheet.create({
  calendar: { gap: 5 },
  row: { flexDirection: 'row', alignItems: 'center' },
  todayButton: { minHeight: 44, paddingHorizontal: 6, justifyContent: 'center' },
  jump: { fontSize: 14, color: colors.accent, fontWeight: '700' },
  month: { flex: 1, textAlign: 'center', fontSize: 16, fontWeight: '700', color: colors.text },
  arrow: { height: 44, width: 44, alignItems: 'center', justifyContent: 'center' },
  chevron: { color: colors.text, fontSize: 28 },
  weekday: { flex: 1, textAlign: 'center', color: colors.muted, fontSize: 12, fontWeight: '700' },
  cell: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 44, gap: 3 },
  date: { width: '95%', maxWidth: 34, aspectRatio: 1, borderRadius: 20,
    alignItems: 'center', justifyContent: 'center' },
  won: { backgroundColor: colors.tint },
  today: { borderWidth: 2, borderColor: colors.accent },
  number: { fontSize: 14, fontWeight: '700', color: colors.text, fontVariant: ['tabular-nums'] },
  future: { color: colors.muted, fontWeight: '400' },
  dots: { flexDirection: 'row', gap: 3, height: 6 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, justifyContent: 'center', marginTop: 10 },
  key: { flexDirection: 'row', gap: 5, alignItems: 'center' },
  caption: { color: colors.muted, fontSize: 12 },
}));
