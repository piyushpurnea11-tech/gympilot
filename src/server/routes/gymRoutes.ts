import { Router } from 'express';
import { and, desc, eq } from 'drizzle-orm';
import crypto from 'node:crypto';
import { db } from '../../db/index.ts';
import {
  activityLogs,
  attendance,
  expenses,
  fitnessRecords,
  gymMembers,
  gymSettings,
  gyms,
  leads,
  memberPhotos,
  membershipPackages,
  memberships,
  notifications,
  payments,
  renewals,
  trainers,
} from '../../db/schema.ts';
import {
  requireAuth,
  requireRole,
  resolveGymScope,
  type AuthRequest,
} from '../../middleware/auth.ts';
import {
  generateUniqueCode,
  logActivity,
  requireParamInt,
  runNotificationEngine,
} from '../helpers.ts';
import {
  calculateExpiryDate,
  calculateFinancialSummary,
  calculateRenewalStartDate,
  getRemainingDaysAndUrgency,
  getTodayISO,
  isValidMobile,
  normalizeMobile,
  type DurationType,
  type MonthDaysPolicy,
  type RenewalPolicy,
} from '../../utils/gymLogic.ts';

export const gymRouter = Router();

gymRouter.use(requireAuth);

function getEffectiveGymId(req: AuthRequest): number {
  const queryGym = req.query['gymId'] ? Number(req.query['gymId']) : null;
  const bodyGym =
    req.body && typeof req.body === 'object' && 'gymId' in req.body
      ? Number((req.body as { gymId?: unknown }).gymId)
      : null;
  const scoped = resolveGymScope(req, queryGym || bodyGym || null);
  if (!scoped) {
    throw new Error('GYM_ID_REQUIRED');
  }
  return scoped;
}

function handleRouteError(res: express.Response, err: unknown, fallback: string) {
  if (err instanceof Error) {
    if (err.message === 'FORBIDDEN_TENANT_ACCESS') {
      res.status(403).json({ error: 'Forbidden: Cross-gym data access is strictly prohibited.' });
      return;
    }
    if (err.message === 'GYM_ID_REQUIRED') {
      res.status(400).json({ error: 'Please select a gym context first.' });
      return;
    }
  }
  console.error(fallback, err);
  res.status(500).json({ error: fallback });
}

import type express from 'express';

