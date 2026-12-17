import { Router } from 'express';
import { eq } from 'drizzle-orm';
import crypto from 'node:crypto';
import { db } from '../../db/index.ts';
import { gyms, users } from '../../db/schema.ts';
import { hashPassword, signSessionToken, verifyPassword } from '../../lib/auth-crypto.ts';
import {
  clearSessionCookie,
  optionalAuth,
  requireAuth,
  setSessionCookie,
  type AuthRequest,
} from '../../middleware/auth.ts';
import { ensureStarterGymProvisioned } from '../seedService.ts';
import { logActivity } from '../helpers.ts';

export const authRouter = Router();

authRouter.get('/status', async (_req, res) => {
  try {
    const admins = await db
      .select({ id: users.id, passwordHash: users.passwordHash })
      .from(users)
      .where(eq(users.role, 'SUPER_ADMIN'));
    const hasClaimedAdmin = admins.some((a) => Boolean(a.passwordHash));
    const envPasscodeConfigured = Boolean(process.env['AGENCY_ADMIN_PASSCODE']?.trim());
    res.json({ hasClaimedAdmin, envPasscodeConfigured });
  } catch (err) {
    console.error('Auth status error:', err);
    res.status(500).json({ error: 'Unable to check authentication status' });
  }
});

authRouter.post('/bootstrap', async (req, res) => {
  try {
    const { name, email, password } = req.body as {
      name?: string;
      email?: string;
      password?: string;
    };

    const envPasscode = process.env['AGENCY_ADMIN_PASSCODE']?.trim();
    const admins = await db.select().from(users).where(eq(users.role, 'SUPER_ADMIN'));
    const alreadyClaimed = admins.some((a) => Boolean(a.passwordHash));

    if (alreadyClaimed && !envPasscode) {
      res.status(403).json({
        error: 'PR CREATIONS Super Admin account is already claimed. Please sign in normally.',
      });
      return;
    }

    if (!email || !email.includes('@')) {
      res.status(400).json({ error: 'A valid email address is required.' });
      return;
    }
    if (!password || password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }
    if (envPasscode && password !== envPasscode) {
      res.status(401).json({ error: 'Invalid agency passcode.' });
      return;
    }

    const cleanEmail = email.trim().toLowerCase();
    const cleanName = (name || 'PR CREATIONS Admin').trim();
    const passwordHash = hashPassword(password);

    const [existing] = await db.select().from(users).where(eq(users.email, cleanEmail)).limit(1);
    let adminUser;
    if (existing) {
      const updated = await db
        .update(users)
        .set({
          name: cleanName,
          role: 'SUPER_ADMIN',
          gymId: null,
          passwordHash,
          status: 'active',
          lastLoginAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(users.id, existing.id))
        .returning();
      adminUser = updated[0];
    } else {
      const inserted = await db
        .insert(users)
        .values({
          uid: `adm_${crypto.randomUUID()}`,
          email: cleanEmail,
          name: cleanName,
          role: 'SUPER_ADMIN',
          gymId: null,
          passwordHash,
          status: 'active',
          lastLoginAt: new Date(),
        })
        .returning();
      adminUser = inserted[0];
    }

    // Ensure starter flagship gym Aesthetics Gym Purnea is provisioned
    await ensureStarterGymProvisioned();

    const token = signSessionToken({
      userId: adminUser.id,
      uid: adminUser.uid,
      role: 'SUPER_ADMIN',
      gymId: null,
    });
    setSessionCookie(req, res, token);

    await logActivity({
      userId: adminUser.id,
      userName: adminUser.name,
      userRole: 'SUPER_ADMIN',
      activityType: 'SUPER_ADMIN_CLAIMED',
      description: `PR CREATIONS Super Admin initialized (${adminUser.email})`,
    });

    res.json({
      token,
      user: {
        id: adminUser.id,
        uid: adminUser.uid,
        name: adminUser.name,
        email: adminUser.email,
        role: adminUser.role,
        gymId: adminUser.gymId,
      },
    });
  } catch (err) {
    console.error('Bootstrap error:', err);
    res.status(500).json({ error: 'Failed to initialize Super Admin account.' });
  }
});

authRouter.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body as { email?: string; password?: string };
    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const cleanEmail = email.trim().toLowerCase();
    const [user] = await db.select().from(users).where(eq(users.email, cleanEmail)).limit(1);

    if (!user || !verifyPassword(password, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    if (user.status !== 'active') {
      res.status(403).json({ error: 'This account has been deactivated by PR CREATIONS.' });
      return;
    }

    if (user.gymId) {
      const [gym] = await db.select().from(gyms).where(eq(gyms.id, user.gymId)).limit(1);
      if (gym && gym.status !== 'active') {
        res.status(403).json({ error: 'This gym account is currently deactivated.' });
        return;
      }
    }

    await db
      .update(users)
      .set({ lastLoginAt: new Date(), updatedAt: new Date() })
      .where(eq(users.id, user.id));

    const token = signSessionToken({
      userId: user.id,
      uid: user.uid,
      role: user.role as 'SUPER_ADMIN' | 'GYM_OWNER' | 'TRAINER',
      gymId: user.gymId,
    });
    setSessionCookie(req, res, token);

    res.json({
      token,
      user: {
        id: user.id,
        uid: user.uid,
        name: user.name,
        email: user.email,
        role: user.role,
        gymId: user.gymId,
      },
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Login failed. Please try again.' });
  }
});

authRouter.post('/firebase', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureStarterGymProvisioned();
    const user = req.authUser!;
    let gym = null;
    if (user.gymId) {
      const [g] = await db.select().from(gyms).where(eq(gyms.id, user.gymId)).limit(1);
      gym = g ?? null;
    }
    res.json({ user, gym });
  } catch (err) {
    console.error('Firebase auth sync error:', err);
    res.status(500).json({ error: 'Failed to sync authenticated account.' });
  }
});

authRouter.get('/session', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.authUser ?? null;
    if (!user) {
      res.json({ authenticated: false, user: null, gym: null });
      return;
    }
    let gym = null;
    if (user.gymId) {
      const [g] = await db.select().from(gyms).where(eq(gyms.id, user.gymId)).limit(1);
      gym = g ?? null;
    }
    res.json({ authenticated: true, user, gym });
  } catch (err) {
    console.error('Auth session error:', err);
    res.json({ authenticated: false, user: null, gym: null });
  }
});

authRouter.get('/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    let gym = null;
    if (user.gymId) {
      const [g] = await db.select().from(gyms).where(eq(gyms.id, user.gymId)).limit(1);
      gym = g ?? null;
    }
    res.json({ user, gym });
  } catch (err) {
    console.error('Auth me error:', err);
    res.status(500).json({ error: 'Unable to load profile.' });
  }
});

authRouter.post('/logout', (req, res) => {
  clearSessionCookie(req, res);
  res.json({ ok: true });
});
