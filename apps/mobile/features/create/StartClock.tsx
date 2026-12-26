import { memo, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View, type GestureResponderEvent } from 'react-native';
import { createThemedStyles } from '@/constants/ui';
import { dialValue, pad, shiftDay, type ClockChoice, type ClockPart } from './pact';

const dateLabel = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });
const ticks = Array.from({ length: 60 }, (_, index) => index);
const hours = ticks.slice(0, 12);

function point(radius: number, fraction: number) {
  const angle = fraction * 2 * Math.PI;
  return { x: radius * Math.sin(angle), y: -radius * Math.cos(angle) };
}

const TickMarks = memo(function TickMarks({ size }: { size: number }) {
  const { styles: s } = useStyles();
  return <>{ticks.map(i => {
    const major = i % 5 === 0;
    const height = major ? 8 : 4;
    const { x, y } = point(size / 2 - 9 - height / 2, i / 60);
    return <View key={i} style={[s.tick, {
      left: size / 2 + x - 1, top: size / 2 + y - height / 2, height,
      opacity: major ? 0.7 : 0.3, transform: [{ rotate: `${i * 6}deg` }],
    }]} />;
  })}</>;
});

type Props = {
  clock: ClockChoice;
  start: Date;
  today: Date;
  part: ClockPart;
  onPart: (part: ClockPart) => void;
  onChange: (value: ClockChoice) => void;
};

