import { env } from '@/core/config/env';

import { createLocalRuntimeRepositories } from './local/runtime';
import { createMockRepositories } from './mock';
import type { Repositories } from './repositories';

export * from './models';
export type * from './repositories';

let repositories: Repositories | null = null;

/** Único punto de acceso a datos para las features (SQLite en el teléfono, o mock en desarrollo). */
export function getRepositories(): Repositories {
  if (!repositories) {
    repositories =
      env.dataSource === 'local' ? createLocalRuntimeRepositories() : createMockRepositories();
  }
  return repositories;
}
