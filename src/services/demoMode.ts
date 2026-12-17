import type { User } from 'firebase/auth';

let demo = false;

export const DEMO_UID = 'demo-user';

export const isDemo = () => demo;
export const setDemo = (value: boolean) => {
  demo = value;
};

/** Minimal stand-in for a Firebase User, used only in demo mode (no network, no sign-in). */
export const demoUser = {
  uid: DEMO_UID,
  displayName: 'Demo User',
  email: 'demo@kme.app',
  emailVerified: true,
  photoURL: null,
} as unknown as User;
