import { z } from 'zod';

import { amountSchema, emojiSchema, nameSchema } from '@/lib/validators';

export const createSubscriptionSchema = z.object({
  name: nameSchema,
  icon: emojiSchema,
  cost: amountSchema,
  status: z.enum(['active', 'inactive']),
  plan: z.enum(['weekly', 'monthly', 'yearly']),
  /** Fecha del primer cobro "AAAA-MM-DD" (opcional; sin ella el repositorio usa hoy + un periodo). */
  firstChargeAt: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha no válida')
    .optional(),
});

export type CreateSubscriptionInput = z.infer<typeof createSubscriptionSchema>;
