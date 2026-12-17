import { Router } from 'express';
import { and, desc, eq } from 'drizzle-orm';
import crypto from 'node:crypto';
import { db } from '../../db/index.ts';
import {
  activityLogs,
  gymMembers,
  gymSettings,
  gymWebsites,
  gyms,
  leads,
  marketingCampaigns,
  memberPhotos,
  membershipPackages,
  memberships,
  payments,
  renewals,
  trainers,
  users,
  websitePages,
} from '../../db/schema.ts';
import { hashPassword } from '../../lib/auth-crypto.ts';
import { requireAuth, requireRole, type AuthRequest } from '../../middleware/auth.ts';
import {
  getDateRangeBounds,
  logActivity,
  requireParamInt,
  runNotificationEngine,
} from '../helpers.ts';
import { ensureStarterGymProvisioned, provisionGymDefaults } from '../seedService.ts';
import { getRemainingDaysAndUrgency, getTodayISO, slugifyGymName } from '../../utils/gymLogic.ts';
import { mergeWebsiteThemeAndCopy } from '../../utils/websiteConfig.ts';

export const agencyRouter = Router();

agencyRouter.use(requireAuth, requireRole('SUPER_ADMIN'));

agencyRouter.get('/overview', async (req, res) => {
  try {
    await ensureStarterGymProvisioned();
    await runNotificationEngine(null);

    const range = typeof req.query['range'] === 'string' ? req.query['range'] : '30d';
    const customStart = typeof req.query['start'] === 'string' ? req.query['start'] : undefined;
    const customEnd = typeof req.query['end'] === 'string' ? req.query['end'] : undefined;
    const { startDate, endDate } = getDateRangeBounds(range, customStart, customEnd);
    const today = getTodayISO();

    const allGyms = await db.select().from(gyms).orderBy(desc(gyms.createdAt));
    const allMembers = await db.select().from(gymMembers).orderBy(desc(gymMembers.createdAt));
    const allMemberships = await db.select().from(memberships);
    const allPayments = await db.select().from(payments);
    const allRenewals = await db.select().from(renewals);
    const recentLogs = await db
      .select()
      .from(activityLogs)
      .orderBy(desc(activityLogs.id))
      .limit(20);

    // Latest membership per member
    const latestMembershipByMember = new Map<number, (typeof allMemberships)[number]>();
    for (const ms of allMemberships) {
      if (ms.status === 'superseded') continue;
      latestMembershipByMember.set(ms.memberId, ms);
    }

    let activeMembers = 0;
    let expiredMembers = 0;
    let upcomingExpirations = 0;
    let totalPending = 0;

    for (const m of allMembers) {
      const ms = latestMembershipByMember.get(m.id);
      if (!ms) continue;
      const urgency = getRemainingDaysAndUrgency(ms.expiryDate, today);
      totalPending += Number(ms.pendingAmount || 0);
      if (urgency.isExpired) {
        expiredMembers += 1;
      } else {
        activeMembers += 1;
        if (urgency.remainingDays <= 7) {
          upcomingExpirations += 1;
        }
      }
    }

    const filteredMembers = allMembers.filter(
      (m) => m.joiningDate >= startDate && m.joiningDate <= endDate,
    );
    const filteredRenewals = allRenewals.filter((r) => {
      const d = r.createdAt.toISOString().slice(0, 10);
      return d >= startDate && d <= endDate;
    });
    const filteredPayments = allPayments.filter(
      (p) => p.paymentDate >= startDate && p.paymentDate <= endDate,
    );

    const totalFeesCollected = filteredPayments.reduce((sum, p) => sum + Number(p.amount || 0), 0);

    // Revenue chart grouped by paymentDate
    const dailyMap = new Map<string, number>();
    for (const p of filteredPayments) {
      dailyMap.set(p.paymentDate, (dailyMap.get(p.paymentDate) || 0) + Number(p.amount || 0));
    }
    const dailyCollectionsSeries = Array.from(dailyMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, amount]) => ({ date, amount }));

    // Gym-wise revenue summary
    const gymMap = new Map(allGyms.map((g) => [g.id, g.name]));
    const gymRevenueMap = new Map<number, number>();
    for (const p of filteredPayments) {
      gymRevenueMap.set(p.gymId, (gymRevenueMap.get(p.gymId) || 0) + Number(p.amount || 0));
    }
    const gymWiseCollections = allGyms.map((g) => ({
      gymId: g.id,
      gymName: g.name,
      collected: gymRevenueMap.get(g.id) || 0,
      memberCount: allMembers.filter((m) => m.gymId === g.id).length,
    }));

    res.json({
      dateRange: { range, startDate, endDate },
      metrics: {
        totalGyms: allGyms.length,
        activeGyms: allGyms.filter((g) => g.status === 'active').length,
        totalMembers: allMembers.length,
        activeMembers,
        expiredMembers,
        upcomingExpirations,
        newRegistrations: filteredMembers.length,
        totalRenewals: filteredRenewals.length,
        totalFeesCollected,
        totalPendingPayments: totalPending,
      },
      recentGyms: allGyms.slice(0, 5),
      recentMembers: allMembers.slice(0, 8).map((m) => ({
        ...m,
        gymName: gymMap.get(m.gymId) || 'Unknown Gym',
      })),
      recentActivity: recentLogs,
      dailyCollectionsSeries,
      gymWiseCollections,
    });
  } catch (err) {
    console.error('Agency overview error:', err);
    res.status(500).json({ error: 'Failed to load agency overview.' });
  }
});

