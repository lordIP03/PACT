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
        title: 'Commitment Completed',
        subtitle: `${stake} simulated stake returned to your available balance.`,
        accent: COLORS.forest,
      };
    case 'failed':
    case 'rejected':
      return {
        title: 'Commitment Not Met',
        subtitle: `${stake} simulated stake forfeited and allocated to charity.`,
        accent: COLORS.danger,
      };
    case 'interrupted':
      return {
        title: 'Session Interrupted',
        subtitle: `${stake} is held safely. Report the technical issue within 24 hours for review.`,
        accent: COLORS.amber,
      };
    case 'under_review':
      return {
        title: 'Under Manual Review',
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
        <Stack.Screen options={{ title: 'Activity Result' }} />
        <ActivityIndicator size="large" color={COLORS.forest} />
      </View>
    );
  }

  if (!activityQuery.data) {
    return (
      <View style={styles.center}>
        <Stack.Screen options={{ title: 'Activity Result' }} />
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
      <Stack.Screen options={{ title: 'Activity Result' }} />

      <View style={[styles.banner, { backgroundColor: copy.accent }]}>
        <Text style={styles.bannerStatus}>
          {activitySession.status.replace(/_/g, ' ').toUpperCase()}
        </Text>
        <Text style={styles.bannerTitle}>{copy.title}</Text>
        <Text style={styles.bannerSub}>{copy.subtitle}</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardHeading}>Recorded Metrics</Text>
        <View style={styles.row}>
          <Text style={styles.rowLabel}>Elapsed Duration</Text>
          <Text style={styles.rowVal}>
            {activitySession.elapsedDurationSeconds !== null
              ? formatDurationClock(activitySession.elapsedDurationSeconds)
              : '—'}{' '}
            (min {formatDurationClock(commitment.minimumDurationSeconds)})
          </Text>
        </View>
        <View style={styles.row}>
          <Text style={styles.rowLabel}>Distance</Text>
          <Text style={styles.rowVal}>
            {activitySession.distanceMeters !== null
              ? `${(activitySession.distanceMeters / 1000).toFixed(2)} km`
              : '0.00 km'}{' '}
            (min {(commitment.minimumDistanceMeters / 1000).toFixed(1)} km)
          </Text>
        </View>
        <View style={styles.row}>
          <Text style={styles.rowLabel}>Average Speed</Text>
          <Text style={styles.rowVal}>
            {activitySession.averageSpeedMs !== null
              ? `${(activitySession.averageSpeedMs * 3.6).toFixed(1)} km/h`
              : '—'}
          </Text>
        </View>
        <View style={styles.row}>
          <Text style={styles.rowLabel}>GPS Samples</Text>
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
          <Text style={styles.cardHeading}>Technical Interruption Report</Text>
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
          <Text style={styles.amberBtnText}>Report Technical Interruption</Text>
        </TouchableOpacity>
      ) : null}

      <TouchableOpacity
        style={styles.primaryBtn}
        onPress={() => router.replace('/(tabs)')}
      >
        <Text style={styles.primaryBtnText}>Back to Dashboard</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    backgroundColor: COLORS.ivory,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  container: { flex: 1, backgroundColor: COLORS.ivory },
  content: { padding: 20, gap: 16, paddingBottom: 40 },
  banner: {
    borderRadius: 16,
    padding: 22,
    gap: 6,
  },
  bannerStatus: {
    color: COLORS.ivoryMuted,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  bannerTitle: { color: COLORS.ivory, fontSize: 24, fontWeight: '900' },
  bannerSub: { color: COLORS.ivory, fontSize: 14, lineHeight: 20 },
  card: {
    backgroundColor: COLORS.white,
    borderRadius: 14,
    padding: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 10,
  },
  cardHeading: { fontSize: 16, fontWeight: '800', color: COLORS.forest },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  rowLabel: { fontSize: 13, color: COLORS.forestMuted },
  rowVal: { fontSize: 13, fontWeight: '700', color: COLORS.forest },
  reportReason: {
    backgroundColor: COLORS.ivory,
    padding: 12,
    borderRadius: 8,
    color: COLORS.forest,
    fontSize: 13,
  },
  amberBtn: {
    backgroundColor: COLORS.amber,
    paddingVertical: 15,
    borderRadius: 12,
    alignItems: 'center',
  },
  amberBtnText: { color: COLORS.white, fontSize: 15, fontWeight: '800' },
  primaryBtn: {
    backgroundColor: COLORS.forest,
    paddingVertical: 15,
    borderRadius: 12,
    alignItems: 'center',
  },
  primaryBtnText: { color: COLORS.ivory, fontSize: 15, fontWeight: '800' },
  errorText: { color: COLORS.danger, fontSize: 15, fontWeight: '700' },
});