export function StartClock({ clock, start, today, part, onPart, onChange }: Props) {
  const { styles: s } = useStyles();
  const [size, setSize] = useState(196);
  const isHour = part === 'hour';
  const isPM = clock.hour >= 12;
  const hour = clock.hour % 12;
  const value = isHour ? hour : clock.minute;
  const divisions = isHour ? 12 : 60;
  const center = size / 2;
  const markRadius = size < 234 ? 17 : 20;
  const radius = center - markRadius - 18;
  const selectedLabel = isHour || value % 5 === 0;
  const handLength = selectedLabel ? radius : radius - 23;
  const tip = point(handLength, value / divisions);
  const day = start.toDateString();
  const isToday = day === today.toDateString();
  const isTomorrow = day === shiftDay(today, 1).toDateString();
  const dayPrefix = isToday ? 'Today' : isTomorrow ? 'Tomorrow' : start.toLocaleDateString(undefined, { weekday: 'short' });

  function select(n: number) {
    onChange(isHour ? { ...clock, hour: n + (isPM ? 12 : 0) } : { ...clock, minute: n });
  }

  function pick(event: GestureResponderEvent, released = false) {
    const x = event.nativeEvent.locationX - center;
    const y = event.nativeEvent.locationY - center;
    if (Math.hypot(x, y) < center * 0.23) return;
    const next = dialValue(part, x, y);
    if (value !== next) select(next);
    if (released && isHour) onPart('minute');
  }

  function digit(field: ClockPart, number: number) {
    const active = part === field;
    return (
      <TouchableOpacity accessibilityRole="button" accessibilityState={{ selected: active }}
        accessibilityLabel={`Edit ${field}, ${number}`} onPress={() => onPart(field)}
        style={[s.digit, active && s.activeDigit]}>
        <Text maxFontSizeMultiplier={1.1} style={[s.digitText, active && s.activeText]}>{pad(number)}</Text>
      </TouchableOpacity>
    );
  }

  function dateButton(direction: number, disabled: boolean) {
    return (
      <TouchableOpacity accessibilityRole="button" disabled={disabled} accessibilityState={{ disabled }}
        accessibilityLabel={direction < 0 ? 'Previous day' : 'Next day'}
        style={[s.dateButton, disabled && s.disabled]}
        onPress={() => onChange({ ...clock, day: shiftDay(start, direction) })}>
        <Text style={s.chevron}>{direction < 0 ? '‹' : '›'}</Text>
      </TouchableOpacity>
    );
  }

  return (
    <>
      <View style={s.display}>
        {digit('hour', hour || 12)}
        <Text style={s.separator} maxFontSizeMultiplier={1}>:</Text>
        {digit('minute', clock.minute)}
        <View style={s.periods}>
          {['AM', 'PM'].map((name, index) => {
            const selected = isPM === Boolean(index);
            return (
              <TouchableOpacity key={name} accessibilityRole="radio" accessibilityState={{ checked: selected }}
                onPress={() => onChange({ ...clock, hour: hour + 12 * index })}
                style={[s.period, selected && s.selectedPeriod]}>
                <Text maxFontSizeMultiplier={1.2} style={[s.periodText, selected && s.selectedPeriodText]}>{name}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
      {/* Reserve the date and time controls first, then fit the dial in the remaining space. */}
      <View style={s.dialSpace} onLayout={({ nativeEvent: { layout } }) => {
        setSize(Math.floor(Math.min(layout.width, layout.height)));
      }}>
        <View style={[s.face, { width: size, height: size, borderRadius: center }]}
          accessible accessibilityRole="adjustable" accessibilityLabel={isHour ? 'Start hour' : 'Start minute'}
          accessibilityValue={{ text: String(isHour ? hour || 12 : clock.minute) }}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={({ nativeEvent }) => {
            select((value + divisions + (nativeEvent.actionName === 'increment' ? 1 : -1)) % divisions);
          }}
          onStartShouldSetResponder={() => true}
          onResponderTerminationRequest={() => false}
          onResponderGrant={event => pick(event)}
          onResponderMove={event => pick(event)}
          onResponderRelease={event => pick(event, true)}>
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <TickMarks size={size} />
            <View style={[s.hand, {
              height: handLength, left: center + tip.x / 2 - 1.5, top: center + tip.y / 2 - handLength / 2,
              transform: [{ rotate: `${value * 360 / divisions}deg` }],
            }]} />
            <View style={[s.pin, { left: center - 6, top: center - 6 }]} />
            {!selectedLabel && <View style={[s.pin, { left: center + tip.x - 6, top: center + tip.y - 6 }]} />}
            {hours.map(i => {
              const { x, y } = point(radius, i / 12);
              const selected = value === (isHour ? i : i * 5);
              return (
                <View key={i} collapsable={false} style={[s.mark, {
                  left: center + x - markRadius, top: center + y - markRadius,
                  width: markRadius * 2, height: markRadius * 2, borderRadius: markRadius,
                }, selected && s.selectedMark]}>
                  <Text style={[s.number, selected && s.selectedNumber]} maxFontSizeMultiplier={1.15}>
                    {isHour ? i || 12 : pad(i * 5)}
                  </Text>
                </View>
              );
            })}
          </View>
        </View>
      </View>
      <View style={s.date}>
        {dateButton(-1, start <= today || isToday)}
        <Text style={s.day} accessibilityLiveRegion="polite">{dayPrefix} · {dateLabel.format(start)}</Text>
        {dateButton(1, day === shiftDay(today, 14).toDateString())}
      </View>
    </>
  );
}

const useStyles = createThemedStyles(({ colors, ui }) => StyleSheet.create({
  display: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
  digit: { width: 84, height: 82, alignItems: 'center', justifyContent: 'center', borderRadius: 20 },
  activeDigit: { backgroundColor: colors.tint },
  digitText: { ...ui.value, fontSize: 55, letterSpacing: -2, fontWeight: '700' },
  activeText: { color: colors.accent },
  separator: { fontWeight: '700', fontSize: 42, color: colors.muted, marginBottom: 8 },
  periods: { marginLeft: 8, borderRadius: 16, backgroundColor: colors.surface, padding: 3 },
  period: { width: 50, height: 39, alignItems: 'center', justifyContent: 'center', borderRadius: 13 },
  periodText: { color: colors.muted, fontWeight: '700', fontSize: 14 },
  selectedPeriod: { backgroundColor: colors.hero },
  selectedPeriodText: { color: colors.lime },
  dialSpace: { flexGrow: 1, minHeight: 196, maxHeight: 326, alignItems: 'center', justifyContent: 'center' },
  face: { position: 'absolute', backgroundColor: colors.hero },
  tick: { position: 'absolute', width: 2, backgroundColor: colors.heroMuted, borderRadius: 1 },
  hand: { position: 'absolute', width: 3, backgroundColor: colors.lime },
  pin: { position: 'absolute', width: 12, height: 12, borderRadius: 6, backgroundColor: colors.lime },
  mark: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  selectedMark: { backgroundColor: colors.lime },
  number: { fontSize: 18, color: colors.onHero, fontWeight: '600', fontVariant: ['tabular-nums'] },
  selectedNumber: { color: colors.onLime, fontWeight: '800' },
  date: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  day: { color: colors.text, textAlign: 'center', fontSize: 16, fontWeight: '700', minWidth: 156, flexShrink: 1 },
  dateButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  chevron: { fontSize: 30, lineHeight: 34, color: colors.text },
  disabled: { opacity: 0.25 },
}));
