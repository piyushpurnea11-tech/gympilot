import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildReminderKey,
  calculateAgeFromDob,
  calculateExpiryDate,
  calculateFinancialSummary,
  calculateRenewalStartDate,
  classifyDueTodayMembers,
  computeNotificationTrigger,
  computeOperatingProfit,
  getRemainingDaysAndUrgency,
  isValidMobile,
  normalizeMobile,
  slugifyGymName,
  summarizeRunningRecords,
} from './gymLogic';
import { DEFAULT_WEBSITE_PALETTE, mergeWebsiteThemeAndCopy } from './websiteConfig';

test('calculateExpiryDate handles calendar months and end-of-month clamping', () => {
  assert.equal(calculateExpiryDate('2026-01-01', 1, 'months', 'calendar_month'), '2026-02-01');
  assert.equal(calculateExpiryDate('2026-01-31', 1, 'months', 'calendar_month'), '2026-02-28');
  assert.equal(calculateExpiryDate('2026-01-01', 1, 'months', '30_days'), '2026-01-31');
  assert.equal(calculateExpiryDate('2026-01-01', 1, 'years', 'calendar_month'), '2027-01-01');
  assert.equal(calculateExpiryDate('2026-03-10', 14, 'days', 'calendar_month'), '2026-03-24');
});

test('calculateRenewalStartDate respects gym renewal policy', () => {
  assert.equal(calculateRenewalStartDate('2026-03-10', '2026-03-20', 'after_expiry'), '2026-03-20');
  assert.equal(calculateRenewalStartDate('2026-03-10', '2026-03-20', 'immediate'), '2026-03-10');
  assert.equal(calculateRenewalStartDate('2026-03-25', '2026-03-20', 'after_expiry'), '2026-03-25');
});

test('getRemainingDaysAndUrgency maps exact color tiers', () => {
  assert.equal(getRemainingDaysAndUrgency('2026-03-20', '2026-03-10').statusKey, 'green');
  assert.equal(getRemainingDaysAndUrgency('2026-03-17', '2026-03-10').statusKey, 'yellow');
  assert.equal(getRemainingDaysAndUrgency('2026-03-13', '2026-03-10').statusKey, 'yellow');
  assert.equal(getRemainingDaysAndUrgency('2026-03-12', '2026-03-10').statusKey, 'orange');
  assert.equal(getRemainingDaysAndUrgency('2026-03-11', '2026-03-10').statusKey, 'orange');
  assert.equal(getRemainingDaysAndUrgency('2026-03-10', '2026-03-10').statusKey, 'red');
  assert.equal(getRemainingDaysAndUrgency('2026-03-08', '2026-03-10').statusKey, 'grey');
});

test('calculateFinancialSummary validates and computes balances', () => {
  const res = calculateFinancialSummary(3000, 500, 1500);
  assert.deepEqual(res, {
    totalPrice: 3000,
    discountAmount: 500,
    finalPayable: 2500,
    paidAmount: 1500,
    pendingAmount: 1000,
  });
  assert.throws(() => calculateFinancialSummary(1000, 1200, 0));
  assert.throws(() => calculateFinancialSummary(1000, 0, 1500));
});

test('computeNotificationTrigger & buildReminderKey prevent duplicates', () => {
  assert.equal(computeNotificationTrigger('2026-03-17', '2026-03-10'), '7_days_before');
  assert.equal(computeNotificationTrigger('2026-03-13', '2026-03-10'), '3_days_before');
  assert.equal(computeNotificationTrigger('2026-03-12', '2026-03-10'), '2_days_before');
  assert.equal(computeNotificationTrigger('2026-03-11', '2026-03-10'), '1_day_before');
  assert.equal(computeNotificationTrigger('2026-03-10', '2026-03-10'), 'on_expiry');
  assert.equal(computeNotificationTrigger('2026-03-07', '2026-03-10'), '3_days_after');
  assert.equal(computeNotificationTrigger('2026-03-15', '2026-03-10'), null);
  assert.equal(buildReminderKey(42, '7_days_before'), 'mship_42_7_days_before');
});

test('mobile normalization and operating profit helpers', () => {
  assert.equal(normalizeMobile('+91 98765-43210'), '9876543210');
  assert.equal(isValidMobile('9876543210'), true);
  assert.equal(isValidMobile('12345'), false);
  assert.equal(computeOperatingProfit(120000, 45000), 75000);
  assert.equal(slugifyGymName('Aesthetics Gym Purnea'), 'aesthetics-gym-purnea');
});

