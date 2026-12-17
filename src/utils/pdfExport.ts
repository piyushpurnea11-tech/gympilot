import { jsPDF } from 'jspdf';
import type { GymExportData, MemberRow } from '../types/platform.ts';
import {
  calculateAgeFromDob,
  classifyDueTodayMembers,
  getTodayISO,
  slugifyGymName,
  summarizeRunningRecords,
} from './gymLogic.ts';

function formatRs(value: number | string | undefined | null): string {
  const num = Number(value || 0);
  if (!Number.isFinite(num)) return 'Rs. 0';
  return `Rs. ${Math.round(num).toLocaleString('en-IN')}`;
}

interface PdfColumn {
  header: string;
  width: number;
  align?: 'left' | 'right';
}

function drawReportHeader(
  doc: jsPDF,
  title: string,
  subtitle: string,
  summaryLines: string[],
): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  doc.setFillColor(18, 20, 26);
  doc.rect(0, 0, pageWidth, 26, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(255, 255, 255);
  doc.text(title, 12, 12);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(190, 210, 140);
  doc.text(subtitle, 12, 20);

  let y = 34;
  doc.setFontSize(9.5);
  doc.setTextColor(35, 38, 45);
  for (const line of summaryLines) {
    doc.text(line, 12, y);
    y += 5.5;
  }
  return y + 3;
}

function drawPaginatedTable(
  doc: jsPDF,
  startY: number,
  sectionTitle: string,
  columns: PdfColumn[],
  rows: Array<Array<string>>,
): number {
  const pageHeight = doc.internal.pageSize.getHeight();
  const pageWidth = doc.internal.pageSize.getWidth();
  let y = startY;

  const ensureSpace = (needed: number, repeatHeaders: boolean) => {
    if (y + needed > pageHeight - 14) {
      doc.addPage();
      y = 16;
      if (repeatHeaders) {
        drawHeaderBar();
      }
    }
  };

  const drawHeaderBar = () => {
    doc.setFillColor(235, 240, 245);
    doc.rect(12, y - 4.5, pageWidth - 24, 7, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(20, 25, 32);
    let x = 13;
    for (const col of columns) {
      const label = col.header;
      if (col.align === 'right') {
        doc.text(label, x + col.width - 2, y, { align: 'right' });
      } else {
        doc.text(label, x, y);
      }
      x += col.width;
    }
    y += 5.5;
  };

  ensureSpace(18, false);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 18, 25);
  doc.text(sectionTitle, 12, y);
  y += 6.5;

  if (rows.length === 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(9);
    doc.setTextColor(100, 105, 115);
    doc.text('No records in this section.', 12, y);
    return y + 8;
  }

  drawHeaderBar();

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  for (let rIdx = 0; rIdx < rows.length; rIdx += 1) {
    const row = rows[rIdx];
    ensureSpace(7, true);
    if (rIdx % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(12, y - 4, pageWidth - 24, 5.8, 'F');
    }
    doc.setTextColor(30, 34, 42);
    let x = 13;
    columns.forEach((col, cIdx) => {
      const raw = String(row[cIdx] ?? '');
      const maxChars = Math.max(4, Math.floor(col.width / 1.85));
      const text = raw.length > maxChars ? `${raw.slice(0, maxChars - 2)}..` : raw;
      if (col.align === 'right') {
        doc.text(text, x + col.width - 2, y, { align: 'right' });
      } else {
        doc.text(text, x, y);
      }
      x += col.width;
    });
    y += 5.8;
  }

  return y + 6;
}

function addPageFooters(doc: jsPDF, footerLabel: string) {
  const totalPages = doc.getNumberOfPages();
  const pageHeight = doc.internal.pageSize.getHeight();
  const pageWidth = doc.internal.pageSize.getWidth();
  for (let i = 1; i <= totalPages; i += 1) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(120, 125, 135);
    doc.text(footerLabel, 12, pageHeight - 6);
    doc.text(`Page ${i} of ${totalPages}`, pageWidth - 12, pageHeight - 6, { align: 'right' });
  }
}

