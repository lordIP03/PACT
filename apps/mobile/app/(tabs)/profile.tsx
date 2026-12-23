import { Alert, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useAuth } from '@/features/auth/AuthContext';
import { COLORS } from '@/constants/theme';

export default function ProfileScreen() {
  const { user, signOut } = useAuth();
  const name = user?.name?.trim();
  function confirmSignOut() {
    Alert.alert('Sign out of PACT?', 'You’ll need to sign in again on this device.', [
      { text: 'Stay signed in', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: () => {
        void signOut().catch(() => Alert.alert('Could not sign out', 'Please try again.'));
      } },
    ]);
  }
  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.content}>
      <View style={styles.avatar}>
        <Text style={styles.initial}>{(name || user?.email)?.[0]?.toUpperCase()}</Text>
      </View>
      <Text style={styles.name}>{name || 'Your account'}</Text>
      <Text style={styles.email}>{user?.email}</Text>
      <TouchableOpacity accessibilityRole="button" style={styles.button} onPress={confirmSignOut}>
        <Text style={styles.label}>Sign out</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { backgroundColor: '#FAF7EF' },
  content: { padding: 24, alignItems: 'center', gap: 8 },
  avatar: { width: 80, height: 80, borderRadius: 40, backgroundColor: COLORS.forest,
    alignItems: 'center', justifyContent: 'center', marginVertical: 12 },
  initial: { color: COLORS.ivory, fontSize: 32, fontWeight: '800' },
  name: { color: COLORS.forest, fontSize: 24, fontWeight: '800', textAlign: 'center' },
  email: { color: COLORS.forestMuted, textAlign: 'center' },
  button: { alignSelf: 'stretch', borderWidth: 1, borderRadius: 16, borderColor: COLORS.border,
    marginTop: 24, padding: 16, backgroundColor: COLORS.white },
  label: { textAlign: 'center', color: COLORS.danger, fontWeight: '700', fontSize: 16 },
});
