import { useCallback, useEffect, useState } from 'react';
import { Alert, AppState } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/AuthContext';
import { getLocalActiveSession } from '@/storage/gpsDatabase';
import { cancelCommitmentApi, getWalletApi, listCommitmentsApi } from '@/services/apiClient';
import { groupRuns } from './runs';

async function loadRuns(token: string) {
  const first = await listCommitmentsApi(token, 1, 100);
  const runs = new Map(first.items.map(item => [item.id, item]));
  for (let page = 2; (page - 1) * first.pageSize < first.total; page++) {
    const result = await listCommitmentsApi(token, page, first.pageSize);
    if (!result.items.length) break;
    for (const item of result.items) runs.set(item.id, item);
  }
  return Array.from(runs.values());
}

export function useDashboard() {
  const { user, accessToken } = useAuth();
  const client = useQueryClient();
  const [now, setNow] = useState(Date.now);
  const [focused, setFocused] = useState(false);
  const [localId, setLocalId] = useState<string | null>(null);
  const wallet = useQuery({
    queryKey: ['wallet'],
    queryFn: () => getWalletApi(accessToken!),
    enabled: Boolean(accessToken),
  });
  const runs = useQuery({
    queryKey: ['commitments', user?.id],
    queryFn: () => loadRuns(accessToken!),
    enabled: Boolean(accessToken),
  });
  const refresh = useCallback(async () => {
    if (!accessToken) return;
    await Promise.all(['wallet', 'commitments'].map(key =>
      client.invalidateQueries({ queryKey: [key] }),
    ));
  }, [accessToken, client]);

  useFocusEffect(useCallback(() => {
    let mounted = true;
    function resume() {
      setNow(Date.now());
      setFocused(true);
      void refresh();
      void getLocalActiveSession().then(session => {
        if (mounted) setLocalId(session?.commitmentId ?? null);
      }).catch(() => { if (mounted) setLocalId(null); });
    }
    resume();
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') resume();
      else setFocused(false);
    });
    return () => {
      mounted = false;
      subscription.remove();
      setFocused(false);
    };
  }, [refresh]));

  const groups = groupRuns(runs.data ?? [], now);
  useEffect(() => {
    if (!focused) return;
    // Wake at the next start or expiry, and at least once a minute for the date.
    let delay = 60000;
    for (const run of runs.data ?? []) {
      for (const at of [Date.parse(run.scheduledStartAt), Date.parse(run.latestStartAt) + 1]) {
        if (at > now) delay = Math.min(delay, at - Date.now());
      }
    }
    const timer = setTimeout(() => setNow(Date.now()), Math.max(1, delay));
    return () => clearTimeout(timer);
  }, [focused, runs.data, now]);

  useEffect(() => {
    if (!focused || !groups.settling) return;
    const timer = setInterval(() => void refresh(), 30000);
    return () => clearInterval(timer);
  }, [focused, groups.settling, refresh]);

  const cancel = useMutation({
    mutationFn: (id: string) => cancelCommitmentApi(accessToken!, id),
    onSuccess: async () => {
      void client.invalidateQueries({ queryKey: ['wallet-transactions'] });
      await refresh();
    },
    onError: (error) => Alert.alert('Could not cancel pact', error.message),
  });

  return { user, now, wallet, runs, refresh, cancel, localId, ...groups };
}
