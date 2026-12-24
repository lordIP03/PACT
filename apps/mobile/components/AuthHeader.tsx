import { ui } from '@/constants/ui';
import { Image, StyleSheet, Text, View } from 'react-native';
import { COLORS } from '@/constants/theme';

export function AuthHeader({ title }: { title: string }) {
  return (
    <View style={styles.header}>
      <Image source={require('../assets/trail.png')} style={styles.art} resizeMode="stretch" accessible={false} />
      <Text style={ui.eyebrow}>PACT</Text>
      <Text accessibilityRole="header" style={styles.title}>{title}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { ...ui.hero, minHeight: 156, justifyContent: 'space-between' },
  art: { position: 'absolute', width: '100%', height: '100%', right: 0, top: 0 },
  title: { ...ui.title, color: COLORS.white, width: '65%' },
});

export const authStyles = StyleSheet.create({
  container: ui.page,
  content: { ...ui.content, paddingTop: 50 },
  subtitle: ui.body,
  form: { gap: 18 },
  field: { gap: 8 },
  label: { color: COLORS.forest, fontSize: 14, fontWeight: '700' },
  input: ui.input,
  errorText: ui.error,
  primaryBtn: { ...ui.button, marginTop: 6 },
  primaryBtnText: ui.buttonText,
  linkText: { textAlign: 'center', color: COLORS.green, fontSize: 15, fontWeight: '700', paddingVertical: 12 },
});