agencyRouter.get('/gyms', async (req, res) => {
  try {
    await ensureStarterGymProvisioned();
    const q = typeof req.query['q'] === 'string' ? req.query['q'].trim().toLowerCase() : '';
    const allGyms = await db.select().from(gyms).orderBy(desc(gyms.createdAt));
    const allMembers = await db.select().from(gymMembers);
    const allPayments = await db.select().from(payments);
    const allWebsites = await db.select().from(gymWebsites);
    const allSettings = await db.select().from(gymSettings);

    const enriched = allGyms
      .filter((g) => {
        if (!q) return true;
        return (
          g.name.toLowerCase().includes(q) ||
          g.ownerName.toLowerCase().includes(q) ||
          g.phone.toLowerCase().includes(q) ||
          g.location.toLowerCase().includes(q) ||
          g.gymCode.toLowerCase().includes(q)
        );
      })
      .map((g) => {
        const members = allMembers.filter((m) => m.gymId === g.id);
        const collected = allPayments
          .filter((p) => p.gymId === g.id)
          .reduce((s, p) => s + Number(p.amount || 0), 0);
        const website = allWebsites.find((w) => w.gymId === g.id);
        const settings = allSettings.find((s) => s.gymId === g.id);
        let pendingRequests = 0;
        if (settings?.changeRequestsJson) {
          try {
            const parsed = JSON.parse(settings.changeRequestsJson) as Array<{ status: string }>;
            pendingRequests = parsed.filter((r) => r.status === 'pending').length;
          } catch {
            pendingRequests = 0;
          }
        }
        return {
          ...g,
          memberCount: members.length,
          activeMemberCount: members.filter((m) => m.status === 'active').length,
          totalCollected: collected,
          isPublished: website?.isPublished ?? true,
          websiteVisitors: website?.websiteVisitors ?? 0,
          pendingRequests,
        };
      });

    res.json({ gyms: enriched });
  } catch (err) {
    console.error('Agency gyms list error:', err);
    res.status(500).json({ error: 'Failed to load gyms.' });
  }
});

agencyRouter.post('/gyms', async (req: AuthRequest, res) => {
  try {
    const body = req.body as {
      name?: string;
      tagline?: string;
      ownerName?: string;
      phone?: string;
      email?: string;
      location?: string;
      address?: string;
      openingHours?: string;
      brandAccent?: string;
      renewalPolicy?: string;
      monthDaysPolicy?: string;
      ownerAccountEmail?: string;
      ownerAccountPassword?: string;
    };

    if (!body.name?.trim() || !body.ownerName?.trim() || !body.phone?.trim() || !body.location?.trim()) {
      res.status(400).json({ error: 'Gym name, owner name, phone, and location are required.' });
      return;
    }

    const baseSlug = slugifyGymName(body.name);
    const existingSlug = await db.select().from(gyms).where(eq(gyms.slug, baseSlug)).limit(1);
    const slug = existingSlug.length > 0 ? `${baseSlug}-${Date.now().toString().slice(-4)}` : baseSlug;
    const gymCode = `GYM-${Math.floor(1000 + Math.random() * 9000)}`;

    const [created] = await db
      .insert(gyms)
      .values({
        gymCode,
        slug,
        name: body.name.trim(),
        tagline: body.tagline?.trim() || 'Train with discipline. Build lasting strength.',
        ownerName: body.ownerName.trim(),
        phone: body.phone.trim(),
        email: body.email?.trim() || '',
        location: body.location.trim(),
        address: body.address?.trim() || body.location.trim(),
        openingHours: body.openingHours?.trim() || '5:30 AM - 10:00 PM',
        status: 'active',
        brandAccent: body.brandAccent?.trim() || '#B7FF3C',
        renewalPolicy: body.renewalPolicy === 'immediate' ? 'immediate' : 'after_expiry',
        monthDaysPolicy: body.monthDaysPolicy === '30_days' ? '30_days' : 'calendar_month',
      })
      .returning();

    await provisionGymDefaults(created.id, created.name, created.phone);

    if (body.ownerAccountEmail?.trim() && body.ownerAccountPassword?.trim()) {
      const ownerEmail = body.ownerAccountEmail.trim().toLowerCase();
      const [existingUser] = await db
        .select()
        .from(users)
        .where(eq(users.email, ownerEmail))
        .limit(1);
      if (!existingUser) {
        await db.insert(users).values({
          uid: `own_${crypto.randomUUID()}`,
          gymId: created.id,
          role: 'GYM_OWNER',
          name: created.ownerName,
          email: ownerEmail,
          phone: created.phone,
          passwordHash: hashPassword(body.ownerAccountPassword.trim()),
          status: 'active',
        });
      }
    }

    await logActivity({
      gymId: created.id,
      gymName: created.name,
      userId: req.authUser!.id,
      userName: req.authUser!.name,
      userRole: req.authUser!.role,
      activityType: 'GYM_CREATED',
      updatedValue: `${created.name} (${created.gymCode})`,
      description: `Created new gym tenant ${created.name} at ${created.location}`,
    });

    res.status(201).json({ gym: created });
  } catch (err) {
    console.error('Create gym error:', err);
    res.status(500).json({ error: 'Failed to create gym.' });
  }
});

agencyRouter.patch('/gyms/:id', async (req: AuthRequest, res) => {
  try {
    const id = requireParamInt(req.params['id']);
    if (!id) {
      res.status(400).json({ error: 'Invalid gym id.' });
      return;
    }

    const [existing] = await db.select().from(gyms).where(eq(gyms.id, id)).limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Gym not found.' });
      return;
    }

    const b = req.body as Partial<typeof gyms.$inferInsert>;
    const [updated] = await db
      .update(gyms)
      .set({
        name: b.name?.trim() || existing.name,
        tagline: b.tagline?.trim() ?? existing.tagline,
        ownerName: b.ownerName?.trim() || existing.ownerName,
        phone: b.phone?.trim() || existing.phone,
        email: b.email?.trim() ?? existing.email,
        location: b.location?.trim() || existing.location,
        address: b.address?.trim() ?? existing.address,
        openingHours: b.openingHours?.trim() ?? existing.openingHours,
        status: b.status === 'inactive' ? 'inactive' : b.status === 'active' ? 'active' : existing.status,
        brandAccent: b.brandAccent || existing.brandAccent,
        renewalPolicy: b.renewalPolicy || existing.renewalPolicy,
        monthDaysPolicy: b.monthDaysPolicy || existing.monthDaysPolicy,
        updatedAt: new Date(),
      })
      .where(eq(gyms.id, id))
      .returning();

    await logActivity({
      gymId: id,
      gymName: updated.name,
      userId: req.authUser!.id,
      userName: req.authUser!.name,
      userRole: req.authUser!.role,
      activityType: 'GYM_SETTINGS_MODIFIED',
      previousValue: `${existing.name} (${existing.status})`,
      updatedValue: `${updated.name} (${updated.status})`,
      description: `Updated gym profile & status for ${updated.name}`,
    });

    res.json({ gym: updated });
  } catch (err) {
    console.error('Update gym error:', err);
    res.status(500).json({ error: 'Failed to update gym.' });
  }
});

