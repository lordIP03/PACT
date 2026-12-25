import { useCallback, useMemo, useState } from 'react';
import { Alert, AppState } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/AuthContext';
import { getLocalActiveSession } from '@/storage/gpsDatabase';
import { cancelCommitmentApi, getWalletApi } from '@/services/apiClient';
import { groupRuns, nextDashboardTick } from './runs';
import { useRuns } from './useRuns';

// Stop side effects on blur without changing the outgoing screen's render state.
function useVisibleEffect(start: () => () => void) {
  useFocusEffect(useCallback(() => {
    let stop: (() => void) | undefined;
    function update(active: boolean) {
      if (active) stop ??= start();
      else {
        stop?.();
        stop = undefined;
      }
    }
    update(AppState.currentState == null || AppState.currentState === 'active');
    const listener = AppState.addEventListener('change', state => update(state === 'active'));
    return () => {
      listener.remove();
      stop?.();
    };
  }, [start]));
}

export function useDashboard() {
  const { user, accessToken } = useAuth();
  const client = useQueryClient();
  const [clock, setClock] = useState(Date.now);
  const [localId, setLocalId] = useState<string | null>(null);
  const wallet = useQuery({
    queryKey: ['wallet'],
    queryFn: () => getWalletApi(accessToken!),
    enabled: Boolean(accessToken),
  });
  const runs = useRuns();
  const now = Math.max(clock, runs.dataUpdatedAt);
  const { groups, nextTick } = useMemo(() => ({
    groups: groupRuns(runs.data ?? [], now),
    nextTick: nextDashboardTick(runs.data ?? [], now),
  }), [runs.data, now]);
  const refresh = useCallback(async () => {
    if (!accessToken) return;
    await Promise.all(['wallet', 'commitments'].map(key =>
      client.invalidateQueries({ queryKey: [key] }),
    ));
  }, [accessToken, client]);

  useVisibleEffect(useCallback(() => {
    let mounted = true;
    if (accessToken) {
      for (const key of ['wallet', 'commitments']) {
        void client.refetchQueries({ queryKey: [key], type: 'active', stale: true }, { cancelRefetch: false });
      }
    }
    void getLocalActiveSession().then(session => {
      if (mounted) setLocalId(session?.commitmentId ?? null);
    }).catch(() => { if (mounted) setLocalId(null); });
    return () => { mounted = false; };
  }, [accessToken, client]));

  useVisibleEffect(useCallback(() => {
    let timer: ReturnType<typeof setTimeout>;
    function tick() {
      const time = Date.now();
      if (time >= nextTick) setClock(time);
      else timer = setTimeout(tick, nextTick - time);
    }
    tick();
    return () => clearTimeout(timer);
  }, [nextTick]));

  useVisibleEffect(useCallback(() => {
    const timer = groups.settling ? setInterval(() => void refresh(), 30000) : undefined;
    return () => clearInterval(timer);
  }, [groups.settling, refresh]));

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
