import { ensureAuth } from './api.js';

/**
 * Sign in anonymously. Returns the user object ({ id }).
 * Subsequent calls (and page reloads) reuse the stored identity.
 */
export async function signInAnonymously() {
  const { id } = await ensureAuth();
  return { id };
}

export async function getCurrentUser() {
  const { id } = await ensureAuth();
  return { id };
}
