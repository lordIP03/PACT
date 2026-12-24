import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/AuthContext';
import { listCommitmentsApi } from '@/services/apiClient';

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

export function useRuns() {
  const { user, accessToken } = useAuth();
  return useQuery({
    queryKey: ['commitments', user?.id],
    queryFn: () => loadRuns(accessToken!),
    enabled: Boolean(accessToken),
  });
}