agencyRouter.get('/gyms/:id/details', async (req, res) => {
  try {
    const id = requireParamInt(req.params['id']);
    if (!id) {
      res.status(400).json({ error: 'Invalid gym id.' });
      return;
    }

    const [gym] = await db.select().from(gyms).where(eq(gyms.id, id)).limit(1);
    if (!gym) {
      res.status(404).json({ error: 'Gym not found.' });
      return;
    }

    const [gymUsers, gymTrainers, packages, members, gymPayments, [website], pages, [settings], gymLeads, campaigns] =
      await Promise.all([
        db
          .select({
            id: users.id,
            uid: users.uid,
            name: users.name,
            email: users.email,
            phone: users.phone,
            role: users.role,
            status: users.status,
            lastLoginAt: users.lastLoginAt,
          })
          .from(users)
          .where(eq(users.gymId, id)),
        db.select().from(trainers).where(eq(trainers.gymId, id)),
        db.select().from(membershipPackages).where(eq(membershipPackages.gymId, id)),
        db.select().from(gymMembers).where(eq(gymMembers.gymId, id)),
        db.select().from(payments).where(eq(payments.gymId, id)).orderBy(desc(payments.id)),
        db.select().from(gymWebsites).where(eq(gymWebsites.gymId, id)).limit(1),
        db.select().from(websitePages).where(eq(websitePages.gymId, id)),
        db.select().from(gymSettings).where(eq(gymSettings.gymId, id)).limit(1),
        db.select().from(leads).where(eq(leads.gymId, id)).orderBy(desc(leads.id)),
        db.select().from(marketingCampaigns).where(eq(marketingCampaigns.gymId, id)),
      ]);

    const themePage = pages.find((p) => p.pageKey === 'theme_and_copy');
    const { palette, copy } = mergeWebsiteThemeAndCopy(
      themePage?.contentJson,
      gym.name,
      gym.brandAccent,
    );

    res.json({
      gym,
      users: gymUsers,
      trainers: gymTrainers,
      packages,
      members,
      payments: gymPayments,
      website: website ?? null,
      pages,
      palette,
      copy,
      settings: settings ?? null,
      leads: gymLeads,
      campaigns,
    });
  } catch (err) {
    console.error('Gym details error:', err);
    res.status(500).json({ error: 'Failed to load gym details.' });
  }
});

agencyRouter.get('/users', async (_req, res) => {
  try {
    const allUsers = await db
      .select({
        id: users.id,
        uid: users.uid,
        gymId: users.gymId,
        role: users.role,
        name: users.name,
        email: users.email,
        phone: users.phone,
        status: users.status,
        lastLoginAt: users.lastLoginAt,
        createdAt: users.createdAt,
      })
      .from(users)
      .orderBy(desc(users.createdAt));
    const allGyms = await db.select({ id: gyms.id, name: gyms.name }).from(gyms);
    const gymMap = new Map(allGyms.map((g) => [g.id, g.name]));
    res.json({
      users: allUsers.map((u) => ({
        ...u,
        gymName: u.gymId ? gymMap.get(u.gymId) || 'Unknown Gym' : 'PR CREATIONS Agency',
      })),
    });
  } catch (err) {
    console.error('List users error:', err);
    res.status(500).json({ error: 'Failed to load users.' });
  }
});

agencyRouter.post('/users', async (req: AuthRequest, res) => {
  try {
    const {
      gymId,
      role,
      name,
      email,
      phone,
      dob,
      password,
      qualification,
      specialization,
      experienceYears,
    } = req.body as {
      gymId?: number;
      role?: 'GYM_OWNER' | 'TRAINER' | 'SUPER_ADMIN';
      name?: string;
      email?: string;
      phone?: string;
      dob?: string;
      password?: string;
      qualification?: string;
      specialization?: string;
      experienceYears?: number;
    };

    if (!name?.trim() || !email?.trim() || !password || password.length < 6) {
      res.status(400).json({ error: 'Name, valid email, and password (6+ chars) are required.' });
      return;
    }
    if (!role || !['SUPER_ADMIN', 'GYM_OWNER', 'TRAINER'].includes(role)) {
      res.status(400).json({ error: 'Valid role is required.' });
      return;
    }
    if (role !== 'SUPER_ADMIN' && !gymId) {
      res.status(400).json({ error: 'Gym selection is required for Gym Owner or Trainer.' });
      return;
    }

    const cleanEmail = email.trim().toLowerCase();
    const [existing] = await db.select().from(users).where(eq(users.email, cleanEmail)).limit(1);
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const [createdUser] = await db
      .insert(users)
      .values({
        uid: `usr_${crypto.randomUUID()}`,
        gymId: role === 'SUPER_ADMIN' ? null : Number(gymId),
        role,
        name: name.trim(),
        email: cleanEmail,
        phone: phone?.trim() || '',
        passwordHash: hashPassword(password),
        status: 'active',
      })
      .returning({
        id: users.id,
        uid: users.uid,
        gymId: users.gymId,
        role: users.role,
        name: users.name,
        email: users.email,
        phone: users.phone,
        status: users.status,
      });

    if (role === 'TRAINER' && gymId) {
      await db.insert(trainers).values({
        gymId: Number(gymId),
        userId: createdUser.id,
        name: createdUser.name,
        phone: createdUser.phone || 'Not provided',
        email: createdUser.email,
        dob: dob?.trim() || '',
        qualification: qualification?.trim() || 'Certified Fitness Trainer',
        specialization: specialization?.trim() || 'Strength & Conditioning',
        experienceYears: Number(experienceYears) || 2,
        photoUrl: '/src/assets/images/trainer_portrait_lead_1797485173075.jpg',
        status: 'active',
      });
    }

    await logActivity({
      gymId: createdUser.gymId,
      userId: req.authUser!.id,
      userName: req.authUser!.name,
      userRole: req.authUser!.role,
      activityType: role === 'TRAINER' ? 'TRAINER_ACCOUNT_CREATED' : 'USER_ACCOUNT_CREATED',
      updatedValue: `${createdUser.name} (${createdUser.role})`,
      description: `Created ${createdUser.role} account for ${createdUser.name} (${createdUser.email})`,
    });

    res.status(201).json({ user: createdUser });
  } catch (err) {
    console.error('Create user error:', err);
    res.status(500).json({ error: 'Failed to create user account.' });
  }
});