const RUNNING_COLUMNS: PdfColumn[] = [
  { header: 'ID', width: 23 },
  { header: 'Member Name', width: 34 },
  { header: 'Mobile', width: 24 },
  { header: 'Age/DOB', width: 21 },
  { header: 'Admission', width: 21 },
  { header: 'Package', width: 30 },
  { header: 'Start Date', width: 21 },
  { header: 'Expiry Date', width: 21 },
  { header: 'Status', width: 20 },
  { header: 'Total', width: 18, align: 'right' },
  { header: 'Paid', width: 18, align: 'right' },
  { header: 'Pending', width: 18, align: 'right' },
  { header: 'Trainer', width: 24 },
];

function buildRunningRows(members: GymExportData['allMembers']): Array<Array<string>> {
  return members.map((m) => {
    const age = calculateAgeFromDob(m.dobOrAge);
    const dobText = age !== null ? `${age}y (${m.dobOrAge})` : m.dobOrAge || '-';
    return [
      m.memberCode,
      m.fullName,
      m.mobile,
      dobText,
      m.joiningDate,
      m.packageName || 'None',
      m.startDate || m.joiningDate,
      m.expiryDate || '-',
      m.computedStatus === 'expired' ? 'ENDED' : 'ACTIVE',
      formatRs(m.totalFees),
      formatRs(m.paidFees),
      formatRs(m.pendingFees),
      m.assignedTrainerName || 'Unassigned',
    ];
  });
}

export function exportTotalRunningRecordsPdf(data: GymExportData) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const summary = summarizeRunningRecords(data.allMembers, data.today);
  const endY = drawReportHeader(
    doc,
    `${data.gym.name} — Total Running Member Records`,
    `Gym Code: ${data.gym.gymCode} | Location: ${data.gym.location} | Generated: ${data.today}`,
    [
      `Total Members: ${summary.totalMembers}   |   Active Subscriptions: ${summary.activeMembers}   |   Ended Subscriptions: ${summary.endedMembers}`,
      `Total Billed: ${formatRs(summary.totalBilled)}   |   Total Collected: ${formatRs(summary.totalCollected)}   |   Total Pending: ${formatRs(summary.totalPending)}`,
    ],
  );

  drawPaginatedTable(
    doc,
    endY,
    `All Gym Members & Admission Records (${data.allMembers.length} total)`,
    RUNNING_COLUMNS,
    buildRunningRows(data.allMembers),
  );

  addPageFooters(doc, `${data.gym.name} (${data.gym.gymCode}) — PR CREATIONS Platform`);
  doc.save(`${slugifyGymName(data.gym.name) || 'gym'}-total-running-records-${data.today}.pdf`);
}

export function exportTodaysSubscriptionDuesPdf(data: GymExportData) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const dueInfo = classifyDueTodayMembers(data.allMembers, data.today);
  const todayCollectedTotal = data.todayPayments.reduce((s, p) => s + Number(p.amount || 0), 0);

  let y = drawReportHeader(
    doc,
    `${data.gym.name} — Today's Subscription Payment Sheet (${data.today})`,
    `Gym Code: ${data.gym.gymCode} | People Due to Pay Today & Collections Received Today`,
    [
      `Due to Pay Today: ${dueInfo.dueMembers.length} members (Expiring Today: ${dueInfo.expiringTodayCount} | Ended/Overdue: ${dueInfo.overdueCount} | Pending Fee: ${dueInfo.pendingBalanceCount})`,
      `Estimated Collectible Today: ${formatRs(dueInfo.totalEstimatedDue)}   |   Already Paid Today: ${data.todayPayments.length} receipts (${formatRs(todayCollectedTotal)})`,
    ],
  );

  y = drawPaginatedTable(
    doc,
    y,
    `1. Members Due for Subscription Payment / Renewal Today (${dueInfo.dueMembers.length})`,
    [
      { header: 'ID', width: 25 },
      { header: 'Member Name', width: 40 },
      { header: 'Mobile', width: 26 },
      { header: 'Admission', width: 23 },
      { header: 'Package', width: 34 },
      { header: 'Expiry Date', width: 24 },
      { header: 'Due Category', width: 34 },
      { header: 'Pending', width: 22, align: 'right' },
      { header: 'Est. Due Today', width: 26, align: 'right' },
      { header: 'Trainer', width: 25 },
    ],
    dueInfo.dueMembers.map((m) => [
      m.memberCode,
      m.fullName,
      m.mobile,
      m.joiningDate,
      m.packageName,
      m.expiryDate,
      m.dueCategory,
      formatRs(m.pendingFees),
      formatRs(m.dueAmount),
      m.assignedTrainerName || 'Unassigned',
    ]),
  );

  drawPaginatedTable(
    doc,
    y,
    `2. Subscription Payments Already Collected Today (${data.todayPayments.length})`,
    [
      { header: 'Receipt No', width: 34 },
      { header: 'Member Name', width: 48 },
      { header: 'Mobile', width: 30 },
      { header: 'Time', width: 24 },
      { header: 'Method', width: 28 },
      { header: 'Amount Paid', width: 30, align: 'right' },
      { header: 'Recorded By', width: 38 },
      { header: 'Notes', width: 42 },
    ],
    data.todayPayments.map((p) => [
      p.receiptNo,
      p.memberName || 'Member',
      p.memberMobile || '-',
      p.paymentTime,
      p.paymentMethod,
      formatRs(p.amount),
      p.recordedByName,
      p.notes || '-',
    ]),
  );

  addPageFooters(doc, `${data.gym.name} — Today's Subscription Report (${data.today})`);
  doc.save(`${slugifyGymName(data.gym.name) || 'gym'}-todays-subscription-payments-${data.today}.pdf`);
}

