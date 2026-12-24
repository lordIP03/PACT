import { StyleSheet, View } from 'react-native';

type Props = {
  value: number;
  target: number;
  color: string;
  background: string;
};

export function ProgressTrack({ value, target, color, background }: Props) {
  const ratio = target > 0 ? Math.max(0, Math.min(value / target, 1)) : 0;
  return (
    <View style={[styles.track, { backgroundColor: background }]}>
      <View style={[styles.track, { width: `${ratio * 100}%`, backgroundColor: color }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: { borderRadius: 5, height: 9, overflow: 'hidden' },
});
