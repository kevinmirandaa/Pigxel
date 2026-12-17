import { z } from 'zod';

const schema = z.object({
  // `local` (datos en el teléfono) es la app real; `mock` son datos de ejemplo para desarrollo. Cualquier otro
  // valor (p. ej. un .env viejo) cae en `local`.
  dataSource: z.enum(['local', 'mock']).catch('local'),
  mockSignedIn: z.boolean().default(false),
  supportEmail: z.string().email().optional(),
});

/** Expo solo inlinea `process.env.EXPO_PUBLIC_*` si se referencian literalmente. */
const raw = {
  dataSource: process.env.EXPO_PUBLIC_DATA_SOURCE || undefined,
  mockSignedIn: process.env.EXPO_PUBLIC_MOCK_SIGNED_IN === 'true',
  supportEmail: process.env.EXPO_PUBLIC_SUPPORT_EMAIL || undefined,
};

const parsed = schema.safeParse(raw);
if (!parsed.success) {
  throw new Error(
    `Configuración de entorno inválida:\n${parsed.error.issues
      .map((i) => `- ${i.path.join('.')}: ${i.message}`)
      .join('\n')}\nRevisa tu archivo .env (ver .env.example).`,
  );
}

export const env = parsed.data;
export type DataSource = typeof env.dataSource;
