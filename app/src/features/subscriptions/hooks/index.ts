import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { getRepositories } from '@/data';

import { invalidateFinancialQueries } from '../../invalidate';
import { SUBSCRIPTIONS_KEY } from '../queryKeys';
import type { CreateSubscriptionInput } from '../schemas';

export function useCreateSubscription() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateSubscriptionInput) => getRepositories().subscriptions.create(input),
    onSuccess: () => invalidateFinancialQueries(queryClient),
  });
}

export function useSubscriptions() {
  return useQuery({
    queryKey: SUBSCRIPTIONS_KEY,
    queryFn: () => getRepositories().subscriptions.list(),
  });
}

/** Marca una suscripción como pagada: avanza su próxima fecha de cobro (el gasto lo crea el formulario). */
export function useMarkSubscriptionPaid() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => getRepositories().subscriptions.markPaid(id),
    onSuccess: () => invalidateFinancialQueries(queryClient),
  });
}
