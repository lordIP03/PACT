import { createThemedStyles } from '@/constants/ui';
import { ProgressTrack } from '@/components/ProgressTrack';
import { useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/AuthContext';
import {
  demoTopupApi,
  getCharitySummaryApi,
  getWalletApi,
  getWalletTransactionsApi,
} from '@/services/apiClient';
import { formatDateTime, formatRupees } from '@/constants/theme';

export default function WalletScreen() {
  const { styles, colors, ui } = useStyles();
  const { accessToken } = useAuth();
  const queryClient = useQueryClient();
  const [notice, setNotice] = useState<string | null>(null);

  const walletQuery = useQuery({
    queryKey: ['wallet'],
    queryFn: () => getWalletApi(accessToken!),
    enabled: Boolean(accessToken),
  });

  const txQuery = useQuery({
    queryKey: ['wallet-transactions'],
    queryFn: () => getWalletTransactionsApi(accessToken!),
    enabled: Boolean(accessToken),
  });

  const charityQuery = useQuery({
    queryKey: ['charity-summary'],
    queryFn: () => getCharitySummaryApi(accessToken!),
    enabled: Boolean(accessToken),
  });

  const topupMutation = useMutation({
    mutationFn: (amountRupees: number) =>
      demoTopupApi(
        accessToken!,
        amountRupees,
        `mob-topup-${Date.now()}-${amountRupees}`,
      ),
    onSuccess: (res) => {
      setNotice(res.notice);
      void queryClient.invalidateQueries({ queryKey: ['wallet'] });
      void queryClient.invalidateQueries({ queryKey: ['wallet-transactions'] });
    },
    onError: (err) => {
      setNotice(err instanceof Error ? err.message : 'Demo top-up failed.');
    },
  });

  const w = walletQuery.data;
  const refreshing = walletQuery.isRefetching || txQuery.isRefetching;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl tintColor={colors.accent} colors={[colors.accent]} progressBackgroundColor={colors.surface}
          refreshing={refreshing}
          onRefresh={() => {
            void walletQuery.refetch();
            void txQuery.refetch();
            void charityQuery.refetch();
          }}
        />
      }
    >
      <View style={styles.summaryCard}>
        <Text style={ui.eyebrow}>SIMULATED BALANCE</Text>
        <Text style={styles.bigBalance} adjustsFontSizeToFit numberOfLines={1}>
          {w ? formatRupees(w.availableBalancePaise) : '—'}
        </Text>
        <Text style={styles.subBalance}>Available for your next run</Text>
        {w && (
          <ProgressTrack value={w.availableBalancePaise}
            target={w.availableBalancePaise + w.lockedBalancePaise}
            color={colors.lime} background={w.lockedBalancePaise ? colors.peach : '#40645A'} />
        )}
        <View style={ui.row}>
          <Text style={styles.metricLabel}>Locked in pacts</Text>
          <Text style={styles.locked}>{w ? formatRupees(w.lockedBalancePaise) : '—'}</Text>
        </View>
      </View>

      <View style={styles.demoCard}>
        <Text style={styles.demoTitle}>Add simulated funds</Text>
        <Text style={styles.demoBody}>
          Tap an amount to add demo funds.
        </Text>
        <View style={styles.btnRow}>
          {[50, 100, 500].map((amt) => (
            <TouchableOpacity
              key={amt}
              accessibilityRole="button"
              accessibilityState={{ disabled: topupMutation.isPending }}
              style={styles.demoBtn}
              disabled={topupMutation.isPending}
              onPress={() => topupMutation.mutate(amt)}
            >
              <Text style={styles.demoBtnText}>+₹{amt}</Text>
            </TouchableOpacity>
          ))}
        </View>
        {topupMutation.isPending ? (
          <ActivityIndicator color={colors.text} />
        ) : null}
        {notice ? <Text style={styles.noticeText}>{notice}</Text> : null}
      </View>

      <View style={ui.card}>
        <Text style={ui.heading}>All-time totals</Text>
        <View style={styles.totals}>
          <View style={styles.metricBox}>
            <Text style={ui.body}>Returned</Text>
            <Text style={styles.metricVal}>{w ? formatRupees(w.totalReturnedPaise) : '—'}</Text>
          </View>
          <View style={styles.metricBox}>
            <Text style={ui.body}>Forfeited</Text>
            <Text style={styles.metricVal}>{w ? formatRupees(w.totalForfeitedPaise) : '—'}</Text>
          </View>
          <View style={styles.metricBox}>
            <Text style={ui.body}>Charity</Text>
            <Text style={styles.metricVal}>{w ? formatRupees(w.totalCharityAllocatedPaise) : '—'}</Text>
          </View>
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>
          Transactions ({txQuery.data?.total ?? 0})
        </Text>
        {(txQuery.data?.items ?? []).length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>
              Your wallet activity will appear here.
            </Text>
          </View>
        ) : (
          (txQuery.data?.items ?? []).map((entry) => (
            <View key={entry.id} style={styles.txRow}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={styles.txType}>
                  {entry.entryType.replace(/_/g, ' ')}
                </Text>
                <Text style={styles.txDesc}>{entry.description}</Text>
                <Text style={styles.txDate}>
                  {formatDateTime(entry.createdAt)}
                </Text>
              </View>
              <Text style={styles.txAmount}>
                {formatRupees(entry.amountPaise)}
              </Text>
            </View>
          ))
        )}
      </View>
    </ScrollView>
  );
}

const useStyles = createThemedStyles(({ colors, ui }) => StyleSheet.create({
  container: ui.page,
  content: ui.content,
  summaryCard: ui.hero,
  bigBalance: { ...ui.value, fontSize: 46, color: colors.onHero, letterSpacing: -1.6 },
  subBalance: { color: colors.heroMuted, fontSize: 14, marginBottom: 10 },
  locked: { color: colors.peach, fontSize: 17, fontWeight: '700' },
  totals: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  metricBox: { flexBasis: 76, flexGrow: 1, gap: 4 },
  metricLabel: { color: colors.heroMuted, fontSize: 14 },
  metricVal: { ...ui.value, fontSize: 19 },
  demoCard: { ...ui.card, gap: 8 },
  demoTitle: ui.heading,
  demoBody: ui.body,
  btnRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  demoBtn: {
    minHeight: 48,
    minWidth: 48,
    maxWidth: '100%',
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 24,
    backgroundColor: colors.tint,
    justifyContent: 'center',
    alignItems: 'center',
  },
  demoBtnText: { color: colors.text, fontWeight: '800', fontSize: 14 },
  noticeText: { fontSize: 12, fontWeight: '600', color: colors.text },
  section: ui.card,
  sectionTitle: ui.heading,
  emptyCard: { paddingVertical: 12 },
  emptyText: ui.body,
  txRow: {
    paddingVertical: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  txType: {
    fontSize: 13,
    fontWeight: '800',
    color: colors.text,
    textTransform: 'capitalize',
  },
  txDesc: { fontSize: 12, color: colors.muted },
  txDate: { fontSize: 12, color: colors.muted, marginTop: 4 },
  txAmount: { maxWidth: '42%', textAlign: 'right', fontSize: 15, fontWeight: '900', color: colors.text },
}));
