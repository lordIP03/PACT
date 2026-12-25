import { Alert, ScrollView, StyleSheet, Switch, Text, TouchableOpacity, View } from 'react-native';
import { Redirect, Stack } from 'expo-router';
import { useAuth } from '@/features/auth/AuthContext';
import { COLORS } from '@/constants/theme';
import { ui } from '@/constants/ui';
import Constants from 'expo-constants';
import * as Updates from 'expo-updates';
import { useState } from 'react';

function AppUpdates() {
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
      <View style={[ui.card, ui.row]}>
        <View>
          <Text style={ui.heading}>Dark mode</Text>
          <Text style={ui.body}>Coming soon</Text>
        </View>
        <Switch accessibilityLabel="Dark mode, coming soon" disabled value={false} />
      </View>
      <AppUpdates />
      <TouchableOpacity accessibilityRole="button" style={styles.signOut} onPress={confirmSignOut}>
        <Text style={styles.label}>Sign out</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  signOut: { ...ui.button, backgroundColor: COLORS.white },
  label: { ...ui.buttonText, color: COLORS.danger },
});
