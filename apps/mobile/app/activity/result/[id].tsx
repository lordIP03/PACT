import { createThemedStyles } from '@/constants/ui';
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
  type Palette,
  formatDateTime,
  formatDurationClock,
  formatRupees,
} from '@/constants/theme';

function getOutcomeCopy(status: string, stakePaise: number, colors: Palette) {
  const stake = formatRupees(stakePaise);
  switch (status) {
    case 'successful':
    case 'approved':
      return {
        title: 'Pact complete',
        subtitle: `${stake} simulated stake returned to your available balance.`,
        accent: colors.hero,
      };
    case 'failed':
    case 'rejected':
      return {
        title: 'Pact missed',
        subtitle: `${stake} simulated stake forfeited and allocated to charity.`,
        accent: colors.errorBanner,
      };
    case 'interrupted':
      return {
        title: 'Run interrupted',
        subtitle: `${stake} is held safely. Report the technical issue within 24 hours for review.`,
        accent: colors.warningBanner,
      };
    case 'under_review':
      return {
        title: 'Under review',
        subtitle: `${stake} remains locked while PACT reviews your technical report.`,
        accent: colors.warningBanner,
      };
    default:
      return {
        title: `Status: ${status}`,
        subtitle: `Stake: ${stake}`,
        accent: colors.hero,
      };
  }
}

export default function ActivityResultScreen() {
  const { styles, colors } = useStyles();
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
        <ActivityIndicator size="large" color={colors.text} />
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
    colors,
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
              : '—'}
            {commitment.minimumDurationSeconds > 0 && ` (min ${formatDurationClock(commitment.minimumDurationSeconds)})`}
          </Text>
        </View>
        {commitment.minimumDurationSeconds > 0 && (
          <ProgressTrack
            value={activitySession.elapsedDurationSeconds ?? 0}
            target={commitment.minimumDurationSeconds}
            color={colors.accent}
            background={colors.background}
          />
        )}
        <View style={styles.row}>
          <Text style={styles.rowLabel}>Distance</Text>
          <Text style={styles.rowVal}>
            {activitySession.distanceMeters !== null
              ? `${Math.floor(activitySession.distanceMeters) / 1000} km`
              : '0.00 km'}{' '}
            (min {commitment.minimumDistanceMeters / 1000} km)
          </Text>
        </View>
        <ProgressTrack
          value={activitySession.distanceMeters ?? 0}
          target={commitment.minimumDistanceMeters}
          color={colors.accent}
          background={colors.background}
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

const useStyles = createThemedStyles(({ colors, ui }) => StyleSheet.create({
  center: { ...ui.page, justifyContent: 'center', alignItems: 'center', padding: 24 },
  container: ui.page,
  content: ui.content,
  banner: { ...ui.hero, paddingVertical: 26 },
  bannerStatus: { ...ui.eyebrow, color: colors.onHero },
  bannerTitle: { ...ui.title, color: colors.onHero },
  bannerSub: { ...ui.body, color: colors.onHero },
  card: ui.card,
  cardHeading: ui.heading,
  row: { ...ui.row, gap: 4, marginTop: 4 },
  rowLabel: ui.body,
  rowVal: { fontSize: 15, fontWeight: '700', color: colors.text, fontVariant: ['tabular-nums'] },
  reportReason: { ...ui.body, backgroundColor: colors.background, padding: 14, borderRadius: 14 },
  amberBtn: { ...ui.button, backgroundColor: colors.tint },
  amberBtnText: { ...ui.buttonText, color: colors.text },
  primaryBtn: ui.button,
  primaryBtnText: ui.buttonText,
  errorText: ui.error,
}));
