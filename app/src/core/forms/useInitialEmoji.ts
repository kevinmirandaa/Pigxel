import { useState } from 'react';

import { pickRandomEmoji, type EmojiKind } from '@/lib/randomEmoji';

const lastByKind: Partial<Record<EmojiKind, string>> = {};

/**
 * Emoji aleatorio inicial de un formulario: se sortea UNA vez al abrirlo (estable mientras el formulario
 * existe) y evita repetir el último que se mostró para ese tipo. Lo que elija el usuario tiene prioridad
 * porque vive en el valor del campo, no aquí.
 */
export function useInitialEmoji(kind: EmojiKind): string {
  const [emoji] = useState(() => {
    const picked = pickRandomEmoji(kind, undefined, lastByKind[kind]);
    lastByKind[kind] = picked;
    return picked;
  });
  return emoji;
}