agencyRouter.post('/users/:id/reset-password', async (req: AuthRequest, res) => {
  try {
    const id = requireParamInt(req.params['id']);
    const { newPassword, role, status } = req.body as {
      newPassword?: string;
      role?: 'SUPER_ADMIN' | 'GYM_OWNER' | 'TRAINER';
      status?: 'active' | 'inactive';
    };
    if (!id) {
      res.status(400).json({ error: 'Invalid user ID.' });
      return;
    }

    const [existing] = await db.select().from(users).where(eq(users.id, id)).limit(1);
    if (!existing) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    const updates: Partial<typeof users.$inferInsert> = { updatedAt: new Date() };
    if (newPassword) {
      if (newPassword.length < 6) {
        res.status(400).json({ error: 'New password must be at least 6 characters.' });
        return;
      }
      updates.passwordHash = hashPassword(newPassword);
    }
    if (role && ['SUPER_ADMIN', 'GYM_OWNER', 'TRAINER'].includes(role)) {
      updates.role = role;
    }
    if (status && ['active', 'inactive'].includes(status)) {
      updates.status = status;
    }

    const [updated] = await db.update(users).set(updates).where(eq(users.id, id)).returning();

    await logActivity({
      gymId: updated.gymId,
      userId: req.authUser!.id,
      userName: req.authUser!.name,
      userRole: req.authUser!.role,
      activityType: newPassword ? 'PASSWORD_RESET' : 'USER_ROLE_OR_STATUS_UPDATED',
      previousValue: `${existing.role} (${existing.status})`,
      updatedValue: `${updated.role} (${updated.status})`,
      description: `${newPassword ? 'Password reset and ' : ''}Account updated for ${updated.email}`,
    });

    res.json({ ok: true });
  } catch (err) {
    console.error('Reset password error:', err);
    res.status(500).json({ error: 'Failed to update user credentials.' });
  }
});

agencyRouter.get('/members', async (req, res) => {
  try {
    const q = typeof req.query['q'] === 'string' ? req.query['q'].trim().toLowerCase() : '';
    const gymIdFilter =
      typeof req.query['gymId'] === 'string' && req.query['gymId'] !== 'all'
        ? Number(req.query['gymId'])
        : null;
    const statusFilter =
      typeof req.query['status'] === 'string' ? req.query['status'] : 'all';

    const [allMembers, allGyms, allMemberships, allTrainers, allPackages, allPhotos] = await Promise.all([
      db.select().from(gymMembers).orderBy(desc(gymMembers.id)),
      db.select().from(gyms),
      db.select().from(memberships),
      db.select().from(trainers),
      db.select().from(membershipPackages),
      db
        .select({
          id: memberPhotos.id,
          memberId: memberPhotos.memberId,
          photoCategory: memberPhotos.photoCategory,
        })
        .from(memberPhotos)
        .where(eq(memberPhotos.photoCategory, 'profile')),
    ]);

    const gymMap = new Map(allGyms.map((g) => [g.id, g.name]));
    const trainerMap = new Map(allTrainers.map((t) => [t.id, t.name]));
    const pkgPriceMap = new Map(allPackages.map((p) => [p.id, Number(p.price || 0)]));
    const photoMap = new Map(allPhotos.map((p) => [p.memberId, p.id]));
    const latestMsMap = new Map<number, (typeof allMemberships)[number]>();
    for (const ms of allMemberships) {
      if (ms.status === 'superseded') continue;
      latestMsMap.set(ms.memberId, ms);
    }

    const today = getTodayISO();
    const rows = allMembers
      .map((m) => {
        const ms = latestMsMap.get(m.id);
        const urgency = ms ? getRemainingDaysAndUrgency(ms.expiryDate, today) : null;
        const computedStatus = ms ? (urgency?.isExpired ? 'expired' : 'active') : m.status;
        return {
          ...m,
          gymName: gymMap.get(m.gymId) || 'Unknown Gym',
          assignedTrainerName: m.assignedTrainerId
            ? trainerMap.get(m.assignedTrainerId) || 'Unassigned'
            : 'Unassigned',
          photoId: photoMap.get(m.id) ?? null,
          packageName: ms?.packageName ?? 'None',
          packagePrice: ms?.packageId ? pkgPriceMap.get(ms.packageId) ?? Number(ms.totalPrice || 0) : Number(ms?.totalPrice || 0),
          startDate: ms?.startDate ?? m.joiningDate,
          expiryDate: ms?.expiryDate ?? '-',
          totalFees: Number(ms?.finalPayable ?? 0),
          paidFees: Number(ms?.paidAmount ?? 0),
          paidAmount: Number(ms?.paidAmount ?? 0),
          pendingFees: Number(ms?.pendingAmount ?? 0),
          pendingAmount: Number(ms?.pendingAmount ?? 0),
          computedStatus,
          remainingDays: urgency?.remainingDays ?? null,
          urgency,
        };
      })
      .filter((row) => {
        if (gymIdFilter && row.gymId !== gymIdFilter) return false;
        if (statusFilter !== 'all' && row.computedStatus !== statusFilter) return false;
        if (q) {
          return (
            row.fullName.toLowerCase().includes(q) ||
            row.mobile.toLowerCase().includes(q) ||
            row.memberCode.toLowerCase().includes(q) ||
            row.gymName.toLowerCase().includes(q)
          );
        }
        return true;
      });

    res.json({ members: rows });
  } catch (err) {
    console.error('Agency members error:', err);
    res.status(500).json({ error: 'Failed to load centralized members.' });
  }
});

