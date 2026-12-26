import { Keyboard, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { COMMITMENT_RULES } from '@pact/shared';
import { createThemedStyles } from '@/constants/ui';
import { maxKm, maxStake, minKm, minStake, type GoalMode } from './pact';

const choices = {
  minutes: { label: 'Run duration in minutes', unit: 'min', presets: [15, 30, 45, 60], min: 1, step: 5 },
  distance: { label: 'Run distance in kilometres', unit: 'km', presets: [1, 3, 5, 10], min: minKm, step: 0.5 },
  stake: { label: 'Demo stake in rupees', unit: '₹', presets: [10, 50, 100, 250], min: minStake, step: 10 },
};

type Props = {
  compact?: boolean;
  kind: GoalMode | 'stake';
  value: string;
  onChange: (value: string) => void;
};

export function AmountPicker({ kind, value, onChange, compact }: Props) {
  const { styles: s, colors, scheme } = useStyles();
  const { label, unit, presets, min, step } = choices[kind];
  const current = Number(value.replace(',', '.')) || 0;
  const max = kind === 'minutes' ? COMMITMENT_RULES.MAXIMUM_DURATION_MINUTES
    : kind === 'stake' ? maxStake : maxKm;

  function choose(amount: number) {
    Keyboard.dismiss();
    onChange(String(amount));
  }

  function adjust(direction: number) {
    const disabled = direction < 0 ? current <= min : current >= max;
    const next = Math.min(max, Math.max(min, Math.round((current + direction * step) * 1000) / 1000));
    return (
      <TouchableOpacity accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled}
        accessibilityLabel={`${direction < 0 ? 'Decrease' : 'Increase'} ${label.toLowerCase()}`}
        onPress={() => choose(next)} style={[s.adjust, disabled && s.disabled]}>
        <Text style={s.sign}>{direction < 0 ? '−' : '+'}</Text>
      </TouchableOpacity>
    );
  }

  return (
    <View style={compact ? s.compactGroup : s.group}>
      <View style={s.row}>
        {adjust(-1)}
        <View style={s.value}>
          {kind === 'stake' && <Text style={s.currency}>₹</Text>}
          <TextInput
            key={kind} selectTextOnFocus accessibilityLabel={label} value={value}
            onChangeText={onChange} keyboardAppearance={scheme} returnKeyType="done"
            placeholder="0" placeholderTextColor={colors.muted} selectionColor={colors.accent}
            maxFontSizeMultiplier={1.15} keyboardType={kind === 'distance' ? 'decimal-pad' : 'number-pad'}
            style={[s.input, compact && s.compactInput, { fontSize: value.length < 4 ? (compact ? 50 : 62) : value.length < 6 ? 44 : 28 }]}
          />
          {kind !== 'stake' && <Text style={s.unit}>{unit}</Text>}
        </View>
        {adjust(1)}
      </View>
      <View style={s.row}>
        {presets.map(n => {
          const selected = current === n;
          return (
            <TouchableOpacity key={n} accessibilityRole="button" accessibilityState={{ selected }}
              onPress={() => choose(n)} style={[s.preset, selected && s.active]}>
              <Text numberOfLines={1} adjustsFontSizeToFit style={[s.presetText, selected && s.activeText]}>
                {kind === 'stake' ? `₹${n}` : `${n} ${unit}`}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

const useStyles = createThemedStyles(({ colors, ui }) => StyleSheet.create({
  group: { gap: 24 },
  compactGroup: { gap: 10 },
  compactInput: { height: 72 },
  row: { flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'space-between' },
  value: { flex: 1, justifyContent: 'center', alignItems: 'center', flexDirection: 'row', gap: 4 },
  currency: { ...ui.value, fontSize: 32, color: colors.accent },
  unit: { ...ui.heading, fontSize: 22, color: colors.muted, marginTop: 16 },
  input: { ...ui.value, flexShrink: 1, minWidth: 52, padding: 0, height: 90, textAlign: 'center', letterSpacing: -1.5 },
  adjust: { width: 50, height: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  disabled: { opacity: 0.4 },
  sign: { color: colors.text, fontSize: 30, fontWeight: '500' },
  preset: { flex: 1, minHeight: 46, paddingHorizontal: 4, borderRadius: 24, justifyContent: 'center', alignItems: 'center',
    backgroundColor: colors.surface },
  presetText: { fontSize: 15, fontWeight: '700', color: colors.text },
  active: { backgroundColor: colors.hero },
  activeText: { color: colors.lime },
}));
