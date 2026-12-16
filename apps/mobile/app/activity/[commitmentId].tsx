import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import MapView, { Polyline, Marker } from 'react-native-maps';
import Constants from 'expo-constants';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { GPS_RULES } from '@pact/shared';
import { useAuth } from '@/features/auth/AuthContext';
import { useActiveTracking } from '@/hooks/useActiveTracking';
import { getCommitmentApi } from '@/services/apiClient';
import {
  COLORS,
  formatDurationClock,
  formatRupees,
  haversineMetersClient,
} from '@/constants/theme';

export default function ActiveActivityScreen() {
  const { commitmentId } = useLocalSearchParams<{ commitmentId: string }>();
  const { accessToken } = useAuth();
  const queryClient = useQueryClient();
  const {
    session,
    points,
    unsyncedCount,
    error,
    beginSession,
    flushAndStopTracking,
  } = useActiveTracking(accessToken);

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [starting, setStarting] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const commitmentQuery = useQuery({
    queryKey: ['commitment', commitmentId],
    queryFn: () => getCommitmentApi(accessToken!, commitmentId!),
    enabled: Boolean(accessToken && commitmentId),
  });

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const isTrackingThisCommitment =
    session?.commitmentId === commitmentId && session?.status === 'in_progress';

  const elapsedSeconds = useMemo(() => {
    if (!isTrackingThisCommitment || !session?.startedAt) return 0;
    return Math.max(
      0,
      Math.floor((nowMs - new Date(session.startedAt).getTime()) / 1000),
    );
  }, [isTrackingThisCommitment, session?.startedAt, nowMs]);

  const liveDistanceMeters = useMemo(() => {
    const valid = points.filter(
      (p) =>
        p.accuracyMeters === undefined ||
        p.accuracyMeters === null ||
        p.accuracyMeters <= GPS_RULES.MAX_ACCEPTABLE_ACCURACY_METERS,
    );
    let meters = 0;
    for (let i = 1; i < valid.length; i += 1) {
      meters += haversineMetersClient(
        valid[i - 1].latitude,
        valid[i - 1].longitude,
        valid[i].latitude,
        valid[i].longitude,
      );
    }
    return meters;
  }, [points]);

  const averageSpeedMs =
    elapsedSeconds > 0 ? liveDistanceMeters / elapsedSeconds : 0;

  const commitment = commitmentQuery.data?.commitment;
  const minDurationSeconds = commitment?.minimumDurationSeconds ?? 0;

  const handleStart = async () => {
    if (!commitmentId) return;
    setActionError(null);
    setStarting(true);
    try {
      await beginSession(commitmentId);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Could not start run session.',
      );
    } finally {
      setStarting(false);
    }
  };

  const handleFinish = async () => {
    if (!session) return;
    setActionError(null);
    setFinishing(true);
    try {
      const finished = await flushAndStopTracking();
      void queryClient.invalidateQueries({ queryKey: ['wallet'] });
      void queryClient.invalidateQueries({ queryKey: ['commitments'] });
      if (finished) {
        router.replace(
          `/activity/result/${finished.activitySession.id}` as never,
        );
      }
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to finish run session.',
      );
    } finally {
      setFinishing(false);
    }
  };

  const latestPoint = points.length > 0 ? points[points.length - 1] : null;
  const mapCoords = points.map((p) => ({
    latitude: p.latitude,
    longitude: p.longitude,
  }));

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Active Running Session' }} />

      <View style={styles.headerCard}>
        <Text style={styles.eyebrow}>
          {isTrackingThisCommitment ? 'GPS TRACKING ACTIVE' : 'READY TO START'}
        </Text>
        <Text style={styles.timer}>{formatDurationClock(elapsedSeconds)}</Text>
        <Text style={styles.targetText}>
          Target: ≥ {formatDurationClock(minDurationSeconds)} (75%) · ≥ 1.00 km ·
          Stake {commitment ? formatRupees(commitment.stakeAmountPaise) : '—'}
        </Text>
      </View>

      <View style={styles.metricsRow}>
        <View style={styles.metricCard}>
          <Text style={styles.metricLabel}>Distance</Text>
          <Text style={styles.metricVal}>
            {(liveDistanceMeters / 1000).toFixed(2)} km
          </Text>
        </View>
        <View style={styles.metricCard}>
          <Text style={styles.metricLabel}>Avg Speed</Text>
          <Text style={styles.metricVal}>
            {(averageSpeedMs * 3.6).toFixed(1)} km/h
          </Text>
        </View>
        <View style={styles.metricCard}>
          <Text style={styles.metricLabel}>GPS Sync</Text>
          <Text style={styles.metricVal}>
            {points.length} pts{unsyncedCount > 0 ? ` (${unsyncedCount} queued)` : ''}
          </Text>
        </View>
      </View>

      {latestPoint && Constants.expoConfig?.extra?.hasAndroidMapsKey ? (
        <View style={styles.mapWrapper}>
          <MapView
            style={styles.map}
            initialRegion={{
              latitude: latestPoint.latitude,
              longitude: latestPoint.longitude,
              latitudeDelta: 0.008,
              longitudeDelta: 0.008,
            }}
            region={{
              latitude: latestPoint.latitude,
              longitude: latestPoint.longitude,
              latitudeDelta: 0.006,
              longitudeDelta: 0.006,
            }}
          >
            <Polyline
              coordinates={mapCoords}
              strokeColor={COLORS.forest}
              strokeWidth={4}
            />
            <Marker coordinate={mapCoords[mapCoords.length - 1]} />
          </MapView>
        </View>
      ) : (
        <View style={styles.mapPlaceholder}>
          <Text style={styles.mapPlaceholderText}>
            {latestPoint
              ? 'Map unavailable in this build. Your GPS route is still recorded.'
              : isTrackingThisCommitment
              ? 'Waiting for first GPS fix… Samples are buffered locally in SQLite.'
              : 'Press Start Run to begin foreground & background GPS tracking.'}
          </Text>
        </View>
      )}

      {error || actionError ? (
        <Text style={styles.errorText}>{actionError ?? error}</Text>
      ) : null}

      {!isTrackingThisCommitment ? (
        <TouchableOpacity
          style={styles.primaryBtn}
          disabled={starting}
          onPress={() => void handleStart()}
        >
          {starting ? (
            <ActivityIndicator color={COLORS.ivory} />
          ) : (
            <Text style={styles.primaryBtnText}>Start Run</Text>
          )}
        </TouchableOpacity>
      ) : (
        <View style={styles.actions}>
          <TouchableOpacity
            style={styles.finishBtn}
            disabled={finishing}
            onPress={() =>
              Alert.alert(
                'Finish Run',
                'Finalize your session and submit remaining GPS samples?',
                [
                  { text: 'Keep Running', style: 'cancel' },
                  { text: 'Finish', onPress: () => void handleFinish() },
                ],
              )
            }
          >
            {finishing ? (
              <ActivityIndicator color={COLORS.ivory} />
            ) : (
              <Text style={styles.primaryBtnText}>Finish Run</Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.reportBtn}
            disabled={finishing}
            onPress={() =>
              router.push(`/report-issue/${session.sessionId}` as never)
            }
          >
            <Text style={styles.reportBtnText}>
              GPS or App Problem? Report Interruption
            </Text>
          </TouchableOpacity>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.ivory },
  content: { padding: 20, gap: 16, paddingBottom: 40 },
  headerCard: {
    backgroundColor: COLORS.forest,
    borderRadius: 16,
    padding: 20,
    alignItems: 'center',
    gap: 6,
  },
  eyebrow: {
    color: COLORS.amber,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  timer: {
    color: COLORS.ivory,
    fontSize: 48,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  targetText: {
    color: COLORS.ivoryMuted,
    fontSize: 12,
    textAlign: 'center',
  },
  metricsRow: { flexDirection: 'row', gap: 10 },
  metricCard: {
    flex: 1,
    backgroundColor: COLORS.white,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 4,
  },
  metricLabel: { fontSize: 11, color: COLORS.forestMuted, fontWeight: '600' },
  metricVal: { fontSize: 15, color: COLORS.forest, fontWeight: '800' },
  mapWrapper: {
    height: 240,
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  map: { flex: 1 },
  mapPlaceholder: {
    height: 180,
    borderRadius: 14,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  mapPlaceholderText: {
    textAlign: 'center',
    color: COLORS.forestMuted,
    fontSize: 14,
    lineHeight: 20,
  },
  errorText: { color: COLORS.danger, fontSize: 13, fontWeight: '700' },
  actions: { gap: 12 },
  primaryBtn: {
    backgroundColor: COLORS.forest,
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  finishBtn: {
    backgroundColor: COLORS.amber,
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  primaryBtnText: { color: COLORS.ivory, fontSize: 16, fontWeight: '800' },
  reportBtn: {
    paddingVertical: 12,
    alignItems: 'center',
  },
  reportBtnText: {
    color: COLORS.forest,
    fontSize: 13,
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
});