export function exportCompleteGymDataPdf(data: GymExportData) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const summary = summarizeRunningRecords(data.allMembers, data.today);
  const dueInfo = classifyDueTodayMembers(data.allMembers, data.today);
  const todayCollectedTotal = data.todayPayments.reduce((s, p) => s + Number(p.amount || 0), 0);

  let y = drawReportHeader(
    doc,
    `${data.gym.name} — Complete All-in-One Gym Records & Dues PDF`,
    `Gym Code: ${data.gym.gymCode} | Owner: ${data.gym.ownerName} | Location: ${data.gym.location} | Date: ${data.today}`,
    [
      `Running Members: ${summary.totalMembers} (Active: ${summary.activeMembers} | Ended: ${summary.endedMembers})   |   Due Today: ${dueInfo.dueMembers.length} (${formatRs(dueInfo.totalEstimatedDue)})`,
      `Total Billed: ${formatRs(summary.totalBilled)}   |   Collected: ${formatRs(summary.totalCollected)}   |   Pending: ${formatRs(summary.totalPending)}   |   Paid Today: ${formatRs(todayCollectedTotal)}`,
    ],
  );

  y = drawPaginatedTable(
    doc,
    y,
    `Section 1: All Running Member & Admission Records (${data.allMembers.length})`,
    RUNNING_COLUMNS,
    buildRunningRows(data.allMembers),
  );

  y = drawPaginatedTable(
    doc,
    y,
    `Section 2: People Due to Pay for Subscription Today (${dueInfo.dueMembers.length})`,
    [
      { header: 'ID', width: 25 },
      { header: 'Member Name', width: 42 },
      { header: 'Mobile', width: 28 },
      { header: 'Package', width: 38 },
      { header: 'Expiry Date', width: 26 },
      { header: 'Due Category', width: 36 },
      { header: 'Est. Due Today', width: 28, align: 'right' },
      { header: 'Trainer', width: 30 },
    ],
    dueInfo.dueMembers.map((m) => [
      m.memberCode,
      m.fullName,
      m.mobile,
      m.packageName,
      m.expiryDate,
      m.dueCategory,
      formatRs(m.dueAmount),
      m.assignedTrainerName || 'Unassigned',
    ]),
  );

  drawPaginatedTable(
    doc,
    y,
    `Section 3: Complete Payment Transaction Ledger (${data.allPayments.length})`,
    [
      { header: 'Receipt No', width: 34 },
      { header: 'Date', width: 26 },
      { header: 'Member Name', width: 48 },
      { header: 'Method', width: 28 },
      { header: 'Amount', width: 28, align: 'right' },
      { header: 'Recorded By', width: 38 },
      { header: 'Notes', width: 70 },
    ],
    data.allPayments.map((p) => [
      p.receiptNo,
      p.paymentDate,
      p.memberName || 'Member',
      p.paymentMethod,
      formatRs(p.amount),
      p.recordedByName,
      p.notes || '-',
    ]),
  );

  addPageFooters(doc, `${data.gym.name} — Complete Export (${data.today}) — PR CREATIONS`);
  doc.save(`${slugifyGymName(data.gym.name) || 'gym'}-complete-all-data-${data.today}.pdf`);
}

