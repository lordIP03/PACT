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
import { COLORS, formatDateTime, formatRupees } from '@/constants/theme';

export default function WalletScreen() {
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
        <RefreshControl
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
        <Text style={styles.eyebrow}>SIMULATED WALLET LEDGER</Text>
        <Text style={styles.bigBalance}>
          {w ? formatRupees(w.availableBalancePaise) : '—'}
        </Text>
        <Text style={styles.subBalance}>Available virtual balance (not real money)</Text>

        <View style={styles.grid}>
          <View style={styles.metricBox}>
            <Text style={styles.metricLabel}>Locked</Text>
            <Text style={styles.metricVal}>
              {w ? formatRupees(w.lockedBalancePaise) : '—'}
            </Text>
          </View>
          <View style={styles.metricBox}>
            <Text style={styles.metricLabel}>Returned</Text>
            <Text style={styles.metricVal}>
              {w ? formatRupees(w.totalReturnedPaise) : '—'}
            </Text>
          </View>
          <View style={styles.metricBox}>
            <Text style={styles.metricLabel}>Forfeited</Text>
            <Text style={styles.metricVal}>
              {w ? formatRupees(w.totalForfeitedPaise) : '—'}
            </Text>
          </View>
          <View style={styles.metricBox}>
            <Text style={styles.metricLabel}>Charity Alloc.</Text>
            <Text style={styles.metricVal}>
              {w ? formatRupees(w.totalCharityAllocatedPaise) : '—'}
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.demoCard}>
        <Text style={styles.demoTitle}>[DEMO] Add Simulated Funds</Text>
        <Text style={styles.demoBody}>
          Prototype testing only — no real deposits or payment rails.
        </Text>
        <View style={styles.btnRow}>
          {[50, 100, 500].map((amt) => (
            <TouchableOpacity
              key={amt}
              style={styles.demoBtn}
              disabled={topupMutation.isPending}
              onPress={() => topupMutation.mutate(amt)}
            >
              <Text style={styles.demoBtnText}>+₹{amt}</Text>
            </TouchableOpacity>
          ))}
        </View>
        {topupMutation.isPending ? (
          <ActivityIndicator color={COLORS.forest} />
        ) : null}
        {notice ? <Text style={styles.noticeText}>{notice}</Text> : null}
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>
          Transaction Ledger ({txQuery.data?.total ?? 0})
        </Text>
        {(txQuery.data?.items ?? []).length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>
              No ledger entries yet. Add simulated demo funds above to start.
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

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.ivory },
  content: { padding: 20, gap: 18, paddingBottom: 40 },
  summaryCard: {
    backgroundColor: COLORS.forest,
    borderRadius: 16,
    padding: 20,
    gap: 8,
  },
  eyebrow: {
    color: COLORS.amber,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.1,
  },
  bigBalance: { color: COLORS.ivory, fontSize: 36, fontWeight: '900' },
  subBalance: { color: COLORS.ivoryMuted, fontSize: 12, marginBottom: 8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  metricBox: {
    width: '47%',
    backgroundColor: 'rgba(242, 235, 221, 0.1)',
    borderRadius: 10,
    padding: 10,
  },
  metricLabel: { color: COLORS.ivoryMuted, fontSize: 11 },
  metricVal: { color: COLORS.ivory, fontSize: 16, fontWeight: '800', marginTop: 2 },
  demoCard: {
    backgroundColor: COLORS.white,
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 10,
  },
  demoTitle: { fontSize: 15, fontWeight: '800', color: COLORS.forest },
  demoBody: { fontSize: 13, color: COLORS.forestMuted },
  btnRow: { flexDirection: 'row', gap: 10 },
  demoBtn: {
    flex: 1,
    backgroundColor: COLORS.amber,
    paddingVertical: 11,
    borderRadius: 10,
    alignItems: 'center',
  },
  demoBtnText: { color: COLORS.white, fontWeight: '800', fontSize: 14 },
  noticeText: { fontSize: 12, fontWeight: '600', color: COLORS.forest },
  section: { gap: 10 },
  sectionTitle: { fontSize: 17, fontWeight: '800', color: COLORS.forest },
  emptyCard: {
    backgroundColor: COLORS.white,
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  emptyText: { fontSize: 13, color: COLORS.forestMuted },
  txRow: {
    backgroundColor: COLORS.white,
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  txType: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.forest,
    textTransform: 'capitalize',
  },
  txDesc: { fontSize: 12, color: COLORS.forestMuted },
  txDate: { fontSize: 11, color: COLORS.forestMuted, opacity: 0.7 },
  txAmount: { fontSize: 15, fontWeight: '900', color: COLORS.forest },
});
