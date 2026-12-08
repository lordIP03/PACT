import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useFocusEffect } from 'expo-router';
import { useAuth } from '@/features/auth/AuthContext';
import {
  cancelCommitmentApi,
  getWalletApi,
  listCommitmentsApi,
  type CommitmentItem,
} from '@/services/apiClient';
import { getLocalActiveSession } from '@/storage/gpsDatabase';
import {
  COLORS,
  formatDateTime,
  formatRupees,
} from '@/constants/theme';

function canStartNow(c: CommitmentItem): boolean {
  const sessionStatus = c.activitySession?.status;
  if (sessionStatus === 'in_progress') return true;
  if (sessionStatus !== 'scheduled') return false;
  if (c.status !== 'pending' && c.status !== 'locked') return false;
  const now = Date.now();
  return (
    now >= new Date(c.scheduledStartAt).getTime() &&
    now <= new Date(c.latestStartAt).getTime()
  );
}

function canCancelNow(c: CommitmentItem): boolean {
  return (
    c.status === 'pending' &&
    Date.now() < new Date(c.cancellationDeadlineAt).getTime()
  );
}

export default function DashboardScreen() {
  const { user, accessToken, signOut } = useAuth();
  const queryClient = useQueryClient();
  const [localSessionCommitmentId, setLocalSessionCommitmentId] = useState<
    string | null
  >(null);

  const walletQuery = useQuery({
    queryKey: ['wallet'],
    queryFn: () => getWalletApi(accessToken!),
    enabled: Boolean(accessToken),
  });

  const commitmentsQuery = useQuery({
    queryKey: ['commitments'],
    queryFn: () => listCommitmentsApi(accessToken!),
    enabled: Boolean(accessToken),
  });

  useFocusEffect(
    useCallback(() => {
      void getLocalActiveSession().then((s) =>
        setLocalSessionCommitmentId(s ? s.commitmentId : null),
      );
      if (accessToken) {
        void queryClient.invalidateQueries({ queryKey: ['wallet'] });
        void queryClient.invalidateQueries({ queryKey: ['commitments'] });
      }
    }, [accessToken, queryClient]),
  );

  const cancelMutation = useMutation({
    mutationFn: (commitmentId: string) =>
      cancelCommitmentApi(accessToken!, commitmentId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['wallet'] });
      void queryClient.invalidateQueries({ queryKey: ['commitments'] });
    },
    onError: (err) => {
      Alert.alert(
        'Cancellation Failed',
        err instanceof Error ? err.message : 'Unable to cancel commitment.',
      );
    },
  });

  const items = commitmentsQuery.data?.items ?? [];
  const upcoming = items.filter(
    (c) => c.status === 'pending' || c.status === 'locked',
  );
  const nextCommitment =
    upcoming.length > 0
      ? [...upcoming].sort(
          (a, b) =>
            new Date(a.scheduledStartAt).getTime() -
            new Date(b.scheduledStartAt).getTime(),
        )[0]
      : null;

  const completedRuns = items.filter(
    (c) =>
      c.activitySession?.status === 'successful' ||
      c.activitySession?.status === 'approved',
  ).length;

  const refreshing = walletQuery.isRefetching || commitmentsQuery.isRefetching;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            void walletQuery.refetch();
            void commitmentsQuery.refetch();
          }}
        />
      }
    >
      <View style={styles.heroCard}>
        <View style={styles.heroTopRow}>
          <View>
            <Text style={styles.heroEyebrow}>
              {user?.name ? `${user.name.toUpperCase()} · ` : ''}PACT WALLET (SIMULATED)
            </Text>
            <Text style={styles.heroBalance}>
              {walletQuery.data
                ? formatRupees(walletQuery.data.availableBalancePaise)
                : '—'}
            </Text>
            <Text style={styles.heroSub}>Available simulated balance</Text>
          </View>
          <TouchableOpacity onPress={() => void signOut()}>
            <Text style={styles.signOutText}>Sign Out</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.statsRow}>
          <View style={styles.statBox}>
            <Text style={styles.statLabel}>Committed</Text>
            <Text style={styles.statValue}>
              {walletQuery.data
                ? formatRupees(walletQuery.data.lockedBalancePaise)
                : '—'}
            </Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statLabel}>Completed Runs</Text>
            <Text style={styles.statValue}>{completedRuns}</Text>
          </View>
        </View>
      </View>

      {localSessionCommitmentId ? (
        <TouchableOpacity
          style={styles.recoveryBanner}
          onPress={() =>
            router.push(`/activity/${localSessionCommitmentId}` as never)
          }
        >
          <Text style={styles.recoveryTitle}>Active Run In Progress</Text>
          <Text style={styles.recoverySub}>
            Tap to return to GPS tracking and finish your session.
          </Text>
        </TouchableOpacity>
      ) : null}

      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Next Commitment</Text>
          <TouchableOpacity onPress={() => router.push('/(tabs)/create')}>
            <Text style={styles.sectionAction}>+ New Pact</Text>
          </TouchableOpacity>
        </View>

        {commitmentsQuery.isLoading ? (
          <ActivityIndicator color={COLORS.forest} />
        ) : !nextCommitment ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>No active running commitments</Text>
            <Text style={styles.emptySub}>
              Schedule a run and put at least ₹10 of simulated funds at stake.
            </Text>
            <TouchableOpacity
              style={styles.primaryBtn}
              onPress={() => router.push('/(tabs)/create')}
            >
              <Text style={styles.primaryBtnText}>Create Running Commitment</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.card}>
            <View style={styles.cardRow}>
              <Text style={styles.cardTitle}>
                Running · {Math.round(nextCommitment.plannedDurationSeconds / 60)} min
              </Text>
              <Text style={styles.stakeBadge}>
                {formatRupees(nextCommitment.stakeAmountPaise)}
              </Text>
            </View>
            <Text style={styles.metaText}>
              Start: {formatDateTime(nextCommitment.scheduledStartAt, nextCommitment.timezone)}
            </Text>
            <Text style={styles.metaText}>
              Grace ends: {formatDateTime(nextCommitment.latestStartAt, nextCommitment.timezone)}
            </Text>
            <Text style={styles.metaText}>
              Cancel before:{' '}
              {formatDateTime(nextCommitment.cancellationDeadlineAt, nextCommitment.timezone)}
            </Text>
            <Text style={styles.statusText}>
              Status: {nextCommitment.status.toUpperCase()}
              {nextCommitment.activitySession?.status
                ? ` · Session: ${nextCommitment.activitySession.status}`
                : ''}
            </Text>

            <View style={styles.cardActions}>
              {canStartNow(nextCommitment) ? (
                <TouchableOpacity
                  style={[styles.primaryBtn, { flex: 1 }]}
                  onPress={() =>
                    router.push(`/activity/${nextCommitment.id}` as never)
                  }
                >
                  <Text style={styles.primaryBtnText}>
                    {nextCommitment.activitySession?.status === 'in_progress'
                      ? 'Resume Run'
                      : 'Start Run'}
                  </Text>
                </TouchableOpacity>
              ) : null}

              {canCancelNow(nextCommitment) ? (
                <TouchableOpacity
                  style={styles.outlineBtn}
                  disabled={cancelMutation.isPending}
                  onPress={() =>
                    Alert.alert(
                      'Cancel Commitment',
                      'Release your simulated stake back to your available balance?',
                      [
                        { text: 'Keep It', style: 'cancel' },
                        {
                          text: 'Cancel Pact',
                          style: 'destructive',
                          onPress: () => cancelMutation.mutate(nextCommitment.id),
                        },
                      ],
                    )
                  }
                >
                  <Text style={styles.outlineBtnText}>Cancel</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          </View>
        )}
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>All Commitments ({items.length})</Text>
        {items.map((item) => {
          const sessionId = item.activitySession?.id;
          const sessionStatus = item.activitySession?.status ?? 'scheduled';
          return (
            <TouchableOpacity
              key={item.id}
              style={styles.listRow}
              onPress={() => {
                if (canStartNow(item)) {
                  router.push(`/activity/${item.id}` as never);
                } else if (sessionId) {
                  router.push(`/activity/result/${sessionId}` as never);
                }
              }}
            >
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={styles.listTitle}>
                  {Math.round(item.plannedDurationSeconds / 60)} min Run ·{' '}
                  {formatRupees(item.stakeAmountPaise)}
                </Text>
                <Text style={styles.listSub}>
                  {formatDateTime(item.scheduledStartAt, item.timezone)}
                </Text>
              </View>
              <Text style={styles.pill}>{sessionStatus}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.ivory },
  content: { padding: 20, gap: 20, paddingBottom: 40 },
  heroCard: {
    backgroundColor: COLORS.forest,
    borderRadius: 16,
    padding: 20,
    gap: 16,
  },
  heroTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  heroEyebrow: {
    color: COLORS.amber,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.1,
  },
  heroBalance: {
    color: COLORS.ivory,
    fontSize: 38,
    fontWeight: '900',
    marginTop: 4,
  },
  heroSub: { color: COLORS.ivoryMuted, fontSize: 13 },
  signOutText: {
    color: COLORS.ivory,
    opacity: 0.85,
    fontWeight: '700',
    fontSize: 13,
  },
  statsRow: { flexDirection: 'row', gap: 12 },
  statBox: {
    flex: 1,
    backgroundColor: 'rgba(242, 235, 221, 0.1)',
    borderRadius: 10,
    padding: 12,
  },
  statLabel: { color: COLORS.ivoryMuted, fontSize: 12 },
  statValue: {
    color: COLORS.ivory,
    fontSize: 18,
    fontWeight: '800',
    marginTop: 2,
  },
  recoveryBanner: {
    backgroundColor: COLORS.amber,
    borderRadius: 12,
    padding: 16,
    gap: 4,
  },
  recoveryTitle: { color: COLORS.white, fontWeight: '900', fontSize: 16 },
  recoverySub: { color: COLORS.white, fontSize: 13 },
  section: { gap: 10 },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionTitle: { fontSize: 17, fontWeight: '800', color: COLORS.forest },
  sectionAction: { fontSize: 14, fontWeight: '800', color: COLORS.amber },
  emptyCard: {
    backgroundColor: COLORS.white,
    borderRadius: 14,
    padding: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 10,
  },
  emptyTitle: { fontSize: 16, fontWeight: '800', color: COLORS.forest },
  emptySub: { fontSize: 14, color: COLORS.forestMuted },
  card: {
    backgroundColor: COLORS.white,
    borderRadius: 14,
    padding: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 8,
  },
  cardRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cardTitle: { fontSize: 18, fontWeight: '800', color: COLORS.forest },
  stakeBadge: {
    backgroundColor: COLORS.forest,
    color: COLORS.ivory,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    fontWeight: '800',
    fontSize: 14,
  },
  metaText: { fontSize: 13, color: COLORS.forestMuted },
  statusText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.forest,
    marginTop: 2,
  },
  cardActions: { flexDirection: 'row', gap: 10, marginTop: 8 },
  primaryBtn: {
    backgroundColor: COLORS.forest,
    paddingVertical: 13,
    paddingHorizontal: 16,
    borderRadius: 10,
    alignItems: 'center',
  },
  primaryBtnText: { color: COLORS.ivory, fontWeight: '700', fontSize: 15 },
  outlineBtn: {
    borderWidth: 1.5,
    borderColor: COLORS.danger,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 10,
    alignItems: 'center',
  },
  outlineBtnText: { color: COLORS.danger, fontWeight: '700', fontSize: 14 },
  listRow: {
    backgroundColor: COLORS.white,
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  listTitle: { fontSize: 15, fontWeight: '700', color: COLORS.forest },
  listSub: { fontSize: 12, color: COLORS.forestMuted },
  pill: {
    backgroundColor: COLORS.forestSubtle,
    color: COLORS.forest,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'capitalize',
  },
});