agencyRouter.get('/financials', async (req, res) => {
  try {
    const range = typeof req.query['range'] === 'string' ? req.query['range'] : '30d';
    const customStart = typeof req.query['start'] === 'string' ? req.query['start'] : undefined;
    const customEnd = typeof req.query['end'] === 'string' ? req.query['end'] : undefined;
    const { startDate, endDate } = getDateRangeBounds(range, customStart, customEnd);

    const allGyms = await db.select().from(gyms);
    const allPayments = await db.select().from(payments).orderBy(desc(payments.id));
    const allMemberships = await db.select().from(memberships);
    const allMembers = await db.select().from(gymMembers);

    const gymMap = new Map(allGyms.map((g) => [g.id, g.name]));
    const memberMap = new Map(allMembers.map((m) => [m.id, m.fullName]));

    const rangedPayments = allPayments.filter(
      (p) => p.paymentDate >= startDate && p.paymentDate <= endDate,
    );

    const totalCollected = rangedPayments.reduce((s, p) => s + Number(p.amount || 0), 0);
    const renewalCollections = rangedPayments
      .filter((p) => p.renewalId !== null)
      .reduce((s, p) => s + Number(p.amount || 0), 0);

    const totalPendingFees = allMemberships
      .filter((m) => m.status !== 'superseded')
      .reduce((s, m) => s + Number(m.pendingAmount || 0), 0);

    // By method
    const methodTotals: Record<string, number> = {};
    for (const p of rangedPayments) {
      methodTotals[p.paymentMethod] = (methodTotals[p.paymentMethod] || 0) + Number(p.amount || 0);
    }

    // By gym
    const gymWise = allGyms.map((g) => {
      const gPayments = rangedPayments.filter((p) => p.gymId === g.id);
      const collected = gPayments.reduce((s, p) => s + Number(p.amount || 0), 0);
      const pending = allMemberships
        .filter((m) => m.gymId === g.id && m.status !== 'superseded')
        .reduce((s, m) => s + Number(m.pendingAmount || 0), 0);
      return {
        gymId: g.id,
        gymName: g.name,
        collected,
        pending,
        transactionCount: gPayments.length,
      };
    });

    // Monthly revenue buckets
    const monthlyMap = new Map<string, number>();
    for (const p of allPayments) {
      const ym = p.paymentDate.slice(0, 7);
      monthlyMap.set(ym, (monthlyMap.get(ym) || 0) + Number(p.amount || 0));
    }
    const monthlyRevenue = Array.from(monthlyMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, amount]) => ({ month, amount }));

    res.json({
      note: 'All membership collections below belong exclusively to individual gyms, separate from PR CREATIONS agency billing.',
      dateRange: { range, startDate, endDate },
      summary: {
        totalCollected,
        totalPendingFees,
        renewalCollections,
        transactionCount: rangedPayments.length,
      },
      paymentMethods: Object.entries(methodTotals).map(([method, amount]) => ({ method, amount })),
      gymWise,
      monthlyRevenue,
      transactions: rangedPayments.map((p) => ({
        ...p,
        gymName: gymMap.get(p.gymId) || 'Unknown Gym',
        memberName: memberMap.get(p.memberId) || 'Unknown Member',
      })),
    });
  } catch (err) {
    console.error('Agency financials error:', err);
    res.status(500).json({ error: 'Failed to load centralized financial data.' });
  }
});

agencyRouter.get('/activity-logs', async (req, res) => {
  try {
    const gymId =
      typeof req.query['gymId'] === 'string' && req.query['gymId'] !== 'all'
        ? Number(req.query['gymId'])
        : null;
    const logs = gymId
      ? await db
          .select()
          .from(activityLogs)
          .where(eq(activityLogs.gymId, gymId))
          .orderBy(desc(activityLogs.id))
          .limit(200)
      : await db.select().from(activityLogs).orderBy(desc(activityLogs.id)).limit(200);
    res.json({ logs });
  } catch (err) {
    console.error('Activity logs error:', err);
    res.status(500).json({ error: 'Failed to load activity logs.' });
  }
});

