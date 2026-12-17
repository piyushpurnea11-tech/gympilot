import { and, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  activityLogs,
  gymMembers,
  gymSettings,
  gyms,
  memberships,
  notifications,
} from '../db/schema.ts';
import {
  buildReminderKey,
  computeNotificationTrigger,
  getTodayISO,
} from '../utils/gymLogic.ts';

export async function logActivity(params: {
  gymId?: number | null;
  gymName?: string;
  userId?: number | null;
  userName: string;
  userRole: string;
  activityType: string;
  memberId?: number | null;
  memberName?: string;
  previousValue?: string;
  updatedValue?: string;
  description: string;
}) {
  const now = new Date();
  const activityDate = now.toISOString().slice(0, 10);
  const activityTime = now.toTimeString().slice(0, 8);
  let resolvedGymName = params.gymName || 'PR CREATIONS Platform';
  if (params.gymId && !params.gymName) {
    const [g] = await db.select({ name: gyms.name }).from(gyms).where(eq(gyms.id, params.gymId)).limit(1);
    if (g) resolvedGymName = g.name;
  }

  await db.insert(activityLogs).values({
    gymId: params.gymId ?? null,
    gymName: resolvedGymName,
    userId: params.userId ?? null,
    userName: params.userName,
    userRole: params.userRole,
    activityType: params.activityType,
    memberId: params.memberId ?? null,
    memberName: params.memberName ?? '',
    previousValue: params.previousValue ?? '',
    updatedValue: params.updatedValue ?? '',
    description: params.description,
    activityDate,
    activityTime,
  });
}

const TRIGGER_LABELS: Record<string, string> = {
  '7_days_before': '7 Days Before Expiry',
  '3_days_before': '3 Days Before Expiry',
  '2_days_before': '2 Days Before Expiry',
  '1_day_before': '1 Day Before Expiry',
  on_expiry: 'Expiring Today',
  '3_days_after': '3 Days Past Expiry',
};

export async function runNotificationEngine(targetGymId?: number | null): Promise<number> {
  const today = getTodayISO();
  const conditions = [eq(memberships.status, 'active')];
  if (targetGymId) {
    conditions.push(eq(memberships.gymId, targetGymId));
  }

  // Also check recently expired memberships for 3_days_after
  const allMemberships = targetGymId
    ? await db
        .select({
          membership: memberships,
          memberName: gymMembers.fullName,
          memberMobile: gymMembers.mobile,
        })
        .from(memberships)
        .innerJoin(gymMembers, eq(memberships.memberId, gymMembers.id))
        .where(eq(memberships.gymId, targetGymId))
    : await db
        .select({
          membership: memberships,
          memberName: gymMembers.fullName,
          memberMobile: gymMembers.mobile,
        })
        .from(memberships)
        .innerJoin(gymMembers, eq(memberships.memberId, gymMembers.id));

  let createdCount = 0;

  for (const row of allMemberships) {
    const m = row.membership;
    if (m.status === 'superseded') continue;

    // Auto-update expired membership status
    if (m.expiryDate < today && m.status === 'active') {
      await db
        .update(memberships)
        .set({ status: 'expired', updatedAt: new Date() })
        .where(eq(memberships.id, m.id));
      await db
        .update(gymMembers)
        .set({ status: 'expired', updatedAt: new Date() })
        .where(eq(gymMembers.id, m.memberId));
    }

    const trigger = computeNotificationTrigger(m.expiryDate, today);
    if (!trigger) continue;

    const reminderKey = buildReminderKey(m.id, trigger);
    const [settings] = await db
      .select()
      .from(gymSettings)
      .where(eq(gymSettings.gymId, m.gymId))
      .limit(1);

    const deliveryMethod = settings?.whatsappApiConfigured
      ? 'whatsapp'
      : settings?.emailNotificationsEnabled
        ? 'in_app_and_email'
        : 'in_app';

    const label = TRIGGER_LABELS[trigger] || trigger;
    const title = `${label}: ${row.memberName}`;
    const message = `${row.memberName} (${row.memberMobile}) — ${m.packageName} expires on ${m.expiryDate}.`;

    const inserted = await db
      .insert(notifications)
      .values({
        gymId: m.gymId,
        memberId: m.memberId,
        membershipId: m.id,
        reminderKey,
        notificationType: trigger,
        title,
        message,
        deliveryMethod,
        status: 'unread',
        scheduledForDate: today,
      })
      .onConflictDoNothing({ target: notifications.reminderKey })
      .returning({ id: notifications.id });

    if (inserted.length > 0) {
      createdCount += 1;
    }
  }

  return createdCount;
}

export function getDateRangeBounds(
  preset: string,
  customStart?: string,
  customEnd?: string,
): { startDate: string; endDate: string } {
  const now = new Date();
  const toISO = (d: Date) => d.toISOString().slice(0, 10);
  const endDate = toISO(now);

  if (preset === 'today') {
    return { startDate: endDate, endDate };
  }
  if (preset === '7d') {
    const start = new Date(now);
    start.setUTCDate(start.getUTCDate() - 6);
    return { startDate: toISO(start), endDate };
  }
  if (preset === '30d') {
    const start = new Date(now);
    start.setUTCDate(start.getUTCDate() - 29);
    return { startDate: toISO(start), endDate };
  }
  if (preset === 'this_month') {
    const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    return { startDate: toISO(start), endDate };
  }
  if (preset === 'prev_month') {
    const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
    const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 0));
    return { startDate: toISO(start), endDate: toISO(end) };
  }
  if (preset === 'custom' && customStart && customEnd) {
    return { startDate: customStart, endDate: customEnd };
  }
  // Default all-time 365 days
  const start = new Date(now);
  start.setUTCFullYear(start.getUTCFullYear() - 1);
  return { startDate: toISO(start), endDate };
}

export function generateUniqueCode(prefix: string): string {
  const rand = Math.floor(1000 + Math.random() * 9000);
  const ts = Date.now().toString().slice(-4);
  return `${prefix}-${ts}${rand}`;
}

export function requireParamInt(value: string | string[] | undefined): number | null {
  if (typeof value !== 'string') return null;
  const num = Number(value);
  return Number.isInteger(num) && num > 0 ? num : null;
}

export async function getMemberActiveMembership(memberId: number, gymId: number) {
  const rows = await db
    .select()
    .from(memberships)
    .where(and(eq(memberships.memberId, memberId), eq(memberships.gymId, gymId)))
    .orderBy(memberships.id);
  return rows[rows.length - 1] ?? null;
}
