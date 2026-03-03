import { getSupabase } from './client.js';

/**
 * Sign in anonymously. Returns the user object.
 * Subsequent calls return the existing session.
 */
export async function signInAnonymously() {
  const supabase = getSupabase();

  // If already signed in, return existing user
  const { data: { session } } = await supabase.auth.getSession();
  if (session?.user) return session.user;

  const { data, error } = await supabase.auth.signInAnonymously();
  if (error) throw error;
  return data.user;
}

export async function getCurrentUser() {
  const supabase = getSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  return user;
}
