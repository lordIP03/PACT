import { StyleSheet } from 'react-native';
import { COLORS } from './theme';

export const ui = StyleSheet.create({
  page: { flex: 1, backgroundColor: COLORS.ivory },
  content: {
    width: '100%', maxWidth: 560, alignSelf: 'center',
    padding: 16, paddingTop: 8, paddingBottom: 40, gap: 16,
  },
  card: { backgroundColor: COLORS.white, borderRadius: 24, padding: 18, gap: 12 },
  hero: { backgroundColor: COLORS.forest, borderRadius: 26, padding: 20, gap: 10, overflow: 'hidden' },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  title: { color: COLORS.forest, fontWeight: '800', fontSize: 30, letterSpacing: -0.9 },
  heading: { color: COLORS.forest, fontSize: 19, fontWeight: '700', letterSpacing: -0.4 },
  body: { color: COLORS.forestMuted, fontSize: 14, lineHeight: 21 },
  eyebrow: { color: COLORS.lime, fontSize: 12, fontWeight: '800', letterSpacing: 1.2 },
  value: { color: COLORS.forest, fontWeight: '800', fontSize: 24, fontVariant: ['tabular-nums'], letterSpacing: -0.6 },
  button: {
    backgroundColor: COLORS.forest, borderRadius: 32, minHeight: 54, paddingHorizontal: 18,
    paddingVertical: 14, alignItems: 'center', justifyContent: 'center',
  },
  buttonText: { color: COLORS.white, fontSize: 16, fontWeight: '700', textAlign: 'center' },
  input: {
    minHeight: 54, backgroundColor: COLORS.white, borderRadius: 16,
    paddingHorizontal: 16, paddingVertical: 12, fontSize: 16, color: COLORS.forest,
  },
  error: { color: COLORS.danger, fontSize: 14, fontWeight: '600' },
});