agencyRouter.put('/websites/:gymId', async (req: AuthRequest, res) => {
  try {
    const gymId = requireParamInt(req.params['gymId']);
    if (!gymId) {
      res.status(400).json({ error: 'Invalid gym ID.' });
      return;
    }

    const [gym] = await db.select().from(gyms).where(eq(gyms.id, gymId)).limit(1);
    if (!gym) {
      res.status(404).json({ error: 'Gym not found.' });
      return;
    }

    const {
      heroTitle,
      heroSubtitle,
      heroImageUrl,
      aboutIntro,
      aboutHistory,
      aboutFacilities,
      aboutMission,
      instagramUrl,
      whatsappNumber,
      googleMapsUrl,
      announcementText,
      promoOfferTitle,
      promoOfferDetails,
      isPublished,
      enabledSections,
      galleryItems,
      transformations,
      testimonials,
      palette,
      copy,
      gymProfile,
    } = req.body as Record<string, unknown>;

    const [existing] = await db
      .select()
      .from(gymWebsites)
      .where(eq(gymWebsites.gymId, gymId))
      .limit(1);

    const websitePayload = {
      heroTitle: typeof heroTitle === 'string' ? heroTitle : existing?.heroTitle ?? gym.name,
      heroSubtitle:
        typeof heroSubtitle === 'string' ? heroSubtitle : existing?.heroSubtitle ?? gym.tagline,
      heroImageUrl:
        typeof heroImageUrl === 'string'
          ? heroImageUrl
          : existing?.heroImageUrl ?? '/src/assets/images/hero_aesthetics_gym_1797485173558.jpg',
      aboutIntro: typeof aboutIntro === 'string' ? aboutIntro : existing?.aboutIntro ?? '',
      aboutHistory: typeof aboutHistory === 'string' ? aboutHistory : existing?.aboutHistory ?? '',
      aboutFacilities:
        typeof aboutFacilities === 'string' ? aboutFacilities : existing?.aboutFacilities ?? '',
      aboutMission: typeof aboutMission === 'string' ? aboutMission : existing?.aboutMission ?? '',
      instagramUrl: typeof instagramUrl === 'string' ? instagramUrl : existing?.instagramUrl ?? '',
      whatsappNumber:
        typeof whatsappNumber === 'string' ? whatsappNumber : existing?.whatsappNumber ?? '',
      googleMapsUrl:
        typeof googleMapsUrl === 'string' ? googleMapsUrl : existing?.googleMapsUrl ?? '',
      announcementText:
        typeof announcementText === 'string' ? announcementText : existing?.announcementText ?? '',
      promoOfferTitle:
        typeof promoOfferTitle === 'string' ? promoOfferTitle : existing?.promoOfferTitle ?? '',
      promoOfferDetails:
        typeof promoOfferDetails === 'string' ? promoOfferDetails : existing?.promoOfferDetails ?? '',
      isPublished: typeof isPublished === 'boolean' ? isPublished : existing?.isPublished ?? true,
      enabledSectionsJson: enabledSections
        ? JSON.stringify(enabledSections)
        : existing?.enabledSectionsJson ?? '{"hero":true,"about":true,"packages":true,"trainers":true,"gallery":true,"transformations":true,"testimonials":true,"contact":true}',
      updatedAt: new Date(),
    };

    const [updated] = existing
      ? await db
          .update(gymWebsites)
          .set(websitePayload)
          .where(eq(gymWebsites.gymId, gymId))
          .returning()
      : await db
          .insert(gymWebsites)
          .values({ gymId, ...websitePayload, websiteVisitors: 0, whatsappClicks: 0 })
          .returning();

    // Update gym profile info + brandAccent if provided
    const gp = (gymProfile && typeof gymProfile === 'object' ? gymProfile : {}) as Record<
      string,
      unknown
    >;
    const pal = (palette && typeof palette === 'object' ? palette : {}) as Record<string, unknown>;
    const nextAccent =
      (typeof pal['accent'] === 'string' && pal['accent'].trim()) ||
      (typeof gp['brandAccent'] === 'string' && gp['brandAccent'].trim()) ||
      gym.brandAccent;

    await db
      .update(gyms)
      .set({
        name: typeof gp['name'] === 'string' && gp['name'].trim() ? gp['name'].trim() : gym.name,
        tagline: typeof gp['tagline'] === 'string' ? gp['tagline'].trim() : gym.tagline,
        phone: typeof gp['phone'] === 'string' && gp['phone'].trim() ? gp['phone'].trim() : gym.phone,
        email: typeof gp['email'] === 'string' ? gp['email'].trim() : gym.email,
        location:
          typeof gp['location'] === 'string' && gp['location'].trim()
            ? gp['location'].trim()
            : gym.location,
        address: typeof gp['address'] === 'string' ? gp['address'].trim() : gym.address,
        openingHours:
          typeof gp['openingHours'] === 'string' ? gp['openingHours'].trim() : gym.openingHours,
        brandAccent: nextAccent,
        updatedAt: new Date(),
      })
      .where(eq(gyms.id, gymId));

    const upsertPage = async (pageKey: string, title: string, sortOrder: number, payload: unknown) => {
      if (payload === undefined) return;
      const serialized = JSON.stringify(payload);
      const [found] = await db
        .select()
        .from(websitePages)
        .where(and(eq(websitePages.gymId, gymId), eq(websitePages.pageKey, pageKey)))
        .limit(1);

      if (found) {
        await db
          .update(websitePages)
          .set({
            contentJson: serialized,
            isEnabled: true,
            updatedAt: new Date(),
          })
          .where(eq(websitePages.id, found.id));
      } else {
        await db.insert(websitePages).values({
          gymId,
          pageKey,
          title,
          sortOrder,
          isEnabled: true,
          contentJson: serialized,
        });
      }
    };

    if (Array.isArray(galleryItems)) {
      await upsertPage('gallery', 'Facility & Equipment Gallery', 1, galleryItems);
    }
    if (Array.isArray(transformations)) {
      await upsertPage('transformations', 'Member Transformations', 2, transformations);
    }
    if (Array.isArray(testimonials)) {
      await upsertPage('testimonials', 'Member Testimonials', 3, testimonials);
    }
    if (palette || copy) {
      const [existingTheme] = await db
        .select()
        .from(websitePages)
        .where(and(eq(websitePages.gymId, gymId), eq(websitePages.pageKey, 'theme_and_copy')))
        .limit(1);
      const currentMerged = mergeWebsiteThemeAndCopy(existingTheme?.contentJson, gym.name, nextAccent);
      const nextThemePayload = {
        palette: palette ? { ...currentMerged.palette, ...(palette as object) } : currentMerged.palette,
        copy: copy ? { ...currentMerged.copy, ...(copy as object) } : currentMerged.copy,
      };
      await upsertPage('theme_and_copy', 'Theme Palette & Page Copy', 4, nextThemePayload);
    }

    await logActivity({
      gymId,
      gymName: gym.name,
      userId: req.authUser!.id,
      userName: req.authUser!.name,
      userRole: req.authUser!.role,
      activityType: 'WEBSITE_UPDATED',
      description: `Updated full website theme, pages, charges, images, and copy for ${gym.name}`,
    });

    res.json({ website: updated });
  } catch (err) {
    console.error('Update website error:', err);
    res.status(500).json({ error: 'Failed to update gym website.' });
  }
});

agencyRouter.post('/websites/:gymId/packages', async (req: AuthRequest, res) => {
  try {
    const gymId = requireParamInt(req.params['gymId']);
    if (!gymId) {
      res.status(400).json({ error: 'Invalid gym ID.' });
      return;
    }
    const body = req.body as {
      name?: string;
      durationValue?: number;
      durationType?: 'days' | 'months' | 'years';
      price?: number | string;
      discountPercent?: number | string;
      description?: string;
      benefits?: string[];
      validityNote?: string;
      isActive?: boolean;
    };
    if (!body.name?.trim() || body.price === undefined) {
      res.status(400).json({ error: 'Package name and price are required.' });
      return;
    }
    const durVal = Math.max(1, Number(body.durationValue || 1));
    const durType = body.durationType || 'months';
    const [created] = await db
      .insert(membershipPackages)
      .values({
        gymId,
        name: body.name.trim(),
        durationValue: durVal,
        durationType: durType,
        price: Number(body.price).toFixed(2),
        discountPercent: Number(body.discountPercent || 0).toFixed(2),
        description: body.description?.trim() || '',
        benefitsJson: JSON.stringify(Array.isArray(body.benefits) ? body.benefits : []),
        validityNote: body.validityNote?.trim() || `Valid for ${durVal} ${durType}`,
        isActive: body.isActive ?? true,
      })
      .returning();

    await logActivity({
      gymId,
      userId: req.authUser!.id,
      userName: req.authUser!.name,
      userRole: req.authUser!.role,
      activityType: 'WEBSITE_PACKAGE_CREATED',
      updatedValue: `${created.name} (₹${created.price})`,
      description: `Added package ${created.name} via Website Manager`,
    });

    res.status(201).json({ package: created });
  } catch (err) {
    console.error('Agency create package error:', err);
    res.status(500).json({ error: 'Failed to create membership package.' });
  }
});

