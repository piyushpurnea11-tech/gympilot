export type DurationType = 'days' | 'months' | 'years';
export type MonthDaysPolicy = 'calendar_month' | '30_days';
export type RenewalPolicy = 'immediate' | 'after_expiry';

export type ExpiryUrgency = {
  remainingDays: number;
  statusKey: 'green' | 'yellow' | 'orange' | 'red' | 'grey';
  label: string;
  isExpired: boolean;
};

export type NotificationTriggerType =
  | '7_days_before'
  | '3_days_before'
  | '2_days_before'
  | '1_day_before'
  | 'on_expiry'
  | '3_days_after';

export function parseISODate(dateStr: string): { year: number; month: number; day: number } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) {
    throw new Error(`Invalid ISO date format: ${dateStr}`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    throw new Error(`Invalid calendar date: ${dateStr}`);
  }
  return { year, month, day };
}

export function formatISODateUTC(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTodayISO(): string {
  return formatISODateUTC(new Date());
}

export function diffDaysISO(targetDateStr: string, baseDateStr: string): number {
  const t = parseISODate(targetDateStr);
  const b = parseISODate(baseDateStr);
  const tMs = Date.UTC(t.year, t.month - 1, t.day);
  const bMs = Date.UTC(b.year, b.month - 1, b.day);
  return Math.round((tMs - bMs) / 86_400_000);
}

export function calculateExpiryDate(
  startDateStr: string,
  durationValue: number,
  durationType: DurationType,
  monthDaysPolicy: MonthDaysPolicy = 'calendar_month',
): string {
  if (!Number.isFinite(durationValue) || durationValue <= 0) {
    throw new Error('Duration must be a positive number.');
  }
  const { year, month, day } = parseISODate(startDateStr);

  if (durationType === 'days') {
    const dt = new Date(Date.UTC(year, month - 1, day + durationValue));
    return formatISODateUTC(dt);
  }

  if (durationType === 'months') {
    if (monthDaysPolicy === '30_days') {
      const dt = new Date(Date.UTC(year, month - 1, day + durationValue * 30));
      return formatISODateUTC(dt);
    }
    const targetTotalMonths = year * 12 + (month - 1) + durationValue;
    const targetYear = Math.floor(targetTotalMonths / 12);
    const targetMonthZero = targetTotalMonths % 12;
    const daysInTargetMonth = new Date(Date.UTC(targetYear, targetMonthZero + 1, 0)).getUTCDate();
    const clampedDay = Math.min(day, daysInTargetMonth);
    return formatISODateUTC(new Date(Date.UTC(targetYear, targetMonthZero, clampedDay)));
  }

  // years
  if (monthDaysPolicy === '30_days') {
    const dt = new Date(Date.UTC(year, month - 1, day + durationValue * 365));
    return formatISODateUTC(dt);
  }
  const targetYear = year + durationValue;
  const daysInTargetMonth = new Date(Date.UTC(targetYear, month, 0)).getUTCDate();
  const clampedDay = Math.min(day, daysInTargetMonth);
  return formatISODateUTC(new Date(Date.UTC(targetYear, month - 1, clampedDay)));
}

export function calculateRenewalStartDate(
  todayStr: string,
  currentExpiryStr: string | null,
  renewalPolicy: RenewalPolicy,
): string {
  if (!currentExpiryStr || renewalPolicy === 'immediate') {
    return todayStr;
  }
  const remaining = diffDaysISO(currentExpiryStr, todayStr);
  if (remaining > 0) {
    return currentExpiryStr;
  }
  return todayStr;
}

export function getRemainingDaysAndUrgency(
  expiryDateStr: string,
  todayStr: string = getTodayISO(),
): ExpiryUrgency {
  const remainingDays = diffDaysISO(expiryDateStr, todayStr);

  if (remainingDays > 7) {
    return {
      remainingDays,
      statusKey: 'green',
      label: `${remainingDays} days left`,
      isExpired: false,
    };
  }
  if (remainingDays >= 3) {
    return {
      remainingDays,
      statusKey: 'yellow',
      label: `${remainingDays} days left`,
      isExpired: false,
    };
  }
  if (remainingDays >= 1) {
    return {
      remainingDays,
      statusKey: 'orange',
      label: remainingDays === 1 ? '1 day left' : `${remainingDays} days left`,
      isExpired: false,
    };
  }
  if (remainingDays === 0) {
    return {
      remainingDays: 0,
      statusKey: 'red',
      label: 'Expiring today',
      isExpired: false,
    };
  }
  return {
    remainingDays,
    statusKey: 'grey',
    label: `Expired ${Math.abs(remainingDays)}d ago`,
    isExpired: true,
  };
}

export function calculateFinancialSummary(
  totalPrice: number,
  discountAmount: number,
  paidAmount: number,
): {
  totalPrice: number;
  discountAmount: number;
  finalPayable: number;
  paidAmount: number;
  pendingAmount: number;
} {
  if (!Number.isFinite(totalPrice) || totalPrice < 0) {
    throw new Error('Total price must be a non-negative number.');
  }
  if (!Number.isFinite(discountAmount) || discountAmount < 0) {
    throw new Error('Discount cannot be negative.');
  }
  if (discountAmount > totalPrice) {
    throw new Error('Discount cannot exceed total package price.');
  }
  if (!Number.isFinite(paidAmount) || paidAmount < 0) {
    throw new Error('Paid amount cannot be negative.');
  }
  const finalPayable = Math.max(0, Number((totalPrice - discountAmount).toFixed(2)));
  if (paidAmount > finalPayable) {
    throw new Error('Paid amount cannot exceed final payable amount.');
  }
  const pendingAmount = Math.max(0, Number((finalPayable - paidAmount).toFixed(2)));
  return {
    totalPrice: Number(totalPrice.toFixed(2)),
    discountAmount: Number(discountAmount.toFixed(2)),
    finalPayable,
    paidAmount: Number(paidAmount.toFixed(2)),
    pendingAmount,
  };
}

export function computeNotificationTrigger(
  expiryDateStr: string,
  todayStr: string = getTodayISO(),
): NotificationTriggerType | null {
  const remaining = diffDaysISO(expiryDateStr, todayStr);
  if (remaining === 7) return '7_days_before';
  if (remaining === 3) return '3_days_before';
  if (remaining === 2) return '2_days_before';
  if (remaining === 1) return '1_day_before';
  if (remaining === 0) return 'on_expiry';
  if (remaining === -3) return '3_days_after';
  return null;
}

export function buildReminderKey(membershipId: number, trigger: NotificationTriggerType): string {
  return `mship_${membershipId}_${trigger}`;
}

export function computeOperatingProfit(totalIncome: number, totalExpenses: number): number {
  return Number((totalIncome - totalExpenses).toFixed(2));
}

export function normalizeMobile(mobile: string): string {
  const digits = mobile.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  return digits;
}

export function isValidMobile(mobile: string): boolean {
  const digits = normalizeMobile(mobile);
  return digits.length >= 10 && digits.length <= 15;
}

export function formatCurrencyINR(value: number | string): string {
  const num = typeof value === 'string' ? Number(value) : value;
  if (!Number.isFinite(num)) return '₹0';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(num);
}

export function slugifyGymName(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function calculateAgeFromDob(dobOrAge: string, todayStr: string = getTodayISO()): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec((dobOrAge || '').trim());
  if (!match) return null;
  try {
    const dob = parseISODate(dobOrAge);
    const today = parseISODate(todayStr);
    let age = today.year - dob.year;
    if (today.month < dob.month || (today.month === dob.month && today.day < dob.day)) {
      age -= 1;
    }
    return age >= 0 && age <= 120 ? age : null;
  } catch {
    return null;
  }
}

export interface RunningRecordInput {
  id: number;
  memberCode: string;
  fullName: string;
  mobile: string;
  joiningDate: string;
  packageName: string;
  packagePrice?: number;
  startDate: string;
  expiryDate: string;
  totalFees: number;
  paidFees: number;
  pendingFees: number;
  assignedTrainerName?: string;
  gymName?: string;
}

export interface DueTodayClassifiedMember extends RunningRecordInput {
  remainingDays: number | null;
  dueCategory: 'Expires Today' | 'Expired / Overdue' | 'Pending Balance';
  dueAmount: number;
}

export function classifyDueTodayMembers(
  members: RunningRecordInput[],
  todayStr: string = getTodayISO(),
): {
  dueMembers: DueTodayClassifiedMember[];
  expiringTodayCount: number;
  overdueCount: number;
  pendingBalanceCount: number;
  totalEstimatedDue: number;
} {
  const dueMembers: DueTodayClassifiedMember[] = [];
  let expiringTodayCount = 0;
  let overdueCount = 0;
  let pendingBalanceCount = 0;
  let totalEstimatedDue = 0;

  for (const m of members) {
    let remainingDays: number | null = null;
    if (m.expiryDate && /^\d{4}-\d{2}-\d{2}$/.test(m.expiryDate)) {
      try {
        remainingDays = diffDaysISO(m.expiryDate, todayStr);
      } catch {
        remainingDays = null;
      }
    }

    const pending = Math.max(0, Number(m.pendingFees || 0));
    const renewalEstimate = Number(m.packagePrice ?? m.totalFees ?? 0);

    if (remainingDays === 0) {
      const dueAmount = Number((pending > 0 ? pending : renewalEstimate).toFixed(2));
      expiringTodayCount += 1;
      totalEstimatedDue += dueAmount;
      dueMembers.push({
        ...m,
        remainingDays,
        dueCategory: 'Expires Today',
        dueAmount,
      });
    } else if (remainingDays !== null && remainingDays < 0) {
      const dueAmount = Number((pending > 0 ? pending : renewalEstimate).toFixed(2));
      overdueCount += 1;
      totalEstimatedDue += dueAmount;
      dueMembers.push({
        ...m,
        remainingDays,
        dueCategory: 'Expired / Overdue',
        dueAmount,
      });
    } else if (pending > 0) {
      pendingBalanceCount += 1;
      totalEstimatedDue += pending;
      dueMembers.push({
        ...m,
        remainingDays,
        dueCategory: 'Pending Balance',
        dueAmount: Number(pending.toFixed(2)),
      });
    }
  }

  const orderWeight: Record<DueTodayClassifiedMember['dueCategory'], number> = {
    'Expires Today': 0,
    'Expired / Overdue': 1,
    'Pending Balance': 2,
  };

  dueMembers.sort((a, b) => {
    const wDiff = orderWeight[a.dueCategory] - orderWeight[b.dueCategory];
    if (wDiff !== 0) return wDiff;
    return (a.remainingDays ?? 9999) - (b.remainingDays ?? 9999);
  });

  return {
    dueMembers,
    expiringTodayCount,
    overdueCount,
    pendingBalanceCount,
    totalEstimatedDue: Number(totalEstimatedDue.toFixed(2)),
  };
}

export function summarizeRunningRecords(
  members: RunningRecordInput[],
  todayStr: string = getTodayISO(),
): {
  totalMembers: number;
  activeMembers: number;
  endedMembers: number;
  totalBilled: number;
  totalCollected: number;
  totalPending: number;
} {
  let activeMembers = 0;
  let endedMembers = 0;
  let totalBilled = 0;
  let totalCollected = 0;
  let totalPending = 0;

  for (const m of members) {
    totalBilled += Number(m.totalFees || 0);
    totalCollected += Number(m.paidFees || 0);
    totalPending += Number(m.pendingFees || 0);

    if (m.expiryDate && /^\d{4}-\d{2}-\d{2}$/.test(m.expiryDate)) {
      try {
        const remaining = diffDaysISO(m.expiryDate, todayStr);
        if (remaining < 0) endedMembers += 1;
        else activeMembers += 1;
      } catch {
        activeMembers += 1;
      }
    } else {
      activeMembers += 1;
    }
  }

  return {
    totalMembers: members.length,
    activeMembers,
    endedMembers,
    totalBilled: Number(totalBilled.toFixed(2)),
    totalCollected: Number(totalCollected.toFixed(2)),
    totalPending: Number(totalPending.toFixed(2)),
  };
}