export function exportAgencyAllMembersPdf(members: MemberRow[], mode: 'running' | 'due_today') {
  const today = getTodayISO();
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });

  const normalized = members.map((m) => ({
    id: m.id,
    memberCode: m.memberCode,
    fullName: m.fullName,
    mobile: m.mobile,
    joiningDate: m.joiningDate,
    packageName: m.packageName || 'None',
    packagePrice: Number(m.packagePrice ?? m.totalFees ?? 0),
    startDate: m.startDate || m.joiningDate,
    expiryDate: m.expiryDate || '-',
    totalFees: Number(m.totalFees ?? 0),
    paidFees: Number(m.paidFees ?? m.paidAmount ?? 0),
    pendingFees: Number(m.pendingFees ?? m.pendingAmount ?? 0),
    assignedTrainerName: m.assignedTrainerName || m.registeredByName || 'Unassigned',
    gymName: m.gymName || 'Gym',
  }));

  if (mode === 'due_today') {
    const due = classifyDueTodayMembers(normalized, today);
    const y = drawReportHeader(
      doc,
      `PR CREATIONS — Multi-Gym Today's Subscription Dues (${today})`,
      `Members across all gyms whose subscription ends today, is overdue, or has pending fee balance`,
      [
        `Total Due Today: ${due.dueMembers.length} (Expiring Today: ${due.expiringTodayCount} | Ended/Overdue: ${due.overdueCount} | Pending Fee: ${due.pendingBalanceCount})`,
        `Estimated Total Collectible Today: ${formatRs(due.totalEstimatedDue)}`,
      ],
    );
    drawPaginatedTable(
      doc,
      y,
      `Multi-Gym Subscription Dues (${due.dueMembers.length})`,
      [
        { header: 'Gym', width: 38 },
        { header: 'ID', width: 24 },
        { header: 'Member Name', width: 38 },
        { header: 'Mobile', width: 26 },
        { header: 'Admission', width: 22 },
        { header: 'Package', width: 34 },
        { header: 'Expiry', width: 22 },
        { header: 'Due Status', width: 32 },
        { header: 'Est. Due', width: 24, align: 'right' },
      ],
      due.dueMembers.map((m) => [
        m.gymName || '-',
        m.memberCode,
        m.fullName,
        m.mobile,
        m.joiningDate,
        m.packageName,
        m.expiryDate,
        m.dueCategory,
        formatRs(m.dueAmount),
      ]),
    );
    addPageFooters(doc, `PR CREATIONS — Multi-Gym Due Today Report (${today})`);
    doc.save(`pr-creations-todays-subscription-dues-${today}.pdf`);
    return;
  }

  const summary = summarizeRunningRecords(normalized, today);
  const y = drawReportHeader(
    doc,
    `PR CREATIONS — All Gyms Total Running Records (${today})`,
    `Centralized multi-gym admission, package, expiry, and fee ledger`,
    [
      `Total Members: ${summary.totalMembers}   |   Active: ${summary.activeMembers}   |   Ended Subscriptions: ${summary.endedMembers}`,
      `Total Billed: ${formatRs(summary.totalBilled)}   |   Collected: ${formatRs(summary.totalCollected)}   |   Pending: ${formatRs(summary.totalPending)}`,
    ],
  );
  drawPaginatedTable(
    doc,
    y,
    `All Gym Members (${members.length})`,
    [
      { header: 'Gym', width: 34 },
      { header: 'ID', width: 22 },
      { header: 'Member Name', width: 34 },
      { header: 'Mobile', width: 24 },
      { header: 'Admission', width: 22 },
      { header: 'Package', width: 30 },
      { header: 'Expiry', width: 22 },
      { header: 'Status', width: 20 },
      { header: 'Total', width: 20, align: 'right' },
      { header: 'Paid', width: 20, align: 'right' },
      { header: 'Pending', width: 20, align: 'right' },
    ],
    normalized.map((m) => [
      m.gymName || '-',
      m.memberCode,
      m.fullName,
      m.mobile,
      m.joiningDate,
      m.packageName,
      m.expiryDate,
      members.find((orig) => orig.id === m.id)?.computedStatus === 'expired' ? 'ENDED' : 'ACTIVE',
      formatRs(m.totalFees),
      formatRs(m.paidFees),
      formatRs(m.pendingFees),
    ]),
  );
  addPageFooters(doc, `PR CREATIONS — All Gyms Running Records (${today})`);
  doc.save(`pr-creations-all-running-records-${today}.pdf`);
}
