import { z } from 'zod';

import { amountSchema, emojiSchema } from '@/lib/validators';

/** Agregar ingreso: monto, descripción, cuenta. Agregar gasto: además categoría. */
export const createTransactionSchema = z.object({
  type: z.enum(['income', 'expense']),
  amount: amountSchema,
  /** Opcional: vacío = la fila usa la categoría o "Ingreso"/"Gasto". */
  title: z.string().trim().max(60, 'Máximo 60 caracteres'),
  accountId: z.string().min(1, 'Elige una cuenta'),
  categoryId: z.string().nullable(),
  /** Emoji propio del movimiento (opcional; el formulario precarga uno aleatorio). */
  icon: emojiSchema.optional(),
});

export type CreateTransactionFormInput = z.infer<typeof createTransactionSchema>;
