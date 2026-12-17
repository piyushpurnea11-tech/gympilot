import type { Request, Response, NextFunction } from 'express';
import { eq } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { verifySessionToken } from '../lib/auth-crypto.ts';
import { db } from '../db/index.ts';
import { users } from '../db/schema.ts';

export type UserRole = 'SUPER_ADMIN' | 'GYM_OWNER' | 'TRAINER';

export interface AuthenticatedUser {
  id: number;
  uid: string;
  email: string;
  name: string;
  role: UserRole;
  gymId: number | null;
  status: string;
}

export interface AuthRequest extends Request {
  authUser?: AuthenticatedUser;
}

function parseCookieHeader(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    result[k] = decodeURIComponent(v);
  }
  return result;
}

export const SESSION_COOKIE_NAME = 'pr_creations_session';

export function setSessionCookie(req: Request, res: Response, token: string): void {
  const isHttps =
    req.secure || req.headers['x-forwarded-proto'] === 'https';
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: isHttps,
    sameSite: isHttps ? 'none' : 'lax',
    partitioned: isHttps,
    maxAge: 1000 * 60 * 60 * 24 * 7,
    path: '/',
  });
}

export function clearSessionCookie(req: Request, res: Response): void {
  const isHttps =
    req.secure || req.headers['x-forwarded-proto'] === 'https';
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    secure: isHttps,
    sameSite: isHttps ? 'none' : 'lax',
    partitioned: isHttps,
    path: '/',
  });
}

async function resolveAuthenticatedUser(req: AuthRequest): Promise<{
  user: AuthenticatedUser | null;
  errorStatus?: number;
  errorMessage?: string;
}> {
  const authHeader = req.headers.authorization;
  const cookies = parseCookieHeader(req.headers.cookie);
  const cookieToken = cookies[SESSION_COOKIE_NAME];

  const isMutation = !['GET', 'HEAD', 'OPTIONS'].includes(req.method.toUpperCase());
  const hasBearer = Boolean(authHeader && authHeader.startsWith('Bearer '));
  if (!hasBearer && cookieToken && isMutation) {
    const xRequested = req.headers['x-requested-with'];
    const origin = req.headers.origin;
    const host = (req.headers['x-forwarded-host'] as string) || req.headers.host;
    const originMatches =
      typeof origin === 'string' &&
      typeof host === 'string' &&
      (() => {
        try {
          return new URL(origin).host === host;
        } catch {
          return false;
        }
      })();
    if (xRequested !== 'XMLHttpRequest' && !originMatches) {
      return { user: null, errorStatus: 403, errorMessage: 'Forbidden: CSRF verification failed' };
    }
  }

  let resolvedUser: AuthenticatedUser | null = null;

  if (hasBearer) {
    const token = authHeader!.slice('Bearer '.length).trim();
    if (!token) {
      return { user: null, errorStatus: 401, errorMessage: 'Unauthorized: Empty token' };
    }

    // 1. Check custom signed session token first
    const customSession = verifySessionToken(token);
    if (customSession) {
      const [dbUser] = await db
        .select()
        .from(users)
        .where(eq(users.id, customSession.userId))
        .limit(1);
      if (dbUser && dbUser.status === 'active') {
        resolvedUser = {
          id: dbUser.id,
          uid: dbUser.uid,
          email: dbUser.email,
          name: dbUser.name,
          role: dbUser.role as UserRole,
          gymId: dbUser.gymId,
          status: dbUser.status,
        };
      }
    } else {
      // 2. Verify Firebase ID token
      try {
        const decoded = await adminAuth.verifyIdToken(token);
        const email = (decoded.email ?? '').toLowerCase();
        const [existingByUid] = await db
          .select()
          .from(users)
          .where(eq(users.uid, decoded.uid))
          .limit(1);
        let dbUser = existingByUid;
        if (!dbUser && email) {
          const [existingByEmail] = await db
            .select()
            .from(users)
            .where(eq(users.email, email))
            .limit(1);
          if (existingByEmail) {
            const updated = await db
              .update(users)
              .set({ uid: decoded.uid, lastLoginAt: new Date(), updatedAt: new Date() })
              .where(eq(users.id, existingByEmail.id))
              .returning();
            dbUser = updated[0];
          }
        }
        if (!dbUser) {
          const superAdmins = await db
            .select()
            .from(users)
            .where(eq(users.role, 'SUPER_ADMIN'))
            .limit(1);
          const isDesignatedSuperAdminEmail =
            email === 'piyushpurnea15@gmail.com' || email === 'piyushpurnea11@gmail.com';
          if (superAdmins.length === 0 || isDesignatedSuperAdminEmail) {
            const inserted = await db
              .insert(users)
              .values({
                uid: decoded.uid,
                email: email || `${decoded.uid}@firebase.local`,
                name: decoded.name || 'PR CREATIONS Admin',
                role: 'SUPER_ADMIN',
                gymId: null,
                status: 'active',
                lastLoginAt: new Date(),
              })
              .onConflictDoUpdate({
                target: users.uid,
                set: { lastLoginAt: new Date(), updatedAt: new Date() },
              })
              .returning();
            dbUser = inserted[0];
          } else {
            return {
              user: null,
              errorStatus: 403,
              errorMessage: 'Your Google account is not registered as a gym owner, trainer, or agency admin.',
            };
          }
        }
        if (dbUser && dbUser.status === 'active') {
          resolvedUser = {
            id: dbUser.id,
            uid: dbUser.uid,
            email: dbUser.email,
            name: dbUser.name,
            role: dbUser.role as UserRole,
            gymId: dbUser.gymId,
            status: dbUser.status,
          };
        }
      } catch (err) {
        console.error('Token verification failed:', err);
        return { user: null, errorStatus: 401, errorMessage: 'Unauthorized: Invalid token' };
      }
    }
  } else if (cookieToken) {
    const customSession = verifySessionToken(cookieToken);
    if (customSession) {
      const [dbUser] = await db
        .select()
        .from(users)
        .where(eq(users.id, customSession.userId))
        .limit(1);
      if (dbUser && dbUser.status === 'active') {
        resolvedUser = {
          id: dbUser.id,
          uid: dbUser.uid,
          email: dbUser.email,
          name: dbUser.name,
          role: dbUser.role as UserRole,
          gymId: dbUser.gymId,
          status: dbUser.status,
        };
      }
    }
  }

  return { user: resolvedUser };
}

export const optionalAuth = async (
  req: AuthRequest,
  _res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const { user } = await resolveAuthenticatedUser(req);
    if (user) req.authUser = user;
  } catch {
    // ignore unauthenticated state
  }
  next();
};

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const { user, errorStatus, errorMessage } = await resolveAuthenticatedUser(req);
  if (!user) {
    res.status(errorStatus ?? 401).json({ error: errorMessage ?? 'Unauthorized: Authentication required' });
    return;
  }

  req.authUser = user;
  next();
};

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    if (!allowedRoles.includes(req.authUser.role)) {
      res.status(403).json({ error: 'Forbidden: Insufficient role permissions' });
      return;
    }
    next();
  };
}

export function resolveGymScope(req: AuthRequest, requestedGymId?: number | null): number | null {
  const user = req.authUser;
  if (!user) return null;
  if (user.role === 'SUPER_ADMIN') {
    return requestedGymId ?? null;
  }
  if (!user.gymId) return null;
  if (requestedGymId && requestedGymId !== user.gymId) {
    throw new Error('FORBIDDEN_TENANT_ACCESS');
  }
  return user.gymId;
}