agencyRouter.patch('/websites/:gymId/packages/:pkgId', async (req: AuthRequest, res) => {
  try {
    const gymId = requireParamInt(req.params['gymId']);
    const pkgId = requireParamInt(req.params['pkgId']);
    if (!gymId || !pkgId) {
      res.status(400).json({ error: 'Invalid gym or package ID.' });
      return;
    }
    const [existing] = await db
      .select()
      .from(membershipPackages)
      .where(and(eq(membershipPackages.id, pkgId), eq(membershipPackages.gymId, gymId)))
      .limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Package not found.' });
      return;
    }

    const body = req.body as {
      name?: string;
      durationValue?: number;
      durationType?: 'days' | 'months' | 'years';
      price?: number | string;
      discountPercent?: number | string;
      description?: string;
      benefits?: string[];
      validityNote?: string;
      isActive?: boolean;
    };

    const [updated] = await db
      .update(membershipPackages)
      .set({
        name: body.name?.trim() || existing.name,
        durationValue:
          body.durationValue !== undefined ? Math.max(1, Number(body.durationValue)) : existing.durationValue,
        durationType: body.durationType || existing.durationType,
        price: body.price !== undefined ? Number(body.price).toFixed(2) : existing.price,
        discountPercent:
          body.discountPercent !== undefined
            ? Number(body.discountPercent).toFixed(2)
            : existing.discountPercent,
        description: body.description !== undefined ? body.description.trim() : existing.description,
        benefitsJson: Array.isArray(body.benefits)
          ? JSON.stringify(body.benefits)
          : existing.benefitsJson,
        validityNote:
          body.validityNote !== undefined ? body.validityNote.trim() : existing.validityNote,
        isActive: typeof body.isActive === 'boolean' ? body.isActive : existing.isActive,
      })
      .where(eq(membershipPackages.id, pkgId))
      .returning();

    await logActivity({
      gymId,
      userId: req.authUser!.id,
      userName: req.authUser!.name,
      userRole: req.authUser!.role,
      activityType: 'WEBSITE_PACKAGE_UPDATED',
      previousValue: `${existing.name} (₹${existing.price})`,
      updatedValue: `${updated.name} (₹${updated.price})`,
      description: `Updated package ${updated.name} pricing/details`,
    });

    res.json({ package: updated });
  } catch (err) {
    console.error('Agency update package error:', err);
    res.status(500).json({ error: 'Failed to update package.' });
  }
});

agencyRouter.delete('/websites/:gymId/packages/:pkgId', async (req: AuthRequest, res) => {
  try {
    const gymId = requireParamInt(req.params['gymId']);
    const pkgId = requireParamInt(req.params['pkgId']);
    if (!gymId || !pkgId) {
      res.status(400).json({ error: 'Invalid gym or package ID.' });
      return;
    }
    const [updated] = await db
      .update(membershipPackages)
      .set({ isActive: false })
      .where(and(eq(membershipPackages.id, pkgId), eq(membershipPackages.gymId, gymId)))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Package not found.' });
      return;
    }
    res.json({ ok: true, package: updated });
  } catch (err) {
    console.error('Agency delete package error:', err);
    res.status(500).json({ error: 'Failed to archive package.' });
  }
});

agencyRouter.post('/websites/:gymId/trainers', async (req: AuthRequest, res) => {
  try {
    const gymId = requireParamInt(req.params['gymId']);
    if (!gymId) {
      res.status(400).json({ error: 'Invalid gym ID.' });
      return;
    }
    const body = req.body as {
      name?: string;
      phone?: string;
      email?: string;
      dob?: string;
      qualification?: string;
      experienceYears?: number;
      specialization?: string;
      photoUrl?: string;
      bio?: string;
    };
    if (!body.name?.trim()) {
      res.status(400).json({ error: 'Coach name is required.' });
      return;
    }
    const [created] = await db
      .insert(trainers)
      .values({
        gymId,
        name: body.name.trim(),
        phone: body.phone?.trim() || 'On Request',
        email: body.email?.trim() || '',
        dob: body.dob?.trim() || '',
        qualification: body.qualification?.trim() || 'Certified Strength Coach',
        experienceYears: Number(body.experienceYears) || 2,
        specialization: body.specialization?.trim() || 'Strength & Conditioning',
        photoUrl:
          body.photoUrl?.trim() || '/src/assets/images/trainer_portrait_lead_1797485173075.jpg',
        bio: body.bio?.trim() || '',
        status: 'active',
      })
      .returning();
    res.status(201).json({ trainer: created });
  } catch (err) {
    console.error('Agency create trainer showcase error:', err);
    res.status(500).json({ error: 'Failed to add coach profile.' });
  }
});

agencyRouter.patch('/websites/:gymId/trainers/:trainerId', async (req: AuthRequest, res) => {
  try {
    const gymId = requireParamInt(req.params['gymId']);
    const trainerId = requireParamInt(req.params['trainerId']);
    if (!gymId || !trainerId) {
      res.status(400).json({ error: 'Invalid IDs.' });
      return;
    }
    const [existing] = await db
      .select()
      .from(trainers)
      .where(and(eq(trainers.id, trainerId), eq(trainers.gymId, gymId)))
      .limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Coach not found.' });
      return;
    }
    const body = req.body as Partial<typeof trainers.$inferInsert>;
    const [updated] = await db
      .update(trainers)
      .set({
        name: body.name?.trim() || existing.name,
        phone: body.phone !== undefined ? body.phone.trim() : existing.phone,
        email: body.email !== undefined ? body.email.trim() : existing.email,
        dob: body.dob !== undefined ? body.dob.trim() : existing.dob,
        qualification:
          body.qualification !== undefined ? body.qualification.trim() : existing.qualification,
        experienceYears:
          body.experienceYears !== undefined ? Number(body.experienceYears) : existing.experienceYears,
        specialization:
          body.specialization !== undefined ? body.specialization.trim() : existing.specialization,
        photoUrl: body.photoUrl !== undefined ? body.photoUrl.trim() : existing.photoUrl,
        bio: body.bio !== undefined ? body.bio.trim() : existing.bio,
        status: body.status || existing.status,
      })
      .where(eq(trainers.id, trainerId))
      .returning();
    res.json({ trainer: updated });
  } catch (err) {
    console.error('Agency update trainer showcase error:', err);
    res.status(500).json({ error: 'Failed to update coach profile.' });
  }
});

