import type { User } from 'firebase/auth';
import { supabase } from './supabase';

/**
 * Sign-in for live mode (Supabase Auth shared across the KME suite). The name comes from the shared `profiles` table;
 * no profile row means no access. The app was written around a Firebase-style user, so this exposes the same few fields.
 */
export type LiveUser = User;

let current: LiveUser | null = null;
let ready = !supabase;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

async function load(session: { user: { id: string; email?: string } } | null): Promise<void> {
  if (!session || !supabase) {
    current = null;
  } else {
    const { data, error } = await supabase.from('profiles').select('name').eq('id', session.user.id).maybeSingle();
    current = error || !data
      ? null
      : ({ uid: session.user.id, displayName: String(data.name), email: session.user.email ?? '', emailVerified: true, photoURL: null } as unknown as LiveUser);
  }
  ready = true;
  emit();
}

if (supabase) {
  void supabase.auth.getSession().then(({ data }) => load(data.session));
  // Never await Supabase calls inside this callback (it can deadlock the client); defer instead.
  supabase.auth.onAuthStateChange((_e, session) => {
    setTimeout(() => void load(session), 0);
  });
}

export const getLiveUser = () => current;
export const isLiveReady = () => ready;
export const onLiveChange = (l: () => void): (() => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

/** Returns null on success, or a message to show. */
export async function signInLive(email: string, password: string): Promise<string | null> {
  if (!supabase) return 'Supabase is not configured.';
  const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
  if (error) return 'Wrong email or password, or your account has no access yet.';
  for (let i = 0; i < 40 && !current; i++) await new Promise((r) => setTimeout(r, 100));
  if (!current) {
    await supabase.auth.signOut();
    return 'Wrong email or password, or your account has no access yet.';
  }
  return null;
}

export async function resetPasswordLive(email: string): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim());
  if (error) throw new Error(error.message);
}

export async function signOutLive(): Promise<void> {
  if (supabase) await supabase.auth.signOut();
}
