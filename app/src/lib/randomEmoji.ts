/**
 * Emoji aleatorio precargado en los formularios de creación. Sin dependencias de React Native.
 * Todos los emojis de las listas pasan `validateEmoji` (lo comprueba una prueba unitaria).
 */
export type EmojiKind = 'account' | 'category' | 'subscription' | 'goal' | 'income' | 'expense';

export const EMOJI_CHOICES: Record<EmojiKind, readonly string[]> = {
  account: ['💵', '💳', '🏦', '👛', '🪙', '💰', '🐷', '🏧'],
  category: ['🛒', '🍔', '🚗', '🎁', '📚', '🏠', '💊', '🎬'],
  subscription: ['📺', '🎵', '☁️', '🎮', '📰', '🎧', '📱', '🎬'],
  goal: ['🎯', '✈️', '🏠', '🚲', '💻', '🎓', '🚗', '🏖️'],
  income: ['💰', '💵', '🤑', '💼', '🎁', '📈', '🏦', '💳'],
  expense: ['💸', '🛍️', '🍽️', '☕', '⛽', '🧾', '🛒', '🎟️'],
};

/** Generador determinista (mulberry32): mismo `seed` → misma secuencia. */
function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Sortea un emoji de la lista del tipo. Con `seed` el resultado es siempre el mismo (pruebas); `avoid` evita
 * repetir el último usado cuando hay más de una opción.
 */
export function pickRandomEmoji(kind: EmojiKind, seed?: number, avoid?: string | null): string {
  const random = seed === undefined ? Math.random : seededRandom(seed);
  const pool = EMOJI_CHOICES[kind].filter((e) => e !== avoid);
  const list = pool.length > 0 ? pool : EMOJI_CHOICES[kind];
  return list[Math.floor(random() * list.length)] as string;
}
