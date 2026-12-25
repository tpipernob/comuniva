import { KidsActorAccessDtoSchema } from '@comuniva/shared';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/auth-context';

export const KIDS_ACCESS_QUERY_KEY = ['kids', 'access'] as const;

export function useKidsAccessQuery(enabled = true) {
  const { apiClient } = useAuth();
  return useQuery({
    queryKey: KIDS_ACCESS_QUERY_KEY,
    queryFn: () => apiClient.get('/kids/me/access', KidsActorAccessDtoSchema),
    staleTime: 5 * 60_000,
    enabled,
  });
}
