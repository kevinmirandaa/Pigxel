/** Hash de contraseñas en el teléfono (expo-crypto): SHA-256 con sal, repetido. Solo React Native / Expo Go. */
import * as Crypto from 'expo-crypto';

import type { PasswordHasher } from './auth';

const ROUNDS = 1000;

export const expoPasswordHasher: PasswordHasher = {
  newSalt: () => Crypto.randomUUID(),
  async hash(password, salt) {
    let digest = `${salt}:${password}`;
    for (let i = 0; i < ROUNDS; i += 1) {
      digest = await Crypto.digestStringAsync(
        Crypto.CryptoDigestAlgorithm.SHA256,
        `${salt}:${digest}`,
      );
    }
    return digest;
  },
};