test('calculateAgeFromDob computes exact age and handles legacy strings', () => {
  assert.equal(calculateAgeFromDob('2000-05-15', '2026-06-01'), 26);
  assert.equal(calculateAgeFromDob('2000-05-15', '2026-05-01'), 25);
  assert.equal(calculateAgeFromDob('25 yrs', '2026-05-01'), null);
  assert.equal(calculateAgeFromDob('', '2026-05-01'), null);
});

test('mergeWebsiteThemeAndCopy applies defaults and partial overrides safely', () => {
  const defaults = mergeWebsiteThemeAndCopy(null, 'A3 FITNESS', '#38BDF8');
  assert.equal(defaults.palette.accent, '#38BDF8');
  assert.equal(defaults.palette.background, DEFAULT_WEBSITE_PALETTE.background);
  assert.equal(defaults.copy.about.pageHeading, 'About A3 FITNESS');

  const custom = mergeWebsiteThemeAndCopy(
    JSON.stringify({
      palette: { accent: '#FF4757', background: '#111111' },
      copy: { membership: { admissionFeeAmount: '500' } },
    }),
    'A3 FITNESS',
  );
  assert.equal(custom.palette.accent, '#FF4757');
  assert.equal(custom.palette.background, '#111111');
  assert.equal(custom.copy.membership.admissionFeeAmount, '500');
  assert.equal(custom.copy.home.heroCtaText, 'Join Now');

  const malformed = mergeWebsiteThemeAndCopy('{invalid-json', 'A3 FITNESS');
  assert.equal(malformed.copy.join.pageHeading, 'Join A3 FITNESS');
});

test('classifyDueTodayMembers and summarizeRunningRecords categorize and sum accurately', () => {
  const sample = [
    {
      id: 1,
      memberCode: 'MEM-1',
      fullName: 'Aarav',
      mobile: '9876543210',
      joiningDate: '2026-02-10',
      packageName: 'Monthly',
      packagePrice: 1200,
      startDate: '2026-02-10',
      expiryDate: '2026-03-10', // Expires today
      totalFees: 1200,
      paidFees: 1200,
      pendingFees: 0,
    },
    {
      id: 2,
      memberCode: 'MEM-2',
      fullName: 'Rohan',
      mobile: '9876543211',
      joiningDate: '2026-01-01',
      packageName: 'Quarterly',
      packagePrice: 3000,
      startDate: '2026-01-01',
      expiryDate: '2026-03-05', // Ended 5d ago
      totalFees: 3000,
      paidFees: 3000,
      pendingFees: 0,
    },
    {
      id: 3,
      memberCode: 'MEM-3',
      fullName: 'Kiran',
      mobile: '9876543212',
      joiningDate: '2026-03-01',
      packageName: 'Monthly',
      packagePrice: 1200,
      startDate: '2026-03-01',
      expiryDate: '2026-04-01', // Active with pending fee
      totalFees: 1200,
      paidFees: 700,
      pendingFees: 500,
    },
    {
      id: 4,
      memberCode: 'MEM-4',
      fullName: 'Vikram',
      mobile: '9876543213',
      joiningDate: '2026-03-01',
      packageName: 'Annual',
      packagePrice: 10000,
      startDate: '2026-03-01',
      expiryDate: '2027-03-01', // Fully paid active
      totalFees: 10000,
      paidFees: 10000,
      pendingFees: 0,
    },
  ];

  const due = classifyDueTodayMembers(sample, '2026-03-10');
  assert.equal(due.expiringTodayCount, 1);
  assert.equal(due.overdueCount, 1);
  assert.equal(due.pendingBalanceCount, 1);
  assert.equal(due.dueMembers.length, 3);
  assert.equal(due.dueMembers[0].dueCategory, 'Expires Today');
  assert.equal(due.dueMembers[1].dueCategory, 'Expired / Overdue');
  assert.equal(due.dueMembers[2].dueCategory, 'Pending Balance');
  assert.equal(due.totalEstimatedDue, 4700);

  const summary = summarizeRunningRecords(sample, '2026-03-10');
  assert.deepEqual(summary, {
    totalMembers: 4,
    activeMembers: 3,
    endedMembers: 1,
    totalBilled: 15400,
    totalCollected: 14900,
    totalPending: 500,
  });
});
