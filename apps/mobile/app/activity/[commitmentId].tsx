import { createThemedStyles } from '@/constants/ui';
import { ProgressTrack } from '@/components/ProgressTrack';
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
  formatDurationClock,
  formatRupees,
  haversineMetersClient,
} from '@/constants/theme';

const darkMap = [
  { elementType: 'geometry', stylers: [{ color: '#1C3029' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#CDE1D9' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#0B1512' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#455D54' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#12232E' }] },
];

export default function ActiveActivityScreen() {
  const { styles, colors, ui, scheme } = useStyles();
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
  const minDistanceMeters = commitment?.minimumDistanceMeters ?? 0;
  const minDurationSeconds = commitment?.minimumDurationSeconds ?? 0;

  const handleStart = async () => {
    if (!commitmentId) return;
    setActionError(null);
    setStarting(true);
    try {
      await beginSession(commitmentId);
      void queryClient.invalidateQueries({ queryKey: ['commitments'] });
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
      <Stack.Screen options={{ title: 'Run tracker' }} />

      <View style={styles.headerCard}>
        <Text style={styles.eyebrow}>
          {isTrackingThisCommitment ? 'GPS TRACKING ACTIVE' : 'READY TO START'}
        </Text>
        <Text style={styles.timer} adjustsFontSizeToFit numberOfLines={1}>
          {formatDurationClock(elapsedSeconds)}
        </Text>
        <View style={ui.row}>
          <Text style={styles.targetText}>Elapsed time</Text>
          {minDurationSeconds > 0 && (
            <Text style={styles.targetValue}>75% target · {formatDurationClock(minDurationSeconds)}</Text>
          )}
        </View>
        {minDurationSeconds > 0 && (
          <ProgressTrack value={elapsedSeconds} target={minDurationSeconds} color={colors.lime} background="#40645A" />
        )}
        <View style={ui.row}>
          <Text style={styles.targetText}>GPS distance</Text>
          <Text style={styles.targetValue}>
            {Math.floor(liveDistanceMeters) / 1000} / {commitment ? minDistanceMeters / 1000 : '—'} km
          </Text>
        </View>
        {minDistanceMeters > 0 && (
          <ProgressTrack value={liveDistanceMeters} target={minDistanceMeters} color={colors.peach} background="#40645A" />
        )}
      </View>

      <View style={styles.metricsRow}>
        <View style={styles.metricCard}>
          <Text style={styles.metricLabel}>Avg. speed</Text>
          <Text style={styles.metricVal}>{(averageSpeedMs * 3.6).toFixed(1)} km/h</Text>
        </View>
        <View style={styles.metricCard}>
          <Text style={styles.metricLabel}>Demo stake</Text>
          <Text style={styles.metricVal}>{commitment ? formatRupees(commitment.stakeAmountPaise) : '—'}</Text>
        </View>
        <View style={styles.metricCard}>
          <Text style={styles.metricLabel}>GPS points</Text>
          <Text style={styles.metricVal}>{points.length}</Text>
          {unsyncedCount > 0 && <Text style={styles.metricLabel}>{unsyncedCount} queued</Text>}
        </View>
      </View>

      {latestPoint && Constants.expoConfig?.extra?.hasAndroidMapsKey ? (
        <View style={styles.mapWrapper}>
          <MapView
            style={styles.map}
            userInterfaceStyle={scheme}
            customMapStyle={scheme === 'dark' ? darkMap : []}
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
              strokeColor={colors.text}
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
              ? 'Finding your GPS signal…'
              : 'Tap Start run to track your route, even when the screen is locked.'}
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
            <ActivityIndicator color={colors.onPrimary} />
          ) : (
            <Text style={styles.primaryBtnText}>Start run</Text>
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
              <ActivityIndicator color={colors.onPrimary} />
            ) : (
              <Text style={styles.primaryBtnText}>Finish run</Text>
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
              Report a GPS or app issue
            </Text>
          </TouchableOpacity>
        </View>
      )}
    </ScrollView>
  );
}

const useStyles = createThemedStyles(({ colors, ui }) => StyleSheet.create({
  container: ui.page,
  content: ui.content,
  headerCard: { ...ui.hero, gap: 14, paddingVertical: 26 },
  eyebrow: { ...ui.eyebrow, textAlign: 'center' },
  timer: {
    ...ui.value, color: colors.onHero, fontSize: 60, letterSpacing: -2,
    textAlign: 'center', marginBottom: 8,
  },
  targetText: { color: colors.heroMuted, fontSize: 14 },
  targetValue: { color: colors.onHero, fontSize: 15, fontWeight: '700', fontVariant: ['tabular-nums'] },
  metricsRow: { ...ui.card, flexDirection: 'row', flexWrap: 'wrap' },
  metricCard: { flexGrow: 1, flexBasis: 80, gap: 6 },
  metricLabel: { fontSize: 13, color: colors.muted },
  metricVal: { ...ui.value, fontSize: 18 },
  mapWrapper: { height: 240, borderRadius: 24, overflow: 'hidden' },
  map: { flex: 1 },
  mapPlaceholder: { ...ui.card, backgroundColor: colors.tint },
  mapPlaceholderText: { ...ui.body, color: colors.text, textAlign: 'center' },
  errorText: ui.error,
  actions: { gap: 12 },
  primaryBtn: ui.button,
  finishBtn: { ...ui.button, backgroundColor: colors.danger },
  primaryBtnText: ui.buttonText,
  reportBtn: { alignItems: 'center', paddingVertical: 14 },
  reportBtnText: { color: colors.accent, fontSize: 15, fontWeight: '700' },
}));
