import { ui } from '@/constants/ui';
import { ProgressTrack } from '@/components/ProgressTrack';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/AuthContext';
import { getActivityApi } from '@/services/apiClient';
import {
  COLORS,
  formatDateTime,
  formatDurationClock,
  formatRupees,
} from '@/constants/theme';

function getOutcomeCopy(status: string, stakePaise: number) {
  const stake = formatRupees(stakePaise);
  switch (status) {
    case 'successful':
    case 'approved':
      return {
        title: 'Pact complete',
        subtitle: `${stake} simulated stake returned to your available balance.`,
        accent: COLORS.forest,
      };
    case 'failed':
    case 'rejected':
      return {
        title: 'Pact missed',
        subtitle: `${stake} simulated stake forfeited and allocated to charity.`,
        accent: COLORS.danger,
      };
    case 'interrupted':
      return {
        title: 'Run interrupted',
        subtitle: `${stake} is held safely. Report the technical issue within 24 hours for review.`,
        accent: COLORS.amber,
      };
    case 'under_review':
      return {
        title: 'Under review',
        subtitle: `${stake} remains locked while PACT reviews your technical report.`,
        accent: COLORS.amber,
      };
    default:
      return {
        title: `Status: ${status}`,
        subtitle: `Stake: ${stake}`,
        accent: COLORS.forest,
      };
  }
}

export default function ActivityResultScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { accessToken } = useAuth();

  const activityQuery = useQuery({
    queryKey: ['activity', id],
    queryFn: () => getActivityApi(accessToken!, id!),
    enabled: Boolean(accessToken && id),
  });

  if (activityQuery.isLoading) {
    return (
      <View style={styles.center}>
        <Stack.Screen options={{ title: 'Run summary' }} />
        <ActivityIndicator size="large" color={COLORS.forest} />
      </View>
    );
  }

  if (!activityQuery.data) {
    return (
      <View style={styles.center}>
        <Stack.Screen options={{ title: 'Run summary' }} />
        <Text style={styles.errorText}>Unable to load activity details.</Text>
      </View>
    );
  }

  const { activitySession, commitment, pointCount } = activityQuery.data;
  const copy = getOutcomeCopy(
    activitySession.status,
    commitment.stakeAmountPaise,
  );
  const canReportIssue =
    !activitySession.technicalReport &&
    (activitySession.status === 'interrupted' ||
      activitySession.status === 'in_progress');

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Run summary' }} />

      <View style={[styles.banner, { backgroundColor: copy.accent }]}>
        <Text style={styles.bannerStatus}>
          {activitySession.status.replace(/_/g, ' ').toUpperCase()}
        </Text>
        <Text style={styles.bannerTitle}>{copy.title}</Text>
        <Text style={styles.bannerSub}>{copy.subtitle}</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardHeading}>Run details</Text>
        <View style={styles.row}>
          <Text style={styles.rowLabel}>Elapsed time</Text>
          <Text style={styles.rowVal}>
            {activitySession.elapsedDurationSeconds !== null
              ? formatDurationClock(activitySession.elapsedDurationSeconds)
              : '—'}{' '}
            (min {formatDurationClock(commitment.minimumDurationSeconds)})
          </Text>
        </View>
        <ProgressTrack
          value={activitySession.elapsedDurationSeconds ?? 0}
          target={commitment.minimumDurationSeconds}
          color={COLORS.green}
          background={COLORS.ivory}
        />
        <View style={styles.row}>
          <Text style={styles.rowLabel}>Distance</Text>
          <Text style={styles.rowVal}>
            {activitySession.distanceMeters !== null
              ? `${(activitySession.distanceMeters / 1000).toFixed(2)} km`
              : '0.00 km'}{' '}
            (min {(commitment.minimumDistanceMeters / 1000).toFixed(1)} km)
          </Text>
        </View>
        <ProgressTrack
          value={activitySession.distanceMeters ?? 0}
          target={commitment.minimumDistanceMeters}
          color={COLORS.green}
          background={COLORS.ivory}
        />
        <View style={styles.row}>
          <Text style={styles.rowLabel}>Average speed</Text>
          <Text style={styles.rowVal}>
            {activitySession.averageSpeedMs !== null
              ? `${(activitySession.averageSpeedMs * 3.6).toFixed(1)} km/h`
              : '—'}
          </Text>
        </View>
        <View style={styles.row}>
          <Text style={styles.rowLabel}>GPS samples</Text>
          <Text style={styles.rowVal}>{pointCount}</Text>
        </View>
        <View style={styles.row}>
          <Text style={styles.rowLabel}>Started</Text>
          <Text style={styles.rowVal}>
            {activitySession.startedAt
              ? formatDateTime(activitySession.startedAt, commitment.timezone)
              : 'Not started'}
          </Text>
        </View>
        <View style={styles.row}>
          <Text style={styles.rowLabel}>Finished</Text>
          <Text style={styles.rowVal}>
            {activitySession.finishedAt
              ? formatDateTime(activitySession.finishedAt, commitment.timezone)
              : '—'}
          </Text>
        </View>
      </View>

      {activitySession.technicalReport ? (
        <View style={styles.card}>
          <Text style={styles.cardHeading}>Interruption report</Text>
          <Text style={styles.rowLabel}>
            Review status: {activitySession.technicalReport.reviewStatus}
          </Text>
          <Text style={styles.reportReason}>
            {activitySession.technicalReport.reason}
          </Text>
        </View>
      ) : null}

      {canReportIssue ? (
        <TouchableOpacity
          style={styles.amberBtn}
          onPress={() =>
            router.push(`/report-issue/${activitySession.id}` as never)
          }
        >
          <Text style={styles.amberBtnText}>Report an issue</Text>
        </TouchableOpacity>
      ) : null}

      <TouchableOpacity
        style={styles.primaryBtn}
        onPress={() => router.replace('/(tabs)')}
      >
        <Text style={styles.primaryBtnText}>Back to home</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { ...ui.page, justifyContent: 'center', alignItems: 'center', padding: 24 },
  container: ui.page,
  content: ui.content,
  banner: { ...ui.hero, paddingVertical: 26 },
  bannerStatus: { ...ui.eyebrow, color: COLORS.white },
  bannerTitle: { ...ui.title, color: COLORS.white },
  bannerSub: { ...ui.body, color: COLORS.white },
  card: ui.card,
  cardHeading: ui.heading,
  row: { ...ui.row, gap: 4, marginTop: 4 },
  rowLabel: ui.body,
  rowVal: { fontSize: 15, fontWeight: '700', color: COLORS.forest, fontVariant: ['tabular-nums'] },
  reportReason: { ...ui.body, backgroundColor: COLORS.ivory, padding: 14, borderRadius: 14 },
  amberBtn: { ...ui.button, backgroundColor: COLORS.mint },
  amberBtnText: { ...ui.buttonText, color: COLORS.forest },
  primaryBtn: ui.button,
  primaryBtnText: ui.buttonText,
  errorText: ui.error,
});
