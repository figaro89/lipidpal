import { timingSafeEqual } from 'node:crypto';
import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose';
import { UUID } from './db.ts';

export interface Identity {
  userId: string;
  email?: string;
  /** jwt: a Supabase user. token/cookie: the owner of a personal install. */
  via: 'jwt' | 'token' | 'cookie';
}

export interface AuthOptions {
  /** Supabase project URL, e.g. https://abcd.supabase.co. Enables sign-in for everyone. */
  supabaseUrl?: string;
  /** Verification keys; tests pass a local key set instead of fetching Supabase's. */
  keys?: JWTVerifyGetKey;
  /** Personal install: a fixed secret that maps to ownerUserId. */
  ownerToken?: string;
  ownerUserId: string;
}

export const DEFAULT_OWNER_ID = '00000000-0000-4000-8000-000000000001';

export function sameSecret(a: string | undefined, b: string | undefined): boolean {
  if (!a || !b) return false;
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** Who is calling. The user id comes only from a verified token, never from the request body or the model. */
export function createAuth(opts: AuthOptions) {
  if (!UUID.test(opts.ownerUserId)) throw new Error('OWNER_USER_ID must be a UUID');
  const base = opts.supabaseUrl?.replace(/\/+$/, '');
  const issuer = base ? `${base}/auth/v1` : undefined;
  const keys = opts.keys ?? (base ? createRemoteJWKSet(new URL(`${base}/auth/v1/.well-known/jwks.json`)) : undefined);

  async function fromJwt(token: string): Promise<Identity | undefined> {
    if (!keys || !issuer) return undefined;
    try {
      const { payload } = await jwtVerify(token, keys, { issuer, audience: 'authenticated', algorithms: ['ES256', 'RS256'] });
      if (typeof payload.sub !== 'string' || !UUID.test(payload.sub)) return undefined;
      // Supabase marks a session that is still waiting for a second factor or similar as a non-authenticated role.
      if (payload.role !== 'authenticated') return undefined;
      return { userId: payload.sub.toLowerCase(), email: typeof payload.email === 'string' ? payload.email : undefined, via: 'jwt' };
    } catch {
      return undefined;
    }
  }

  return {
    signUpEnabled: Boolean(keys && issuer),
    ownerEnabled: Boolean(opts.ownerToken),
    async identify(bearer: string | undefined, cookie: string | undefined): Promise<Identity | undefined> {
      if (bearer && sameSecret(bearer, opts.ownerToken)) return { userId: opts.ownerUserId, via: 'token' };
      if (bearer) return fromJwt(bearer);
      if (cookie && sameSecret(cookie, opts.ownerToken)) return { userId: opts.ownerUserId, via: 'cookie' };
      return undefined;
    },
    isOwnerLink: (token: string | undefined) => sameSecret(token, opts.ownerToken),
  };
}

export type Auth = ReturnType<typeof createAuth>;

/** Deletes the sign-in account on Supabase. Needs the service role key, which stays on the server. */
export function supabaseAccountDeleter(supabaseUrl: string, serviceRoleKey: string, fetchImpl: typeof fetch = fetch) {
  const base = supabaseUrl.replace(/\/+$/, '');
  return async (userId: string) => {
    const res = await fetchImpl(`${base}/auth/v1/admin/users/${userId}`, {
      method: 'DELETE',
      headers: { apikey: serviceRoleKey, authorization: `Bearer ${serviceRoleKey}` },
      signal: AbortSignal.timeout(15_000),
    });
    // 404: already gone, which is what we wanted.
    if (!res.ok && res.status !== 404) throw new Error(`Supabase returned ${res.status}`);
  };
}