gymRouter.get('/dashboard', async (req: AuthRequest, res) => {
  try {
    const gymId = getEffectiveGymId(req);
    await runNotificationEngine(gymId);
    const today = getTodayISO();
    const monthPrefix = today.slice(0, 7);

    const [gym] = await db.select().from(gyms).where(eq(gyms.id, gymId)).limit(1);
    if (!gym) {
      res.status(404).json({ error: 'Gym not found.' });
      return;
    }

    const [allMembers, allMemberships, allPayments, allRenewals, allAttendance, allTrainers, allPhotos, recentLogs, unreadNotifs, allExpenses] =
      await Promise.all([
        db.select().from(gymMembers).where(eq(gymMembers.gymId, gymId)).orderBy(desc(gymMembers.id)),
        db.select().from(memberships).where(eq(memberships.gymId, gymId)),
        db.select().from(payments).where(eq(payments.gymId, gymId)).orderBy(desc(payments.id)),
        db.select().from(renewals).where(eq(renewals.gymId, gymId)).orderBy(desc(renewals.id)),
        db
          .select()
          .from(attendance)
          .where(and(eq(attendance.gymId, gymId), eq(attendance.attendanceDate, today))),
        db.select().from(trainers).where(eq(trainers.gymId, gymId)),
        db
          .select({ id: memberPhotos.id, memberId: memberPhotos.memberId })
          .from(memberPhotos)
          .where(and(eq(memberPhotos.gymId, gymId), eq(memberPhotos.photoCategory, 'profile'))),
        db
          .select()
          .from(activityLogs)
          .where(eq(activityLogs.gymId, gymId))
          .orderBy(desc(activityLogs.id))
          .limit(15),
        db
          .select()
          .from(notifications)
          .where(and(eq(notifications.gymId, gymId), eq(notifications.status, 'unread'))),
        db.select().from(expenses).where(eq(expenses.gymId, gymId)),
      ]);

    const photoMap = new Map(allPhotos.map((p) => [p.memberId, p.id]));
    const trainerMap = new Map(allTrainers.map((t) => [t.id, t.name]));
    const latestMsMap = new Map<number, (typeof allMemberships)[number]>();
    for (const ms of allMemberships) {
      if (ms.status === 'superseded') continue;
      latestMsMap.set(ms.memberId, ms);
    }

    let activeMembers = 0;
    let expiredMembers = 0;
    let expiringSoonCount = 0;
    let pendingPaymentsTotal = 0;

    const expiringList = allMembers
      .map((m) => {
        const ms = latestMsMap.get(m.id);
        if (!ms) return null;
        const urgency = getRemainingDaysAndUrgency(ms.expiryDate, today);
        pendingPaymentsTotal += Number(ms.pendingAmount || 0);
        if (urgency.isExpired) {
          expiredMembers += 1;
        } else {
          activeMembers += 1;
          if (urgency.remainingDays <= 7) expiringSoonCount += 1;
        }
        return {
          memberId: m.id,
          memberCode: m.memberCode,
          fullName: m.fullName,
          mobile: m.mobile,
          email: m.email,
          dobOrAge: m.dobOrAge,
          gender: m.gender,
          address: m.address,
          emergencyContact: m.emergencyContact,
          fitnessGoal: m.fitnessGoal,
          joiningDate: m.joiningDate,
          registeredByName: m.registeredByName,
          photoId: photoMap.get(m.id) ?? null,
          packageName: ms.packageName,
          startDate: ms.startDate,
          expiryDate: ms.expiryDate,
          totalFees: Number(ms.finalPayable || 0),
          paidFees: Number(ms.paidAmount || 0),
          pendingAmount: Number(ms.pendingAmount || 0),
          assignedTrainer: m.assignedTrainerId ? trainerMap.get(m.assignedTrainerId) || 'Unassigned' : 'Unassigned',
          remainingDays: urgency.remainingDays,
          statusKey: urgency.statusKey,
          label: urgency.label,
          isExpired: urgency.isExpired,
          renewalStatus: urgency.isExpired ? 'Renewal Overdue' : urgency.remainingDays <= 7 ? 'Needs Renewal' : 'Active',
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x))
      .sort((a, b) => a.remainingDays - b.remainingDays);

    const todayCollections = allPayments
      .filter((p) => p.paymentDate === today)
      .reduce((s, p) => s + Number(p.amount || 0), 0);

    const monthlyCollections = allPayments
      .filter((p) => p.paymentDate.startsWith(monthPrefix))
      .reduce((s, p) => s + Number(p.amount || 0), 0);

    const monthlyExpenses = allExpenses
      .filter((e) => e.expenseDate.startsWith(monthPrefix))
      .reduce((s, e) => s + Number(e.amount || 0), 0);

    const newRegistrationsToday = allMembers.filter((m) => m.joiningDate === today).length;
    const newRegistrationsMonth = allMembers.filter((m) => m.joiningDate.startsWith(monthPrefix)).length;

    // Daily collection series (last 14 days)
    const dailyRevenueMap = new Map<string, number>();
    for (const p of allPayments) {
      dailyRevenueMap.set(p.paymentDate, (dailyRevenueMap.get(p.paymentDate) || 0) + Number(p.amount || 0));
    }
    const revenueChart = Array.from(dailyRevenueMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-14)
      .map(([date, amount]) => ({ date, amount }));

    const memberNameMap = new Map(allMembers.map((m) => [m.id, m.fullName]));

    res.json({
      gym,
      stats: {
        totalMembers: allMembers.length,
        activeMembers,
        expiredMembers,
        expiringSoonCount,
        newRegistrationsToday,
        newRegistrationsMonth,
        todayCollections,
        monthlyCollections,
        monthlyExpenses,
        pendingPaymentsTotal,
        totalRenewals: allRenewals.length,
        todayAttendanceCount: allAttendance.length,
        unreadNotificationsCount: unreadNotifs.length,
      },
      expiringSoonList: expiringList,
      recentMembers: allMembers.slice(0, 6).map((m) => ({
        ...m,
        photoId: photoMap.get(m.id) ?? null,
      })),
      recentTransactions: allPayments.slice(0, 10).map((p) => ({
        ...p,
        memberName: memberNameMap.get(p.memberId) || 'Member',
      })),
      recentActivity: recentLogs,
      revenueChart,
    });
  } catch (err) {
    handleRouteError(res, err, 'Failed to load gym dashboard.');
  }
});

gymRouter.get('/members', async (req: AuthRequest, res) => {
  try {
    const gymId = getEffectiveGymId(req);
    const q = typeof req.query['q'] === 'string' ? req.query['q'].trim().toLowerCase() : '';
    const statusFilter = typeof req.query['status'] === 'string' ? req.query['status'] : 'all';
    const expiryFilter = typeof req.query['expiry'] === 'string' ? req.query['expiry'] : 'all';
    const page = Math.max(1, Number(req.query['page'] || 1));
    const pageSize = Math.min(500, Math.max(1, Number(req.query['pageSize'] || 25)));
    const today = getTodayISO();

    const [allMembers, allMemberships, allTrainers, allPhotos, allPackages] = await Promise.all([
      db.select().from(gymMembers).where(eq(gymMembers.gymId, gymId)).orderBy(desc(gymMembers.id)),
      db.select().from(memberships).where(eq(memberships.gymId, gymId)),
      db.select().from(trainers).where(eq(trainers.gymId, gymId)),
      db
        .select({ id: memberPhotos.id, memberId: memberPhotos.memberId })
        .from(memberPhotos)
        .where(and(eq(memberPhotos.gymId, gymId), eq(memberPhotos.photoCategory, 'profile'))),
      db.select().from(membershipPackages).where(eq(membershipPackages.gymId, gymId)),
    ]);

    const trainerMap = new Map(allTrainers.map((t) => [t.id, t.name]));
    const photoMap = new Map(allPhotos.map((p) => [p.memberId, p.id]));
    const pkgPriceMap = new Map(allPackages.map((p) => [p.id, Number(p.price || 0)]));
    const latestMsMap = new Map<number, (typeof allMemberships)[number]>();
    for (const ms of allMemberships) {
      if (ms.status === 'superseded') continue;
      latestMsMap.set(ms.memberId, ms);
    }

    const filtered = allMembers
      .map((m) => {
        const ms = latestMsMap.get(m.id);
        const urgency = ms ? getRemainingDaysAndUrgency(ms.expiryDate, today) : null;
        const computedStatus = ms ? (urgency?.isExpired ? 'expired' : 'active') : m.status;
        return {
          ...m,
          photoId: photoMap.get(m.id) ?? null,
          assignedTrainerName: m.assignedTrainerId
            ? trainerMap.get(m.assignedTrainerId) || 'Unassigned'
            : 'Unassigned',
          activeMembershipId: ms?.id ?? null,
          packageId: ms?.packageId ?? null,
          packageName: ms?.packageName ?? 'No Package',
          packagePrice: ms?.packageId ? pkgPriceMap.get(ms.packageId) ?? Number(ms.totalPrice || 0) : Number(ms?.totalPrice || 0),
          startDate: ms?.startDate ?? m.joiningDate,
          expiryDate: ms?.expiryDate ?? '-',
          totalFees: Number(ms?.finalPayable ?? 0),
          paidFees: Number(ms?.paidAmount ?? 0),
          pendingFees: Number(ms?.pendingAmount ?? 0),
          computedStatus,
          urgency,
        };
      })
      .filter((row) => {
        if (statusFilter !== 'all' && row.computedStatus !== statusFilter) return false;
        if (expiryFilter !== 'all' && row.urgency) {
          if (expiryFilter === '7d' && (row.urgency.isExpired || row.urgency.remainingDays > 7)) return false;
          if (expiryFilter === '3d' && (row.urgency.isExpired || row.urgency.remainingDays > 3)) return false;
          if (expiryFilter === '2d' && (row.urgency.isExpired || row.urgency.remainingDays > 2)) return false;
          if (expiryFilter === 'today' && row.urgency.remainingDays !== 0) return false;
          if (expiryFilter === 'expired' && !row.urgency.isExpired) return false;
        }
        if (q) {
          return (
            row.fullName.toLowerCase().includes(q) ||
            row.mobile.toLowerCase().includes(q) ||
            row.memberCode.toLowerCase().includes(q)
          );
        }
        return true;
      });

    const total = filtered.length;
    const paginated = filtered.slice((page - 1) * pageSize, page * pageSize);

    res.json({ members: paginated, total, page, pageSize });
  } catch (err) {
    handleRouteError(res, err, 'Failed to fetch members.');
  }
});

gymRouter.get('/members/:id', async (req: AuthRequest, res) => {
  try {
    const gymId = getEffectiveGymId(req);
    const memberId = requireParamInt(req.params['id']);
    if (!memberId) {
      res.status(400).json({ error: 'Invalid member ID.' });
      return;
    }

    const [member] = await db
      .select()
      .from(gymMembers)
      .where(and(eq(gymMembers.id, memberId), eq(gymMembers.gymId, gymId)))
      .limit(1);

    if (!member) {
      res.status(404).json({ error: 'Member not found in your gym.' });
      return;
    }

    const [memberMemberships, memberPayments, memberRenewals, memberAttendance, memberFitness, photos, trainerRows, [gym]] =
      await Promise.all([
        db
          .select()
          .from(memberships)
          .where(and(eq(memberships.memberId, memberId), eq(memberships.gymId, gymId)))
          .orderBy(desc(memberships.id)),
        db
          .select()
          .from(payments)
          .where(and(eq(payments.memberId, memberId), eq(payments.gymId, gymId)))
          .orderBy(desc(payments.id)),
        db
          .select()
          .from(renewals)
          .where(and(eq(renewals.memberId, memberId), eq(renewals.gymId, gymId)))
          .orderBy(desc(renewals.id)),
        db
          .select()
          .from(attendance)
          .where(and(eq(attendance.memberId, memberId), eq(attendance.gymId, gymId)))
          .orderBy(desc(attendance.attendanceDate)),
        db
          .select()
          .from(fitnessRecords)
          .where(and(eq(fitnessRecords.memberId, memberId), eq(fitnessRecords.gymId, gymId)))
          .orderBy(desc(fitnessRecords.recordDate)),
        db
          .select({
            id: memberPhotos.id,
            photoCategory: memberPhotos.photoCategory,
            createdAt: memberPhotos.createdAt,
          })
          .from(memberPhotos)
          .where(and(eq(memberPhotos.memberId, memberId), eq(memberPhotos.gymId, gymId))),
        member.assignedTrainerId
          ? db.select().from(trainers).where(eq(trainers.id, member.assignedTrainerId)).limit(1)
          : Promise.resolve([]),
        db.select().from(gyms).where(eq(gyms.id, gymId)).limit(1),
      ]);

    const profilePhoto = photos.find((p) => p.photoCategory === 'profile');
    const activeMembership = memberMemberships.find((m) => m.status !== 'superseded') ?? memberMemberships[0] ?? null;
    const urgency = activeMembership
      ? getRemainingDaysAndUrgency(activeMembership.expiryDate, getTodayISO())
      : null;

    res.json({
      gym,
      member: {
        ...member,
        photoId: profilePhoto?.id ?? null,
        assignedTrainerName: trainerRows[0]?.name ?? 'Unassigned',
      },
      activeMembership,
      urgency,
      memberships: memberMemberships,
      payments: memberPayments,
      renewals: memberRenewals,
      attendance: memberAttendance,
      fitnessRecords: memberFitness,
    });
  } catch (err) {
    handleRouteError(res, err, 'Failed to load member profile.');
  }
});

gymRouter.post('/members', async (req: AuthRequest, res) => {
  try {
    const gymId = getEffectiveGymId(req);
    const body = req.body as {
      fullName?: string;
      mobile?: string;
      email?: string;
      dobOrAge?: string;
      gender?: string;
      address?: string;
      emergencyContact?: string;
      photoBase64?: string;
      photoMimeType?: string;
      packageId?: number;
      startDate?: string;
      totalPrice?: number;
      discountAmount?: number;
      paidAmount?: number;
      paymentMethod?: string;
      paymentDate?: string;
      referenceNo?: string;
      assignedTrainerId?: number;
      fitnessGoal?: string;
      notes?: string;
    };

    if (!body.fullName?.trim()) {
      res.status(400).json({ error: 'Full name is required.' });
      return;
    }
    if (!body.mobile?.trim() || !isValidMobile(body.mobile)) {
      res.status(400).json({ error: 'A valid 10+ digit mobile number is required.' });
      return;
    }
    if (!body.photoBase64 || body.photoBase64.trim().length < 50) {
      res.status(400).json({ error: 'Client photograph is mandatory. Please capture or upload a photo.' });
      return;
    }
    if (!body.packageId) {
      res.status(400).json({ error: 'Please select a membership package.' });
      return;
    }

    const cleanMobile = normalizeMobile(body.mobile);
    const [duplicate] = await db
      .select({ id: gymMembers.id, fullName: gymMembers.fullName, memberCode: gymMembers.memberCode })
      .from(gymMembers)
      .where(and(eq(gymMembers.gymId, gymId), eq(gymMembers.mobile, cleanMobile)))
      .limit(1);

    if (duplicate) {
      res.status(409).json({
        error: `A member with mobile ${cleanMobile} is already registered (${duplicate.fullName} · ${duplicate.memberCode}). Use Renewal instead.`,
      });
      return;
    }

    const [gym] = await db.select().from(gyms).where(eq(gyms.id, gymId)).limit(1);
    const [pkg] = await db
      .select()
      .from(membershipPackages)
      .where(and(eq(membershipPackages.id, Number(body.packageId)), eq(membershipPackages.gymId, gymId)))
      .limit(1);

    if (!gym || !pkg) {
      res.status(404).json({ error: 'Selected package or gym not found.' });
      return;
    }

    const startDate = body.startDate || getTodayISO();
    const expiryDate = calculateExpiryDate(
      startDate,
      pkg.durationValue,
      pkg.durationType as DurationType,
      gym.monthDaysPolicy as MonthDaysPolicy,
    );

    const financials = calculateFinancialSummary(
      Number(body.totalPrice ?? pkg.price),
      Number(body.discountAmount ?? 0),
      Number(body.paidAmount ?? 0),
    );

    const rawBase64 = body.photoBase64.includes(',')
      ? body.photoBase64.split(',')[1]
      : body.photoBase64;
    const mimeType =
      body.photoMimeType ||
      (body.photoBase64.startsWith('data:image/png') ? 'image/png' : 'image/jpeg');

    const memberCode = generateUniqueCode('MEM');
    const nowTime = new Date().toTimeString().slice(0, 8);
    const payDate = body.paymentDate || getTodayISO();

    const created = await db.transaction(async (tx) => {
      const [member] = await tx
        .insert(gymMembers)
        .values({
          memberCode,
          gymId,
          fullName: body.fullName!.trim(),
          mobile: cleanMobile,
          email: body.email?.trim() || '',
          dobOrAge: body.dobOrAge?.trim() || '',
          gender: body.gender?.trim() || '',
          address: body.address?.trim() || '',
          emergencyContact: body.emergencyContact?.trim() || '',
          assignedTrainerId: body.assignedTrainerId ? Number(body.assignedTrainerId) : null,
          fitnessGoal: body.fitnessGoal?.trim() || 'General Fitness',
          notes: body.notes?.trim() || '',
          joiningDate: startDate,
          status: expiryDate < getTodayISO() ? 'expired' : 'active',
          registeredByUserId: req.authUser!.id,
          registeredByName: req.authUser!.name,
        })
        .returning();

      const [photo] = await tx
        .insert(memberPhotos)
        .values({
          gymId,
          memberId: member.id,
          photoCategory: 'profile',
          mimeType,
          dataBase64: rawBase64,
        })
        .returning({ id: memberPhotos.id });

      const [membership] = await tx
        .insert(memberships)
        .values({
          gymId,
          memberId: member.id,
          packageId: pkg.id,
          packageName: pkg.name,
          startDate,
          expiryDate,
          totalPrice: financials.totalPrice.toFixed(2),
          discountAmount: financials.discountAmount.toFixed(2),
          finalPayable: financials.finalPayable.toFixed(2),
          paidAmount: financials.paidAmount.toFixed(2),
          pendingAmount: financials.pendingAmount.toFixed(2),
          status: expiryDate < getTodayISO() ? 'expired' : 'active',
          createdByUserId: req.authUser!.id,
        })
        .returning();

      let paymentRecord = null;
      if (financials.paidAmount > 0) {
        const [pay] = await tx
          .insert(payments)
          .values({
            receiptNo: generateUniqueCode('RCP'),
            gymId,
            memberId: member.id,
            membershipId: membership.id,
            amount: financials.paidAmount.toFixed(2),
            paymentMethod: body.paymentMethod || 'Cash',
            paymentDate: payDate,
            paymentTime: nowTime,
            referenceNo: body.referenceNo?.trim() || '',
            entryType: 'payment',
            notes: `Initial registration payment (${pkg.name})`,
            recordedByUserId: req.authUser!.id,
            recordedByName: req.authUser!.name,
          })
          .returning();
        paymentRecord = pay;
      }

      return { member, photoId: photo.id, membership, payment: paymentRecord };
    });

    await logActivity({
      gymId,
      gymName: gym.name,
      userId: req.authUser!.id,
      userName: req.authUser!.name,
      userRole: req.authUser!.role,
      activityType: 'MEMBER_REGISTERED',
      memberId: created.member.id,
      memberName: created.member.fullName,
      updatedValue: `${pkg.name} · Paid ₹${financials.paidAmount} / ₹${financials.finalPayable}`,
      description: `Registered member ${created.member.fullName} (${created.member.memberCode}) on ${pkg.name}`,
    });

    res.status(201).json(created);
  } catch (err) {
    if (err instanceof Error && (err.message.includes('cannot') || err.message.includes('must be'))) {
      res.status(400).json({ error: err.message });
      return;
    }
    handleRouteError(res, err, 'Failed to register member.');
  }
});

gymRouter.patch('/members/:id', async (req: AuthRequest, res) => {
  try {
    const gymId = getEffectiveGymId(req);
    const memberId = requireParamInt(req.params['id']);
    if (!memberId) {
      res.status(400).json({ error: 'Invalid member ID.' });
      return;
    }

    const [existing] = await db
      .select()
      .from(gymMembers)
      .where(and(eq(gymMembers.id, memberId), eq(gymMembers.gymId, gymId)))
      .limit(1);

    if (!existing) {
      res.status(404).json({ error: 'Member not found.' });
      return;
    }

    const b = req.body as {
      fullName?: string;
      email?: string;
      dobOrAge?: string;
      gender?: string;
      address?: string;
      emergencyContact?: string;
      assignedTrainerId?: number | null;
      fitnessGoal?: string;
      notes?: string;
    };

    const [updated] = await db
      .update(gymMembers)
      .set({
        fullName: b.fullName?.trim() || existing.fullName,
        email: b.email?.trim() ?? existing.email,
        dobOrAge: b.dobOrAge?.trim() ?? existing.dobOrAge,
        gender: b.gender?.trim() ?? existing.gender,
        address: b.address?.trim() ?? existing.address,
        emergencyContact: b.emergencyContact?.trim() ?? existing.emergencyContact,
        assignedTrainerId:
          b.assignedTrainerId !== undefined ? b.assignedTrainerId : existing.assignedTrainerId,
        fitnessGoal: b.fitnessGoal?.trim() ?? existing.fitnessGoal,
        notes: b.notes?.trim() ?? existing.notes,
        updatedAt: new Date(),
      })
      .where(eq(gymMembers.id, memberId))
      .returning();

    await logActivity({
      gymId,
      userId: req.authUser!.id,
      userName: req.authUser!.name,
      userRole: req.authUser!.role,
      activityType: 'MEMBER_DETAILS_EDITED',
      memberId: memberId,
      memberName: updated.fullName,
      previousValue: `Goal: ${existing.fitnessGoal}, Address: ${existing.address}`,
      updatedValue: `Goal: ${updated.fitnessGoal}, Address: ${updated.address}`,
      description: `Updated personal details for ${updated.fullName}`,
    });

    res.json({ member: updated });
  } catch (err) {
    handleRouteError(res, err, 'Failed to update member details.');
  }
});

gymRouter.delete('/members/:id', async (req: AuthRequest, res) => {
  try {
    const gymId = getEffectiveGymId(req);
    const memberId = requireParamInt(req.params['id']);
    if (!memberId) {
      res.status(400).json({ error: 'Invalid member ID.' });
      return;
    }

    const [existing] = await db
      .select()
      .from(gymMembers)
      .where(and(eq(gymMembers.id, memberId), eq(gymMembers.gymId, gymId)))
      .limit(1);

    if (!existing) {
      res.status(404).json({ error: 'Member not found in your gym.' });
      return;
    }

    await db
      .delete(gymMembers)
      .where(and(eq(gymMembers.id, memberId), eq(gymMembers.gymId, gymId)));

    await logActivity({
      gymId,
      userId: req.authUser!.id,
      userName: req.authUser!.name,
      userRole: req.authUser!.role,
      activityType: 'MEMBER_DELETED',
      memberId: null,
      memberName: existing.fullName,
      previousValue: `${existing.memberCode} · ${existing.mobile} · Joined ${existing.joiningDate}`,
      updatedValue: 'Deleted from admission portal',
      description: `Deleted member ${existing.fullName} (${existing.memberCode}) from admission records`,
    });

    res.json({ ok: true, deletedId: memberId, fullName: existing.fullName });
  } catch (err) {
    handleRouteError(res, err, 'Failed to delete member.');
  }
});

gymRouter.post('/members/:id/renew', async (req: AuthRequest, res) => {
  try {
    const gymId = getEffectiveGymId(req);
    const memberId = requireParamInt(req.params['id']);
    if (!memberId) {
      res.status(400).json({ error: 'Invalid member ID.' });
      return;
    }

    const body = req.body as {
      packageId?: number;
      startDate?: string;
      totalFee?: number;
      discountAmount?: number;
      amountReceived?: number;
      paymentMethod?: string;
      referenceNo?: string;
    };

    if (!body.packageId) {
      res.status(400).json({ error: 'Please select a renewal package.' });
      return;
    }

    const [member] = await db
      .select()
      .from(gymMembers)
      .where(and(eq(gymMembers.id, memberId), eq(gymMembers.gymId, gymId)))
      .limit(1);
    const [gym] = await db.select().from(gyms).where(eq(gyms.id, gymId)).limit(1);
    const [pkg] = await db
      .select()
      .from(membershipPackages)
      .where(and(eq(membershipPackages.id, Number(body.packageId)), eq(membershipPackages.gymId, gymId)))
      .limit(1);

    if (!member || !gym || !pkg) {
      res.status(404).json({ error: 'Member, gym, or package not found.' });
      return;
    }

    const existingMemberships = await db
      .select()
      .from(memberships)
      .where(and(eq(memberships.memberId, memberId), eq(memberships.gymId, gymId)))
      .orderBy(desc(memberships.id));
    const currentMs = existingMemberships.find((m) => m.status !== 'superseded') ?? null;

    const today = getTodayISO();
    const startDate =
      body.startDate ||
      calculateRenewalStartDate(
        today,
        currentMs?.expiryDate ?? null,
        gym.renewalPolicy as RenewalPolicy,
      );
    const expiryDate = calculateExpiryDate(
      startDate,
      pkg.durationValue,
      pkg.durationType as DurationType,
      gym.monthDaysPolicy as MonthDaysPolicy,
    );

    const financials = calculateFinancialSummary(
      Number(body.totalFee ?? pkg.price),
      Number(body.discountAmount ?? 0),
      Number(body.amountReceived ?? 0),
    );

    const nowTime = new Date().toTimeString().slice(0, 8);

    const result = await db.transaction(async (tx) => {
      if (currentMs) {
        await tx
          .update(memberships)
          .set({ status: 'superseded', updatedAt: new Date() })
          .where(eq(memberships.id, currentMs.id));
      }

      const [newMs] = await tx
        .insert(memberships)
        .values({
          gymId,
          memberId,
          packageId: pkg.id,
          packageName: pkg.name,
          startDate,
          expiryDate,
          totalPrice: financials.totalPrice.toFixed(2),
          discountAmount: financials.discountAmount.toFixed(2),
          finalPayable: financials.finalPayable.toFixed(2),
          paidAmount: financials.paidAmount.toFixed(2),
          pendingAmount: financials.pendingAmount.toFixed(2),
          status: 'active',
          createdByUserId: req.authUser!.id,
        })
        .returning();

      const [renewal] = await tx
        .insert(renewals)
        .values({
          gymId,
          memberId,
          previousMembershipId: currentMs?.id ?? null,
          newMembershipId: newMs.id,
          packageId: pkg.id,
          packageName: pkg.name,
          startDate,
          expiryDate,
          totalFee: financials.finalPayable.toFixed(2),
          amountReceived: financials.paidAmount.toFixed(2),
          pendingAmount: financials.pendingAmount.toFixed(2),
          paymentMethod: body.paymentMethod || 'Cash',
          processedByUserId: req.authUser!.id,
          processedByName: req.authUser!.name,
        })
        .returning();

      let payment = null;
      if (financials.paidAmount > 0) {
        const [pay] = await tx
          .insert(payments)
          .values({
            receiptNo: generateUniqueCode('RCP'),
            gymId,
            memberId,
            membershipId: newMs.id,
            renewalId: renewal.id,
            amount: financials.paidAmount.toFixed(2),
            paymentMethod: body.paymentMethod || 'Cash',
            paymentDate: today,
            paymentTime: nowTime,
            referenceNo: body.referenceNo?.trim() || '',
            entryType: 'payment',
            notes: `Membership renewal (${pkg.name})`,
            recordedByUserId: req.authUser!.id,
            recordedByName: req.authUser!.name,
          })
          .returning();
        payment = pay;
      }

      await tx
        .update(gymMembers)
        .set({ status: 'active', updatedAt: new Date() })
        .where(eq(gymMembers.id, memberId));

      return { newMembership: newMs, renewal, payment };
    });

    await logActivity({
      gymId,
      gymName: gym.name,
      userId: req.authUser!.id,
      userName: req.authUser!.name,
      userRole: req.authUser!.role,
      activityType: 'MEMBERSHIP_RENEWED',
      memberId,
      memberName: member.fullName,
      previousValue: currentMs ? `${currentMs.packageName} (Exp: ${currentMs.expiryDate})` : 'None',
      updatedValue: `${pkg.name} (Exp: ${expiryDate}) · Paid ₹${financials.paidAmount}`,
      description: `Renewed ${member.fullName} with ${pkg.name} until ${expiryDate}`,
    });

    res.status(201).json(result);
  } catch (err) {
    if (err instanceof Error && (err.message.includes('cannot') || err.message.includes('must be'))) {
      res.status(400).json({ error: err.message });
      return;
    }
    handleRouteError(res, err, 'Failed to renew membership.');
  }
});

gymRouter.get('/payments', async (req: AuthRequest, res) => {
  try {
    const gymId = getEffectiveGymId(req);
    const [allPayments, allMembers] = await Promise.all([
      db.select().from(payments).where(eq(payments.gymId, gymId)).orderBy(desc(payments.id)),
      db.select().from(gymMembers).where(eq(gymMembers.gymId, gymId)),
    ]);
    const memberMap = new Map(allMembers.map((m) => [m.id, m]));
    res.json({
      payments: allPayments.map((p) => ({
        ...p,
        memberName: memberMap.get(p.memberId)?.fullName || 'Member',
        memberCode: memberMap.get(p.memberId)?.memberCode || '',
        memberMobile: memberMap.get(p.memberId)?.mobile || '',
      })),
    });
  } catch (err) {
    handleRouteError(res, err, 'Failed to load payment records.');
  }
});

gymRouter.post('/payments', async (req: AuthRequest, res) => {
  try {
    const gymId = getEffectiveGymId(req);
    const { memberId, membershipId, amount, paymentMethod, paymentDate, referenceNo, notes } =
      req.body as {
        memberId?: number;
        membershipId?: number;
        amount?: number;
        paymentMethod?: string;
        paymentDate?: string;
        referenceNo?: string;
        notes?: string;
      };

    if (!memberId || !membershipId || !amount || Number(amount) <= 0) {
      res.status(400).json({ error: 'Member, membership, and positive payment amount are required.' });
      return;
    }

    const [member] = await db
      .select()
      .from(gymMembers)
      .where(and(eq(gymMembers.id, Number(memberId)), eq(gymMembers.gymId, gymId)))
      .limit(1);
    const [ms] = await db
      .select()
      .from(memberships)
      .where(and(eq(memberships.id, Number(membershipId)), eq(memberships.gymId, gymId)))
      .limit(1);

    if (!member || !ms) {
      res.status(404).json({ error: 'Membership record not found.' });
      return;
    }

    const payAmount = Number(amount);
    const currentPaid = Number(ms.paidAmount || 0);
    const finalPayable = Number(ms.finalPayable || 0);
    const currentPending = Number(ms.pendingAmount || 0);

    if (payAmount > currentPending + 0.01) {
      res.status(400).json({
        error: `Payment ₹${payAmount} exceeds remaining pending balance ₹${currentPending}.`,
      });
      return;
    }

    const newPaid = Math.min(finalPayable, Number((currentPaid + payAmount).toFixed(2)));
    const newPending = Math.max(0, Number((finalPayable - newPaid).toFixed(2)));
    const today = paymentDate || getTodayISO();
    const nowTime = new Date().toTimeString().slice(0, 8);

    const payment = await db.transaction(async (tx) => {
      await tx
        .update(memberships)
        .set({
          paidAmount: newPaid.toFixed(2),
          pendingAmount: newPending.toFixed(2),
          updatedAt: new Date(),
        })
        .where(eq(memberships.id, ms.id));

      const [created] = await tx
        .insert(payments)
        .values({
          receiptNo: generateUniqueCode('RCP'),
          gymId,
          memberId: member.id,
          membershipId: ms.id,
          amount: payAmount.toFixed(2),
          paymentMethod: paymentMethod || 'Cash',
          paymentDate: today,
          paymentTime: nowTime,
          referenceNo: referenceNo?.trim() || '',
          entryType: 'payment',
          notes: notes?.trim() || 'Pending balance payment',
          recordedByUserId: req.authUser!.id,
          recordedByName: req.authUser!.name,
        })
        .returning();

      return created;
    });

    await logActivity({
      gymId,
      userId: req.authUser!.id,
      userName: req.authUser!.name,
      userRole: req.authUser!.role,
      activityType: 'PAYMENT_RECORDED',
      memberId: member.id,
      memberName: member.fullName,
      previousValue: `Pending: ₹${currentPending}`,
      updatedValue: `Paid ₹${payAmount} (${payment.paymentMethod}) · Pending: ₹${newPending}`,
      description: `Recorded ₹${payAmount} payment (${payment.receiptNo}) for ${member.fullName}`,
    });

    res.status(201).json({ payment, newPaid, newPending });
  } catch (err) {
    handleRouteError(res, err, 'Failed to record payment.');
  }
});

// Auditable reversal instead of deleting payments
gymRouter.post('/payments/:id/reverse', async (req: AuthRequest, res) => {
  try {
    const gymId = getEffectiveGymId(req);
    const paymentId = requireParamInt(req.params['id']);
    const { reason } = req.body as { reason?: string };

    if (!paymentId || !reason?.trim()) {
      res.status(400).json({ error: 'Payment ID and reversal reason are required.' });
      return;
    }

    const [orig] = await db
      .select()
      .from(payments)
      .where(and(eq(payments.id, paymentId), eq(payments.gymId, gymId)))
      .limit(1);

    if (!orig || orig.entryType === 'reversal' || Number(orig.amount) <= 0) {
      res.status(400).json({ error: 'Only positive payment entries can be reversed.' });
      return;
    }

    const [alreadyReversed] = await db
      .select()
      .from(payments)
      .where(and(eq(payments.reversedPaymentId, orig.id), eq(payments.gymId, gymId)))
      .limit(1);
    if (alreadyReversed) {
      res.status(409).json({ error: 'This payment has already been reversed.' });
      return;
    }

    const [ms] = await db
      .select()
      .from(memberships)
      .where(eq(memberships.id, orig.membershipId))
      .limit(1);
    const [member] = await db
      .select()
      .from(gymMembers)
      .where(eq(gymMembers.id, orig.memberId))
      .limit(1);

    const reversalAmount = -Math.abs(Number(orig.amount));
    const today = getTodayISO();
    const nowTime = new Date().toTimeString().slice(0, 8);

    const reversal = await db.transaction(async (tx) => {
      if (ms) {
        const newPaid = Math.max(0, Number(ms.paidAmount) + reversalAmount);
        const newPending = Math.max(0, Number(ms.finalPayable) - newPaid);
        await tx
          .update(memberships)
          .set({
            paidAmount: newPaid.toFixed(2),
            pendingAmount: newPending.toFixed(2),
            updatedAt: new Date(),
          })
          .where(eq(memberships.id, ms.id));
      }

      const [rev] = await tx
        .insert(payments)
        .values({
          receiptNo: generateUniqueCode('REV'),
          gymId,
          memberId: orig.memberId,
          membershipId: orig.membershipId,
          amount: reversalAmount.toFixed(2),
          paymentMethod: orig.paymentMethod,
          paymentDate: today,
          paymentTime: nowTime,
          referenceNo: orig.receiptNo,
          entryType: 'reversal',
          reversedPaymentId: orig.id,
          notes: `Reversal of ${orig.receiptNo}: ${reason.trim()}`,
          recordedByUserId: req.authUser!.id,
          recordedByName: req.authUser!.name,
        })
        .returning();

      return rev;
    });

    await logActivity({
      gymId,
      userId: req.authUser!.id,
      userName: req.authUser!.name,
      userRole: req.authUser!.role,
      activityType: 'PAYMENT_REVERSED',
      memberId: orig.memberId,
      memberName: member?.fullName || '',
      previousValue: `${orig.receiptNo}: ₹${orig.amount}`,
      updatedValue: `${reversal.receiptNo}: ₹${reversalAmount} (${reason.trim()})`,
      description: `Auditable reversal of ${orig.receiptNo} (${reason.trim()})`,
    });

    res.status(201).json({ reversal });
  } catch (err) {
    handleRouteError(res, err, 'Failed to reverse payment.');
  }
});

gymRouter.get('/packages', async (req: AuthRequest, res) => {
  try {
    const gymId = getEffectiveGymId(req);
    const rows = await db
      .select()
      .from(membershipPackages)
      .where(eq(membershipPackages.gymId, gymId))
      .orderBy(membershipPackages.id);
    res.json({ packages: rows });
  } catch (err) {
    handleRouteError(res, err, 'Failed to load membership packages.');
  }
});

gymRouter.post('/packages', requireRole('SUPER_ADMIN', 'GYM_OWNER'), async (req: AuthRequest, res) => {
  try {
    const gymId = getEffectiveGymId(req);
    const { name, durationValue, durationType, price, discountPercent, description, benefits, validityNote } =
      req.body as {
        name?: string;
        durationValue?: number;
        durationType?: 'days' | 'months' | 'years';
        price?: number;
        discountPercent?: number;
        description?: string;
        benefits?: string[];
        validityNote?: string;
      };

    if (!name?.trim() || !durationValue || Number(durationValue) <= 0 || price === undefined || Number(price) < 0) {
      res.status(400).json({ error: 'Package name, positive duration, and valid price are required.' });
      return;
    }

    const [created] = await db
      .insert(membershipPackages)
      .values({
        gymId,
        name: name.trim(),
        durationValue: Number(durationValue),
        durationType: durationType || 'months',
        price: Number(price).toFixed(2),
        discountPercent: Number(discountPercent || 0).toFixed(2),
        description: description?.trim() || '',
        benefitsJson: JSON.stringify(Array.isArray(benefits) ? benefits : []),
        validityNote: validityNote?.trim() || `${durationValue} ${durationType || 'months'}`,
        isActive: true,
      })
      .returning();

    await logActivity({
      gymId,
      userId: req.authUser!.id,
      userName: req.authUser!.name,
      userRole: req.authUser!.role,
      activityType: 'PACKAGE_CREATED',
      updatedValue: `${created.name} — ₹${created.price}`,
      description: `Created membership package "${created.name}"`,
    });

    res.status(201).json({ package: created });
  } catch (err) {
    handleRouteError(res, err, 'Failed to create package.');
  }
});

gymRouter.patch('/packages/:id', requireRole('SUPER_ADMIN', 'GYM_OWNER'), async (req: AuthRequest, res) => {
  try {
    const gymId = getEffectiveGymId(req);
    const pkgId = requireParamInt(req.params['id']);
    if (!pkgId) {
      res.status(400).json({ error: 'Invalid package ID.' });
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
    const b = req.body as {
      name?: string;
      price?: number;
      discountPercent?: number;
      description?: string;
      isActive?: boolean;
    };
    const [updated] = await db
      .update(membershipPackages)
      .set({
        name: b.name?.trim() || existing.name,
        price: b.price !== undefined ? Number(b.price).toFixed(2) : existing.price,
        discountPercent:
          b.discountPercent !== undefined
            ? Number(b.discountPercent).toFixed(2)
            : existing.discountPercent,
        description: b.description?.trim() ?? existing.description,
        isActive: b.isActive !== undefined ? b.isActive : existing.isActive,
        updatedAt: new Date(),
      })
      .where(eq(membershipPackages.id, pkgId))
      .returning();

    await logActivity({
      gymId,
      userId: req.authUser!.id,
      userName: req.authUser!.name,
      userRole: req.authUser!.role,
      activityType: 'PACKAGE_UPDATED',
      previousValue: `${existing.name} ₹${existing.price}`,
      updatedValue: `${updated.name} ₹${updated.price}`,
      description: `Updated package ${updated.name}`,
    });

    res.json({ package: updated });
  } catch (err) {
    handleRouteError(res, err, 'Failed to update package.');
  }
});

gymRouter.get('/attendance', async (req: AuthRequest, res) => {
  try {
    const gymId = getEffectiveGymId(req);
    const date = typeof req.query['date'] === 'string' ? req.query['date'] : getTodayISO();
    const [rows, members] = await Promise.all([
      db
        .select()
        .from(attendance)
        .where(and(eq(attendance.gymId, gymId), eq(attendance.attendanceDate, date)))
        .orderBy(desc(attendance.id)),
      db.select().from(gymMembers).where(eq(gymMembers.gymId, gymId)),
    ]);
    const memberMap = new Map(members.map((m) => [m.id, m]));
    res.json({
      date,
      records: rows.map((r) => ({
        ...r,
        memberName: memberMap.get(r.memberId)?.fullName || 'Member',
        memberCode: memberMap.get(r.memberId)?.memberCode || '',
        memberMobile: memberMap.get(r.memberId)?.mobile || '',
      })),
    });
  } catch (err) {
    handleRouteError(res, err, 'Failed to load attendance.');
  }
});

gymRouter.post('/attendance', async (req: AuthRequest, res) => {
  try {
    const gymId = getEffectiveGymId(req);
    const { memberId, attendanceDate, notes } = req.body as {
      memberId?: number;
      attendanceDate?: string;
      notes?: string;
    };
    if (!memberId) {
      res.status(400).json({ error: 'Member selection is required.' });
      return;
    }

    const [member] = await db
      .select()
      .from(gymMembers)
      .where(and(eq(gymMembers.id, Number(memberId)), eq(gymMembers.gymId, gymId)))
      .limit(1);
    if (!member) {
      res.status(404).json({ error: 'Member not found in this gym.' });
      return;
    }

    const date = attendanceDate || getTodayISO();
    const checkInTime = new Date().toTimeString().slice(0, 8);

    const [existing] = await db
      .select()
      .from(attendance)
      .where(
        and(
          eq(attendance.gymId, gymId),
          eq(attendance.memberId, member.id),
          eq(attendance.attendanceDate, date),
        ),
      )
      .limit(1);

    if (existing) {
      res.status(409).json({ error: `${member.fullName} is already marked present for ${date}.` });
      return;
    }

    const [record] = await db
      .insert(attendance)
      .values({
        gymId,
        memberId: member.id,
        attendanceDate: date,
        checkInTime,
        markedByUserId: req.authUser!.id,
        markedByName: req.authUser!.name,
        notes: notes?.trim() || '',
      })
      .returning();

    res.status(201).json({ record });
  } catch (err) {
    handleRouteError(res, err, 'Failed to mark attendance.');
  }
});

gymRouter.get('/trainers', async (req: AuthRequest, res) => {
  try {
    const gymId = getEffectiveGymId(req);
    const [trainerList, members, allRenewals, allPayments, logs] = await Promise.all([
      db.select().from(trainers).where(eq(trainers.gymId, gymId)),
      db.select().from(gymMembers).where(eq(gymMembers.gymId, gymId)),
      db.select().from(renewals).where(eq(renewals.gymId, gymId)),
      db.select().from(payments).where(eq(payments.gymId, gymId)),
      db
        .select()
        .from(activityLogs)
        .where(eq(activityLogs.gymId, gymId))
        .orderBy(desc(activityLogs.id))
        .limit(50),
    ]);

    const enriched = trainerList.map((t) => {
      const assignedMembers = members.filter((m) => m.assignedTrainerId === t.id).length;
      const registeredCount = t.userId
        ? members.filter((m) => m.registeredByUserId === t.userId).length
        : 0;
      const renewalsCount = t.userId
        ? allRenewals.filter((r) => r.processedByUserId === t.userId).length
        : 0;
      const paymentsRecorded = t.userId
        ? allPayments
            .filter((p) => p.recordedByUserId === t.userId)
            .reduce((s, p) => s + Number(p.amount || 0), 0)
        : 0;
      return {
        ...t,
        assignedMembers,
        registeredCount,
        renewalsCount,
        paymentsRecorded,
      };
    });

    res.json({ trainers: enriched, trainerActivityLogs: logs });
  } catch (err) {
    handleRouteError(res, err, 'Failed to load trainers.');
  }
});

gymRouter.get('/leads', async (req: AuthRequest, res) => {
  try {
    const gymId = getEffectiveGymId(req);
    const gymLeads = await db
      .select()
      .from(leads)
      .where(eq(leads.gymId, gymId))
      .orderBy(desc(leads.id));

    const total = gymLeads.length;
    const converted = gymLeads.filter((l) => l.status === 'Converted').length;
    const conversionRate = total > 0 ? Number(((converted / total) * 100).toFixed(1)) : 0;

    res.json({
      leads: gymLeads,
      metrics: {
        totalEnquiries: total,
        convertedEnquiries: converted,
        conversionRate,
        trialBooked: gymLeads.filter((l) => l.status === 'Trial Booked').length,
        followUpRequired: gymLeads.filter((l) => l.status === 'Follow-up Required').length,
      },
    });
  } catch (err) {
    handleRouteError(res, err, 'Failed to load leads.');
  }
});

gymRouter.patch('/leads/:id', async (req: AuthRequest, res) => {
  try {
    const gymId = getEffectiveGymId(req);
    const leadId = requireParamInt(req.params['id']);
    if (!leadId) {
      res.status(400).json({ error: 'Invalid lead ID.' });
      return;
    }

    const [existing] = await db
      .select()
      .from(leads)
      .where(and(eq(leads.id, leadId), eq(leads.gymId, gymId)))
      .limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Lead not found.' });
      return;
    }

    const { status, followUpDate, notes, assignToMe } = req.body as {
      status?: string;
      followUpDate?: string;
      notes?: string;
      assignToMe?: boolean;
    };

    const [updated] = await db
      .update(leads)
      .set({
        status: status || existing.status,
        followUpDate: followUpDate !== undefined ? followUpDate : existing.followUpDate,
        notes: notes !== undefined ? notes : existing.notes,
        assignedStaffId: assignToMe ? req.authUser!.id : existing.assignedStaffId,
        assignedStaffName: assignToMe ? req.authUser!.name : existing.assignedStaffName,
        updatedAt: new Date(),
      })
      .where(eq(leads.id, leadId))
      .returning();

    await logActivity({
      gymId,
      userId: req.authUser!.id,
      userName: req.authUser!.name,
      userRole: req.authUser!.role,
      activityType: 'LEAD_UPDATED',
      previousValue: existing.status,
      updatedValue: `${updated.status} (${updated.name})`,
      description: `Updated lead ${updated.name} status from ${existing.status} to ${updated.status}`,
    });

    res.json({ lead: updated });
  } catch (err) {
    handleRouteError(res, err, 'Failed to update lead.');
  }
});

gymRouter.get('/notifications', async (req: AuthRequest, res) => {
  try {
    const gymId = getEffectiveGymId(req);
    await runNotificationEngine(gymId);
    const [rows, members, [settings]] = await Promise.all([
      db
        .select()
        .from(notifications)
        .where(eq(notifications.gymId, gymId))
        .orderBy(desc(notifications.id))
        .limit(100),
      db.select().from(gymMembers).where(eq(gymMembers.gymId, gymId)),
      db.select().from(gymSettings).where(eq(gymSettings.gymId, gymId)).limit(1),
    ]);
    const memberMap = new Map(members.map((m) => [m.id, m.fullName]));
    res.json({
      notifications: rows.map((n) => ({
        ...n,
        memberName: memberMap.get(n.memberId) || 'Member',
      })),
      whatsappApiConfigured: settings?.whatsappApiConfigured ?? false,
    });
  } catch (err) {
    handleRouteError(res, err, 'Failed to load notifications.');
  }
});

gymRouter.patch('/notifications/:id/read', async (req: AuthRequest, res) => {
  try {
    const gymId = getEffectiveGymId(req);
    const id = requireParamInt(req.params['id']);
    if (!id) {
      res.status(400).json({ error: 'Invalid notification ID.' });
      return;
    }
    await db
      .update(notifications)
      .set({ status: 'read', updatedAt: new Date() })
      .where(and(eq(notifications.id, id), eq(notifications.gymId, gymId)));
    res.json({ ok: true });
  } catch (err) {
    handleRouteError(res, err, 'Failed to mark notification read.');
  }
});

gymRouter.get('/fitness/:memberId', async (req: AuthRequest, res) => {
  try {
    const gymId = getEffectiveGymId(req);
    const memberId = requireParamInt(req.params['memberId']);
    if (!memberId) {
      res.status(400).json({ error: 'Invalid member ID.' });
      return;
    }
    const rows = await db
      .select()
      .from(fitnessRecords)
      .where(and(eq(fitnessRecords.gymId, gymId), eq(fitnessRecords.memberId, memberId)))
      .orderBy(fitnessRecords.recordDate);
    res.json({ records: rows });
  } catch (err) {
    handleRouteError(res, err, 'Failed to load fitness records.');
  }
});

gymRouter.post('/fitness/:memberId', async (req: AuthRequest, res) => {
  try {
    const gymId = getEffectiveGymId(req);
    const memberId = requireParamInt(req.params['memberId']);
    if (!memberId) {
      res.status(400).json({ error: 'Invalid member ID.' });
      return;
    }
    const [member] = await db
      .select()
      .from(gymMembers)
      .where(and(eq(gymMembers.id, memberId), eq(gymMembers.gymId, gymId)))
      .limit(1);
    if (!member) {
      res.status(404).json({ error: 'Member not found.' });
      return;
    }

    const b = req.body as {
      recordDate?: string;
      weightKg?: number;
      heightCm?: number;
      chestCm?: number;
      waistCm?: number;
      hipCm?: number;
      armCm?: number;
      bodyFatPercent?: number;
      fitnessGoal?: string;
      progressNotes?: string;
      beforePhotoBase64?: string;
      progressPhotoBase64?: string;
    };

    const saveOptionalPhoto = async (base64Str: string | undefined, cat: string) => {
      if (!base64Str || base64Str.length < 50) return null;
      const raw = base64Str.includes(',') ? base64Str.split(',')[1] : base64Str;
      const [p] = await db
        .insert(memberPhotos)
        .values({
          gymId,
          memberId,
          photoCategory: cat,
          mimeType: base64Str.startsWith('data:image/png') ? 'image/png' : 'image/jpeg',
          dataBase64: raw,
        })
        .returning({ id: memberPhotos.id });
      return p.id;
    };

    const beforePhotoId = await saveOptionalPhoto(b.beforePhotoBase64, 'fitness_before');
    const progressPhotoId = await saveOptionalPhoto(b.progressPhotoBase64, 'fitness_progress');

    const [created] = await db
      .insert(fitnessRecords)
      .values({
        gymId,
        memberId,
        recordDate: b.recordDate || getTodayISO(),
        weightKg: b.weightKg !== undefined ? Number(b.weightKg).toFixed(2) : null,
        heightCm: b.heightCm !== undefined ? Number(b.heightCm).toFixed(2) : null,
        chestCm: b.chestCm !== undefined ? Number(b.chestCm).toFixed(2) : null,
        waistCm: b.waistCm !== undefined ? Number(b.waistCm).toFixed(2) : null,
        hipCm: b.hipCm !== undefined ? Number(b.hipCm).toFixed(2) : null,
        armCm: b.armCm !== undefined ? Number(b.armCm).toFixed(2) : null,
        bodyFatPercent: b.bodyFatPercent !== undefined ? Number(b.bodyFatPercent).toFixed(2) : null,
        fitnessGoal: b.fitnessGoal?.trim() || member.fitnessGoal,
        progressNotes: b.progressNotes?.trim() || '',
        beforePhotoId,
        progressPhotoId,
        recordedByUserId: req.authUser!.id,
      })
      .returning();

    res.status(201).json({ record: created });
  } catch (err) {
    handleRouteError(res, err, 'Failed to save fitness progress.');
  }
});

gymRouter.get('/expenses', requireRole('SUPER_ADMIN', 'GYM_OWNER'), async (req: AuthRequest, res) => {
  try {
    const gymId = getEffectiveGymId(req);
    const month =
      typeof req.query['month'] === 'string' ? req.query['month'] : getTodayISO().slice(0, 7);

    const [allExpenses, allPayments] = await Promise.all([
      db.select().from(expenses).where(eq(expenses.gymId, gymId)).orderBy(desc(expenses.expenseDate)),
      db.select().from(payments).where(eq(payments.gymId, gymId)),
    ]);

    const monthlyExpensesList = allExpenses.filter((e) => e.expenseDate.startsWith(month));
    const monthlyIncome = allPayments
      .filter((p) => p.paymentDate.startsWith(month))
      .reduce((s, p) => s + Number(p.amount || 0), 0);
    const monthlyExpensesTotal = monthlyExpensesList.reduce((s, e) => s + Number(e.amount || 0), 0);

    res.json({
      month,
      expenses: allExpenses,
      monthlySummary: {
        monthlyIncome,
        monthlyExpenses: monthlyExpensesTotal,
        estimatedOperatingProfit: Number((monthlyIncome - monthlyExpensesTotal).toFixed(2)),
        note: 'Estimated operating profit is computed separately from actual bank/cash balance.',
      },
    });
  } catch (err) {
    handleRouteError(res, err, 'Failed to load expenses.');
  }
});

gymRouter.post('/expenses', requireRole('SUPER_ADMIN', 'GYM_OWNER'), async (req: AuthRequest, res) => {
  try {
    const gymId = getEffectiveGymId(req);
    const { category, title, amount, expenseDate, paymentMethod, notes } = req.body as {
      category?: string;
      title?: string;
      amount?: number;
      expenseDate?: string;
      paymentMethod?: string;
      notes?: string;
    };

    if (!category || !title?.trim() || !amount || Number(amount) <= 0) {
      res.status(400).json({ error: 'Category, title, and positive amount are required.' });
      return;
    }

    const [expense] = await db
      .insert(expenses)
      .values({
        gymId,
        category,
        title: title.trim(),
        amount: Number(amount).toFixed(2),
        expenseDate: expenseDate || getTodayISO(),
        paymentMethod: paymentMethod || 'Bank Transfer',
        notes: notes?.trim() || '',
        recordedByUserId: req.authUser!.id,
        recordedByName: req.authUser!.name,
      })
      .returning();

    await logActivity({
      gymId,
      userId: req.authUser!.id,
      userName: req.authUser!.name,
      userRole: req.authUser!.role,
      activityType: 'EXPENSE_RECORDED',
      updatedValue: `${expense.category}: ${expense.title} (₹${expense.amount})`,
      description: `Recorded expense ${expense.title} of ₹${expense.amount}`,
    });

    res.status(201).json({ expense });
  } catch (err) {
    handleRouteError(res, err, 'Failed to record expense.');
  }
});

gymRouter.get('/reports', requireRole('SUPER_ADMIN', 'GYM_OWNER'), async (req: AuthRequest, res) => {
  try {
    const gymId = getEffectiveGymId(req);
    const today = getTodayISO();
    const weekAgo = new Date(Date.now() - 6 * 86_400_000).toISOString().slice(0, 10);
    const monthPrefix = today.slice(0, 7);

    const [allPayments, allMemberships, allMembers, allTrainers, allRenewals] = await Promise.all([
      db.select().from(payments).where(eq(payments.gymId, gymId)).orderBy(desc(payments.id)),
      db.select().from(memberships).where(eq(memberships.gymId, gymId)),
      db.select().from(gymMembers).where(eq(gymMembers.gymId, gymId)),
      db.select().from(trainers).where(eq(trainers.gymId, gymId)),
      db.select().from(renewals).where(eq(renewals.gymId, gymId)),
    ]);

    const dailyCollection = allPayments
      .filter((p) => p.paymentDate === today)
      .reduce((s, p) => s + Number(p.amount || 0), 0);
    const weeklyCollection = allPayments
      .filter((p) => p.paymentDate >= weekAgo && p.paymentDate <= today)
      .reduce((s, p) => s + Number(p.amount || 0), 0);
    const monthlyCollection = allPayments
      .filter((p) => p.paymentDate.startsWith(monthPrefix))
      .reduce((s, p) => s + Number(p.amount || 0), 0);
    const renewalRevenue = allPayments
      .filter((p) => p.renewalId !== null)
      .reduce((s, p) => s + Number(p.amount || 0), 0);
    const totalPending = allMemberships
      .filter((m) => m.status !== 'superseded')
      .reduce((s, m) => s + Number(m.pendingAmount || 0), 0);

    // Package-wise revenue
    const pkgRevenueMap = new Map<string, number>();
    const msMap = new Map(allMemberships.map((m) => [m.id, m.packageName]));
    for (const p of allPayments) {
      const pkgName = msMap.get(p.membershipId) || 'Other';
      pkgRevenueMap.set(pkgName, (pkgRevenueMap.get(pkgName) || 0) + Number(p.amount || 0));
    }
    const packageWiseRevenue = Array.from(pkgRevenueMap.entries()).map(([packageName, amount]) => ({
      packageName,
      amount,
    }));

    // Trainer-wise registrations
    const trainerWiseRegistrations = allTrainers.map((t) => ({
      trainerName: t.name,
      registrations: t.userId ? allMembers.filter((m) => m.registeredByUserId === t.userId).length : 0,
      renewals: t.userId ? allRenewals.filter((r) => r.processedByUserId === t.userId).length : 0,
    }));

    const memberMap = new Map(allMembers.map((m) => [m.id, m.fullName]));

    res.json({
      summary: {
        dailyCollection,
        weeklyCollection,
        monthlyCollection,
        totalPending,
        renewalRevenue,
      },
      packageWiseRevenue,
      trainerWiseRegistrations,
      paymentHistory: allPayments.map((p) => ({
        ...p,
        memberName: memberMap.get(p.memberId) || 'Member',
      })),
    });
  } catch (err) {
    handleRouteError(res, err, 'Failed to load financial reports.');
  }
});

gymRouter.get('/reports/export-data', async (req: AuthRequest, res) => {
  try {
    const gymId = getEffectiveGymId(req);
    const today = getTodayISO();

    const [[gym], allMembers, allMemberships, allTrainers, allPackages, allPayments] = await Promise.all([
      db.select().from(gyms).where(eq(gyms.id, gymId)).limit(1),
      db.select().from(gymMembers).where(eq(gymMembers.gymId, gymId)).orderBy(desc(gymMembers.joiningDate), desc(gymMembers.id)),
      db.select().from(memberships).where(eq(memberships.gymId, gymId)),
      db.select().from(trainers).where(eq(trainers.gymId, gymId)),
      db.select().from(membershipPackages).where(eq(membershipPackages.gymId, gymId)),
      db.select().from(payments).where(eq(payments.gymId, gymId)).orderBy(desc(payments.id)),
    ]);

    if (!gym) {
      res.status(404).json({ error: 'Gym not found.' });
      return;
    }

    const trainerMap = new Map(allTrainers.map((t) => [t.id, t.name]));
    const pkgPriceMap = new Map(allPackages.map((p) => [p.id, Number(p.price || 0)]));
    const latestMsMap = new Map<number, (typeof allMemberships)[number]>();
    for (const ms of allMemberships) {
      if (ms.status === 'superseded') continue;
      latestMsMap.set(ms.memberId, ms);
    }

    const memberMap = new Map(allMembers.map((m) => [m.id, m]));

    const exportMembers = allMembers.map((m) => {
      const ms = latestMsMap.get(m.id);
      const urgency = ms ? getRemainingDaysAndUrgency(ms.expiryDate, today) : null;
      const computedStatus = ms ? (urgency?.isExpired ? 'expired' : 'active') : m.status;
      return {
        ...m,
        photoId: null,
        assignedTrainerName: m.assignedTrainerId
          ? trainerMap.get(m.assignedTrainerId) || 'Unassigned'
          : 'Unassigned',
        packageName: ms?.packageName ?? 'No Package',
        packagePrice: ms?.packageId ? pkgPriceMap.get(ms.packageId) ?? Number(ms.totalPrice || 0) : Number(ms?.totalPrice || 0),
        startDate: ms?.startDate ?? m.joiningDate,
        expiryDate: ms?.expiryDate ?? '-',
        totalFees: Number(ms?.finalPayable ?? 0),
        paidFees: Number(ms?.paidAmount ?? 0),
        pendingFees: Number(ms?.pendingAmount ?? 0),
        computedStatus,
        remainingDays: urgency?.remainingDays ?? null,
        urgency,
      };
    });

    const mappedPayments = allPayments.map((p) => {
      const m = memberMap.get(p.memberId);
      return {
        ...p,
        memberName: m?.fullName || 'Member',
        memberCode: m?.memberCode || '',
        memberMobile: m?.mobile || '',
      };
    });

    res.json({
      generatedAt: new Date().toISOString(),
      today,
      gym,
      allMembers: exportMembers,
      todayPayments: mappedPayments.filter((p) => p.paymentDate === today),
      allPayments: mappedPayments,
    });
  } catch (err) {
    handleRouteError(res, err, 'Failed to export gym data.');
  }
});

gymRouter.get('/settings', requireRole('SUPER_ADMIN', 'GYM_OWNER'), async (req: AuthRequest, res) => {
  try {
    const gymId = getEffectiveGymId(req);
    const [gym] = await db.select().from(gyms).where(eq(gyms.id, gymId)).limit(1);
    const [settings] = await db.select().from(gymSettings).where(eq(gymSettings.gymId, gymId)).limit(1);
    res.json({
      gym,
      settings,
      changeRequests: settings ? JSON.parse(settings.changeRequestsJson || '[]') : [],
    });
  } catch (err) {
    handleRouteError(res, err, 'Failed to load gym settings.');
  }
});

gymRouter.post('/settings/request-change', requireRole('SUPER_ADMIN', 'GYM_OWNER'), async (req: AuthRequest, res) => {
  try {
    const gymId = getEffectiveGymId(req);
    const { field, requestedValue, reason } = req.body as {
      field?: string;
      requestedValue?: string;
      reason?: string;
    };
    if (!field?.trim() || !requestedValue?.trim()) {
      res.status(400).json({ error: 'Field and requested value are required.' });
      return;
    }

    const [settings] = await db
      .select()
      .from(gymSettings)
      .where(eq(gymSettings.gymId, gymId))
      .limit(1);
    const current = settings ? (JSON.parse(settings.changeRequestsJson || '[]') as unknown[]) : [];
    const newReq = {
      id: crypto.randomUUID(),
      field: field.trim(),
      requestedValue: requestedValue.trim(),
      reason: reason?.trim() || '',
      requestedBy: req.authUser!.name,
      requestedAt: new Date().toISOString(),
      status: 'pending',
    };
    const updatedList = [newReq, ...current];

    if (settings) {
      await db
        .update(gymSettings)
        .set({ changeRequestsJson: JSON.stringify(updatedList), updatedAt: new Date() })
        .where(eq(gymSettings.gymId, gymId));
    }

    await logActivity({
      gymId,
      userId: req.authUser!.id,
      userName: req.authUser!.name,
      userRole: req.authUser!.role,
      activityType: 'SETTINGS_CHANGE_REQUESTED',
      updatedValue: `${field}: ${requestedValue}`,
      description: `Gym owner requested change to ${field}`,
    });

    res.status(201).json({ requests: updatedList });
  } catch (err) {
    handleRouteError(res, err, 'Failed to submit change request.');
  }
});
