/** Ids de cliente (UUID v4). Se crean en el teléfono para poder escribir sin internet y exportarlos sin choques. */
export function newId(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (c?.randomUUID) return c.randomUUID();
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const expoCrypto = require('expo-crypto') as { randomUUID: () => string };
    return expoCrypto.randomUUID();
  } catch {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
      const r = Math.floor(Math.random() * 16);
      return (ch === 'x' ? r : (r & 0x3) | 0x8).toString(16);
    });
  }
}

export const nowIso = (): string => new Date().toISOString();
