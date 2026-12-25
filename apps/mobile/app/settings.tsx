import { createThemedStyles, useTheme } from '@/constants/ui';
import { Alert, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Redirect, Stack } from 'expo-router';
import { useAuth } from '@/features/auth/AuthContext';
import { preferences } from '@/constants/theme';
import Constants from 'expo-constants';
import * as Updates from 'expo-updates';
import { useState } from 'react';

const labels = { system: 'System default', light: 'Light', dark: 'Dark' };

function AppUpdates() {
  const { ui } = useTheme();
  const { isChecking, isDownloading, isUpdatePending } = Updates.useUpdates();
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  async function check() {
    setBusy(true);
    try {
      const result = await Updates.checkForUpdateAsync();
      if (result.isAvailable) await Updates.fetchUpdateAsync();
      setMessage(result.isAvailable ? '' : 'PACT is up to date.');
    } catch {
      setMessage('Couldn’t check for updates. Try again when you’re online.');
    } finally {
      setBusy(false);
    }
  }
  const pending = busy || isChecking || isDownloading;
  return (
    <View style={ui.card}>
      <View style={ui.row}>
        <Text style={ui.heading}>App updates</Text>
        <Text style={ui.body}>PACT {Constants.nativeAppVersion ?? Constants.expoConfig?.version}</Text>
      </View>
      {!Updates.isEnabled ? (
        <Text style={ui.body}>In-app updates are unavailable in this build.</Text>
      ) : isUpdatePending ? (
        <Text style={ui.body}>Update ready. After your run, close PACT completely and reopen it to apply the update.</Text>
      ) : (
        <>
          {!!message && !pending && <Text accessibilityLiveRegion="polite" style={ui.body}>{message}</Text>}
          <TouchableOpacity accessibilityRole="button" style={ui.button} disabled={pending} onPress={check}>
            <Text style={ui.buttonText}>{isDownloading ? 'Downloading…' : pending ? 'Checking…' : 'Check for updates'}</Text>
          </TouchableOpacity>
        </>
      )}
    </View>
  );
}

export default function SettingsScreen() {
  const { styles, ui, colors, preference, setPreference } = useStyles();
  const { user, isLoading, signOut } = useAuth();
  if (isLoading) return null;
  if (!user) return <Redirect href="/" />;

  function confirmSignOut() {
    Alert.alert('Sign out of PACT?', 'You’ll need to sign in again on this device.', [
      { text: 'Stay signed in', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: () => {
        void signOut().catch(() => Alert.alert('Could not sign out', 'Please try again.'));
      } },
    ]);
  }

  return (
    <ScrollView style={ui.page} contentContainerStyle={ui.content}>
      <Stack.Screen options={{ title: 'Settings' }} />
      <View style={ui.card}>
        <Text accessibilityRole="header" style={ui.heading}>Appearance</Text>
        <View accessibilityRole="radiogroup" accessibilityLabel="Appearance">
          {preferences.map(value => {
            const selected = preference === value;
            return (
              <TouchableOpacity key={value} accessibilityRole="radio" accessibilityState={{ checked: selected }}
                style={[styles.option, selected && styles.selected]} onPress={() => setPreference(value)}>
                <View style={styles.description}>
                  <Text style={styles.optionLabel}>{labels[value]}</Text>
                  {value === 'system' && <Text style={ui.body}>Follow your device’s appearance</Text>}
                </View>
                <View style={[styles.radio, selected && { borderColor: colors.accent }]}>
                  {selected && <View style={styles.dot} />}
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
      <AppUpdates />
      <TouchableOpacity accessibilityRole="button" style={styles.signOut} onPress={confirmSignOut}>
        <Text style={styles.label}>Sign out</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const useStyles = createThemedStyles(({ colors, ui }) => StyleSheet.create({
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, minHeight: 52, borderRadius: 16 },
  selected: { backgroundColor: colors.tint },
  description: { flex: 1, gap: 3 },
  optionLabel: { fontSize: 16, fontWeight: '600', color: colors.text },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: colors.muted,
    alignItems: 'center', justifyContent: 'center' },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.accent },
  signOut: { ...ui.button, backgroundColor: colors.surface },
  label: { ...ui.buttonText, color: colors.danger },
}));
