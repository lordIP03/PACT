import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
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
import { COLORS } from '@/constants/theme';

export default function OnboardingScreen() {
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
        <ActivityIndicator size="large" color={COLORS.forest} />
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
        <Text style={styles.eyebrow}>ACCOUNTABILITY THROUGH COMMITMENT</Text>
        <Text style={styles.logo}>PACT</Text>
        <Text style={styles.tagline}>
          Your word. Your commitment. Your money.
        </Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>How PACT Works (Simulated MVP)</Text>
        <Text style={styles.ruleItem}>
          1. Schedule a running session and stake at least ₹10 of simulated funds.
        </Text>
        <Text style={styles.ruleItem}>
          2. Cancel up to 2 hours before start to release your stake freely.
        </Text>
        <Text style={styles.ruleItem}>
          3. Start within 20 minutes of scheduled time, reach ≥ 75% duration, and cover ≥ 1 km via GPS.
        </Text>
        <Text style={styles.ruleItem}>
          4. Succeed → 100% stake returned. Miss a locked run → 100% allocated to simulated charity. Genuine device crashes go to manual review.
        </Text>
      </View>

      <View style={styles.permissionBox}>
        <Text style={styles.permissionTitle}>GPS Verification Permission</Text>
        <Text style={styles.permissionBody}>
          PACT records GPS only while an activity session is active so your
          distance and duration can be verified, even if you lock your screen.
        </Text>
        {permText ? <Text style={styles.permissionStatus}>{permText}</Text> : null}
        <TouchableOpacity
          style={styles.secondaryBtn}
          onPress={() => void handleEnableLocation()}
        >
          <Text style={styles.secondaryBtnText}>Grant Location Permission</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.actions}>
        <TouchableOpacity
          style={styles.primaryBtn}
          onPress={() => router.push('/(auth)/register')}
        >
          <Text style={styles.primaryBtnText}>Create Account</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.outlineBtn}
          onPress={() => router.push('/(auth)/login')}
        >
          <Text style={styles.outlineBtnText}>I Already Have an Account</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    backgroundColor: COLORS.ivory,
    justifyContent: 'center',
    alignItems: 'center',
  },
  container: {
    flex: 1,
    backgroundColor: COLORS.ivory,
  },
  content: {
    paddingHorizontal: 24,
    paddingTop: 64,
    paddingBottom: 40,
    gap: 20,
  },
  hero: {
    gap: 6,
  },
  eyebrow: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.4,
    color: COLORS.amber,
  },
  logo: {
    fontSize: 56,
    fontWeight: '900',
    color: COLORS.forest,
    letterSpacing: -2,
  },
  tagline: {
    fontSize: 16,
    color: COLORS.forestMuted,
  },
  card: {
    backgroundColor: COLORS.forest,
    borderRadius: 14,
    padding: 20,
    gap: 10,
  },
  cardTitle: {
    color: COLORS.ivory,
    fontSize: 16,
    fontWeight: '800',
    marginBottom: 4,
  },
  ruleItem: {
    color: COLORS.ivoryMuted,
    fontSize: 14,
    lineHeight: 20,
  },
  permissionBox: {
    backgroundColor: COLORS.white,
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 10,
  },
  permissionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.forest,
  },
  permissionBody: {
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.forestMuted,
  },
  permissionStatus: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.amber,
  },
  secondaryBtn: {
    backgroundColor: COLORS.forestSubtle,
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
  },
  secondaryBtnText: {
    color: COLORS.forest,
    fontWeight: '700',
    fontSize: 13,
  },
  actions: {
    gap: 12,
    marginTop: 4,
  },
  primaryBtn: {
    backgroundColor: COLORS.forest,
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  primaryBtnText: {
    color: COLORS.ivory,
    fontSize: 16,
    fontWeight: '700',
  },
  outlineBtn: {
    borderWidth: 1.5,
    borderColor: COLORS.forest,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  outlineBtnText: {
    color: COLORS.forest,
    fontSize: 15,
    fontWeight: '700',
  },
});
