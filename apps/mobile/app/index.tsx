import { createThemedStyles } from '@/constants/ui';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Redirect, router } from 'expo-router';
import { useAuth } from '@/features/auth/AuthContext';
import {
  checkTrackingPermissions,
  requestTrackingPermissions,
} from '@/services/backgroundLocation';

export default function OnboardingScreen() {
  const { styles, colors, ui } = useStyles();
  const { user, isLoading } = useAuth();
  const [permText, setPermText] = useState<string | null>(null);

  useEffect(() => {
    void checkTrackingPermissions().then((status) => {
      if (status.foregroundGranted && status.backgroundGranted) {
        setPermText('Location & background GPS ready');
      } else if (status.foregroundGranted) {
        setPermText('Foreground location granted (allow "All the time" for screen-off tracking)');
      }
    });
  }, []);

  if (isLoading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={colors.text} />
      </View>
    );
  }

  if (user) {
    return <Redirect href="/(tabs)" />;
  }

  const handleEnableLocation = async () => {
    const res = await requestTrackingPermissions();
    if (!res.servicesEnabled) {
      setPermText('Device Location Services are turned off. Enable GPS in Settings.');
    } else if (res.backgroundGranted) {
      setPermText('Location & background GPS permissions granted.');
    } else if (res.foregroundGranted) {
      setPermText('Foreground granted. Allow background location for locked-screen runs.');
    } else {
      setPermText('Location permission denied. PACT needs GPS to verify runs.');
    }
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
    >
      <View style={styles.hero}>
        <Image source={require('../assets/trail.png')} resizeMode="stretch" style={styles.trail} accessible={false} />
        <Text style={styles.logo}>PACT</Text>
        <Text style={styles.tagline}>Make time{'\n'}for your run.</Text>
      </View>

      <View style={styles.actions}>
        <TouchableOpacity
          style={styles.primaryBtn}
          onPress={() => router.push('/(auth)/register')}
        >
          <Text style={styles.primaryBtnText}>Create account</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.outlineBtn}
          onPress={() => router.push('/(auth)/login')}
        >
          <Text style={styles.outlineBtnText}>Sign in</Text>
        </TouchableOpacity>
      </View>

      <View style={ui.card}>
        <Text style={ui.heading}>How a pact works</Text>
        <Text style={ui.body}>
          Choose a start time and a goal in minutes or kilometres. Stake at least ₹10 in demo funds.
          Cancel at least 2 hours before the start to release your stake.
        </Text>
        <View style={styles.targets}>
          {[
            ['20 min', 'Start window'],
            ['75%', 'Run time'],
            ['1 km', 'GPS distance'],
          ].map(([value, label]) => (
            <View key={label} style={styles.target}>
              <Text style={styles.value}>{value}</Text>
              <Text style={styles.caption}>{label}</Text>
            </View>
          ))}
        </View>
        <Text style={ui.body}>
          Start within 20 minutes. For timed runs, complete at least 75% of your time and
          cover 1 km. For distance runs, cover your full goal at any pace.
          Succeed to get your stake back. Miss a locked run and your
          stake goes to simulated charity. We review device crashes manually.
        </Text>
      </View>

      <View style={styles.permissionBox}>
        <Text style={styles.permissionTitle}>Track your route</Text>
        <Text style={styles.permissionBody}>
          PACT records GPS only while an activity session is active so your
          distance and duration can be verified, even if you lock your screen.
        </Text>
        {permText ? <Text style={styles.permissionStatus}>{permText}</Text> : null}
        <TouchableOpacity
          style={styles.secondaryBtn}
          onPress={() => void handleEnableLocation()}
        >
          <Text style={styles.secondaryBtnText}>Allow location access</Text>
        </TouchableOpacity>
      </View>

    </ScrollView>
  );
}

const useStyles = createThemedStyles(({ colors, ui }) => StyleSheet.create({
  loadingContainer: { ...ui.page, justifyContent: 'center', alignItems: 'center' },
  container: ui.page,
  content: { ...ui.content, paddingTop: 50 },
  hero: { ...ui.hero, minHeight: 192, justifyContent: 'space-between' },
  trail: { position: 'absolute', top: 0, right: 0, width: '100%', height: '100%' },
  logo: { color: colors.lime, fontWeight: '900', fontSize: 18, letterSpacing: 1.6 },
  tagline: { ...ui.title, color: colors.onHero, width: '65%', fontSize: 29 },
  targets: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingVertical: 6 },
  target: { flexGrow: 1, flexBasis: 75, gap: 4 },
  value: { ...ui.value, color: colors.accent, fontSize: 21 },
  caption: { fontSize: 12, color: colors.muted },
  permissionBox: ui.card,
  permissionTitle: ui.heading,
  permissionBody: ui.body,
  permissionStatus: { ...ui.body, fontWeight: '700' },
  secondaryBtn: { ...ui.button, backgroundColor: colors.tint },
  secondaryBtnText: { ...ui.buttonText, color: colors.text },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  primaryBtn: { ...ui.button, flexGrow: 2 },
  primaryBtnText: ui.buttonText,
  outlineBtn: { ...ui.button, flexGrow: 1, backgroundColor: colors.surface },
  outlineBtnText: { ...ui.buttonText, color: colors.text },
}));