agencyRouter.delete('/websites/:gymId/trainers/:trainerId', async (req: AuthRequest, res) => {
  try {
    const gymId = requireParamInt(req.params['gymId']);
    const trainerId = requireParamInt(req.params['trainerId']);
    if (!gymId || !trainerId) {
      res.status(400).json({ error: 'Invalid IDs.' });
      return;
    }
    const [updated] = await db
      .update(trainers)
      .set({ status: 'inactive' })
      .where(and(eq(trainers.id, trainerId), eq(trainers.gymId, gymId)))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Coach not found.' });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    console.error('Agency delete trainer showcase error:', err);
    res.status(500).json({ error: 'Failed to remove coach profile.' });
  }
});

agencyRouter.get('/marketing', async (_req, res) => {
  try {
    const allGyms = await db.select().from(gyms);
    const allWebsites = await db.select().from(gymWebsites);
    const allLeads = await db.select().from(leads).orderBy(desc(leads.id));
    const allCampaigns = await db
      .select()
      .from(marketingCampaigns)
      .orderBy(desc(marketingCampaigns.id));

    const gymPerformance = allGyms.map((g) => {
      const site = allWebsites.find((w) => w.gymId === g.id);
      const gymLeads = allLeads.filter((l) => l.gymId === g.id);
      const trialBookings = gymLeads.filter((l) => l.status === 'Trial Booked').length;
      const convertedLeads = gymLeads.filter((l) => l.status === 'Converted').length;
      const conversionRate =
        gymLeads.length > 0 ? Number(((convertedLeads / gymLeads.length) * 100).toFixed(1)) : 0;
      return {
        gymId: g.id,
        gymName: g.name,
        slug: g.slug,
        websiteVisitors: site?.websiteVisitors ?? 0,
        whatsappClicks: site?.whatsappClicks ?? 0,
        totalEnquiries: gymLeads.length,
        trialBookings,
        convertedLeads,
        conversionRate,
      };
    });

    res.json({
      gymPerformance,
      campaigns: allCampaigns,
      leads: allLeads,
    });
  } catch (err) {
    console.error('Marketing dashboard error:', err);
    res.status(500).json({ error: 'Failed to load marketing data.' });
  }
});

agencyRouter.post('/marketing/campaigns', async (req: AuthRequest, res) => {
  try {
    const { gymId, title, offerCode, discountText, bannerImageUrl, channel, startDate, endDate, notes } =
      req.body as {
        gymId?: number;
        title?: string;
        offerCode?: string;
        discountText?: string;
        bannerImageUrl?: string;
        channel?: string;
        startDate?: string;
        endDate?: string;
        notes?: string;
      };

    if (!gymId || !title?.trim()) {
      res.status(400).json({ error: 'Gym and campaign title are required.' });
      return;
    }

    const today = getTodayISO();
    const [campaign] = await db
      .insert(marketingCampaigns)
      .values({
        gymId: Number(gymId),
        title: title.trim(),
        offerCode: offerCode?.trim() || '',
        discountText: discountText?.trim() || '',
        bannerImageUrl:
          bannerImageUrl?.trim() || '/src/assets/images/hero_aesthetics_gym_1797485173558.jpg',
        channel: channel?.trim() || 'Website Banner',
        startDate: startDate || today,
        endDate: endDate || today,
        status: 'active',
        notes: notes?.trim() || '',
      })
      .returning();

    await logActivity({
      gymId: Number(gymId),
      userId: req.authUser!.id,
      userName: req.authUser!.name,
      userRole: req.authUser!.role,
      activityType: 'CAMPAIGN_CREATED',
      updatedValue: campaign.title,
      description: `Created promotional campaign "${campaign.title}"`,
    });

    res.status(201).json({ campaign });
  } catch (err) {
    console.error('Create campaign error:', err);
    res.status(500).json({ error: 'Failed to create campaign.' });
  }
});

agencyRouter.post('/settings/:gymId/approve-request', async (req: AuthRequest, res) => {
  try {
    const gymId = requireParamInt(req.params['gymId']);
    const { requestId, decision } = req.body as {
      requestId?: string;
      decision?: 'approved' | 'rejected';
    };
    if (!gymId || !requestId || !decision) {
      res.status(400).json({ error: 'Gym ID, request ID, and decision are required.' });
      return;
    }

    const [settings] = await db
      .select()
      .from(gymSettings)
      .where(eq(gymSettings.gymId, gymId))
      .limit(1);
    if (!settings) {
      res.status(404).json({ error: 'Gym settings not found.' });
      return;
    }

    const list = JSON.parse(settings.changeRequestsJson || '[]') as Array<{
      id: string;
      field: string;
      requestedValue: string;
      status: string;
    }>;
    const target = list.find((r) => r.id === requestId);
    if (!target) {
      res.status(404).json({ error: 'Change request not found.' });
      return;
    }

    target.status = decision;
    await db
      .update(gymSettings)
      .set({
        changeRequestsJson: JSON.stringify(list),
        updatedByUserId: req.authUser!.id,
        updatedAt: new Date(),
      })
      .where(eq(gymSettings.gymId, gymId));

    // Apply supported gym fields automatically on approval
    if (decision === 'approved') {
      if (target.field === 'openingHours') {
        await db
          .update(gyms)
          .set({ openingHours: target.requestedValue, updatedAt: new Date() })
          .where(eq(gyms.id, gymId));
      } else if (target.field === 'phone') {
        await db
          .update(gyms)
          .set({ phone: target.requestedValue, updatedAt: new Date() })
          .where(eq(gyms.id, gymId));
      } else if (target.field === 'address') {
        await db
          .update(gyms)
          .set({ address: target.requestedValue, updatedAt: new Date() })
          .where(eq(gyms.id, gymId));
      }
    }

    await logActivity({
      gymId,
      userId: req.authUser!.id,
      userName: req.authUser!.name,
      userRole: req.authUser!.role,
      activityType: 'OWNER_CHANGE_REQUEST_REVIEWED',
      updatedValue: `${target.field}: ${decision}`,
      description: `PR CREATIONS ${decision} owner change request for ${target.field}`,
    });

    res.json({ ok: true, requests: list });
  } catch (err) {
    console.error('Approve request error:', err);
    res.status(500).json({ error: 'Failed to process change request.' });
  }
});
