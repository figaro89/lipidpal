import 'react-native-url-polyfill/auto';
import { createClient, type Session } from '@supabase/supabase-js';
import { makeRedirectUri } from 'expo-auth-session';
import * as SecureStore from 'expo-secure-store';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { API_URL } from './config';
import { t } from './i18n';

// Sign-in goes through Supabase. These two values are public by design (the key is the "publishable"/anon key).
const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const SUPABASE_KEY = process.env.EXPO_PUBLIC_SUPABASE_KEY ?? '';
export const authConfigured = Boolean(SUPABASE_URL && SUPABASE_KEY);

WebBrowser.maybeCompleteAuthSession(); // needed on web only

// The keystore holds small values; a session can be larger, so it is split into chunks.
const CHUNK = 1800;
const keystore = {
  async getItem(key: string) {
    const count = Number(await SecureStore.getItemAsync(`${key}.n`));
    if (!count) return null;
    const parts = await Promise.all(Array.from({ length: count }, (_, i) => SecureStore.getItemAsync(`${key}.${i}`)));
    return parts.some((part) => part === null) ? null : parts.join('');
  },
  async setItem(key: string, value: string) {
    const previous = Number(await SecureStore.getItemAsync(`${key}.n`)) || 0;
    const parts = value.match(new RegExp(`[\\s\\S]{1,${CHUNK}}`, 'g')) ?? [''];
    for (const [i, part] of parts.entries()) await SecureStore.setItemAsync(`${key}.${i}`, part);
    await SecureStore.setItemAsync(`${key}.n`, String(parts.length));
    for (let i = parts.length; i < previous; i++) await SecureStore.deleteItemAsync(`${key}.${i}`);
  },
  async removeItem(key: string) {
    const count = Number(await SecureStore.getItemAsync(`${key}.n`)) || 0;
    for (let i = 0; i < count; i++) await SecureStore.deleteItemAsync(`${key}.${i}`);
    await SecureStore.deleteItemAsync(`${key}.n`);
  },
};

export const supabase = createClient(SUPABASE_URL || 'https://not-configured.supabase.co', SUPABASE_KEY || 'not-configured', {
  auth: {
    storage: Platform.OS === 'web' ? undefined : keystore,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: Platform.OS === 'web',
  },
});

// Refresh the session only while the app is in the foreground.
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') void supabase.auth.startAutoRefresh();
    else void supabase.auth.stopAutoRefresh();
  });
}

/** The current session: undefined while loading, null when signed out. */
export function useSession() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session), () => setSession(null));
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);
  return session;
}

export async function accessToken(): Promise<string | undefined> {
  return (await supabase.auth.getSession()).data.session?.access_token;
}

const friendly = (message: string) => {
  if (/rate limit|security purposes|only request this after/i.test(message)) return t.login.tooMany;
  if (/expired|invalid/i.test(message)) return t.login.badCode;
  if (/provider is not enabled/i.test(message)) return t.login.providerOff;
  return message;
};

/** Parameters from both the query and the #fragment of a redirect URL (Supabase uses either). */
function redirectParams(url: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of [url.split('#')[0]?.split('?')[1], url.split('#')[1]])
    if (part) for (const [k, v] of new URLSearchParams(part)) out[k] = v;
  return out;
}

/** True for a URL that carries a sign-in result (email link or browser redirect). */
export const isAuthRedirect = (url: string) => /[#?&](access_token|code|error|error_code)=/.test(url);

export async function sessionFromUrl(url: string) {
  const params = redirectParams(url);
  if (params.error || params.error_code) throw new Error(params.error_description ?? params.error ?? params.error_code);
  if (params.code) {
    const { error } = await supabase.auth.exchangeCodeForSession(params.code);
    if (error) throw error;
    return;
  }
  if (!params.access_token || !params.refresh_token) throw new Error(t.login.notCompleted);
  const { error } = await supabase.auth.setSession({ access_token: params.access_token, refresh_token: params.refresh_token });
  if (error) throw error;
}

/** The server page that hands a sign-in result back to this app (see server/src/auth-callback.ts). */
const callbackUrl = (appUrl: string) => `${API_URL}/auth/callback?to=${encodeURIComponent(appUrl)}`;

/** Google or Apple, through the system browser. Returns false if the person closed the browser. */
export async function signInWith(provider: 'google' | 'apple'): Promise<boolean> {
  // Like the email link, the provider returns to the server's HTTPS page, which reopens the app;
  // the in-app browser closes as soon as the app address comes back.
  const appUrl = makeRedirectUri();
  const redirectTo = callbackUrl(appUrl);
  const { data, error } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo, skipBrowserRedirect: true } });
  if (error) throw new Error(friendly(error.message));
  const result = await WebBrowser.openAuthSessionAsync(data.url, appUrl);
  if (result.type !== 'success') return false;
  try {
    await sessionFromUrl(result.url);
  } catch (e) {
    throw new Error(friendly((e as Error).message));
  }
  return true;
}

/**
 * Email sign-in with a one-tap link: no password to remember, and new addresses get an account.
 * The link lands on the server's /auth/callback page (HTTPS), which reopens this app (lipidpal://,
 * or exp:// in Expo Go) with the session. Android browsers often stay blank on a direct redirect to
 * an app scheme. That page's address must be allowed in Supabase → Authentication → URL Configuration.
 */
export async function sendEmailLink(email: string) {
  const emailRedirectTo = callbackUrl(makeRedirectUri());
  const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: true, emailRedirectTo } });
  if (error) throw new Error(friendly(error.message));
}

/** Completes sign-in from an email link that opened the app. */
export async function completeFromLink(url: string) {
  try {
    await sessionFromUrl(url);
  } catch (e) {
    throw new Error(friendly((e as Error).message));
  }
}

export async function signOut() {
  await supabase.auth.signOut();
}
