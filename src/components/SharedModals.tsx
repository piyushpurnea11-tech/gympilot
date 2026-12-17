import React, { useEffect, useState } from 'react';
import {
  Download,
  Printer,
  RotateCcw,
  Save,
  X,
  Activity,
  CreditCard,
  Calendar,
  Trash2,
} from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { apiFetch, downloadPdfReport } from '../lib/api.ts';
import { calculateAgeFromDob, formatCurrencyINR, getTodayISO } from '../utils/gymLogic.ts';
import { ProtectedImage } from './ProtectedImage.tsx';
import { UrgencyLabel } from './StatusBadge.tsx';
import type { MemberRow, PaymentRecord, UrgencyInfo } from '../types/platform.ts';

export function PaymentReceiptModal({
  payment,
  gymName,
  memberName,
  onClose,
}: {
  payment: PaymentRecord;
  gymName: string;
  memberName: string;
  onClose: () => void;
}) {
  const handleDownloadPdf = () => {
    downloadPdfReport(
      `receipt-${payment.receiptNo}.pdf`,
      `${gymName} — Payment Receipt`,
      `Receipt No: ${payment.receiptNo} | Date: ${payment.paymentDate} ${payment.paymentTime}`,
      [
        `Member: ${memberName}`,
        `Amount Received: INR ${Number(payment.amount).toLocaleString('en-IN')}`,
        `Payment Method: ${payment.paymentMethod}`,
        `Reference: ${payment.referenceNo || 'N/A'}`,
        `Recorded By: ${payment.recordedByName}`,
        `Notes: ${payment.notes || 'Membership fee payment'}`,
      ],
      ['Receipt', 'Date', 'Method', 'Amount (INR)'],
      [[payment.receiptNo, payment.paymentDate, payment.paymentMethod, payment.amount]],
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Digital Payment Receipt"
    >
      <div className="bg-[#15151C] border border-white/10 rounded-2xl max-w-md w-full p-6 space-y-5">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-xs font-medium text-[#B7FF3C]">Digital Payment Receipt</p>
            <h3 className="text-lg font-bold text-white mt-0.5">{gymName}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close receipt modal"
            className="text-[#A1A1AA] hover:text-white p-1"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="rounded-xl bg-[#0B0B0F] border border-white/10 p-4 space-y-3 text-sm">
          <div className="flex justify-between">
            <span className="text-[#A1A1AA]">Receipt Number</span>
            <span className="font-mono-nums font-semibold text-white">{payment.receiptNo}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#A1A1AA]">Member Name</span>
            <span className="font-medium text-white">{memberName}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#A1A1AA]">Date & Time</span>
            <span className="font-mono-nums text-white">
              {payment.paymentDate} · {payment.paymentTime}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#A1A1AA]">Payment Method</span>
            <span className="text-white">{payment.paymentMethod}</span>
          </div>
          {payment.referenceNo && (
            <div className="flex justify-between">
              <span className="text-[#A1A1AA]">Reference No</span>
              <span className="font-mono-nums text-white">{payment.referenceNo}</span>
            </div>
          )}
          <div className="flex justify-between">
            <span className="text-[#A1A1AA]">Recorded By</span>
            <span className="text-white">{payment.recordedByName}</span>
          </div>
          <div className="pt-3 border-t border-white/10 flex justify-between items-center">
            <span className="text-[#A1A1AA]">Amount</span>
            <span className="text-xl font-bold font-mono-nums text-[#B7FF3C]">
              {formatCurrencyINR(payment.amount)}
            </span>
          </div>
        </div>

        <div className="flex gap-3 no-print">
          <button
            type="button"
            onClick={handleDownloadPdf}
            className="flex-1 min-h-[44px] px-4 py-2 rounded-xl bg-[#B7FF3C] text-[#0B0B0F] font-semibold text-sm flex items-center justify-center gap-2"
          >
            <Download className="w-4 h-4" />
            Download PDF
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#1C1C25] border border-white/10 text-white text-sm flex items-center justify-center gap-2"
          >
            <Printer className="w-4 h-4" />
            Print
          </button>
        </div>
      </div>
    </div>
  );
}

interface MemberProfileResponse {
  gym: { name: string; location: string; phone: string };
  member: MemberRow;
  activeMembership: {
    id: number;
    packageName: string;
    startDate: string;
    expiryDate: string;
    totalPrice: string;
    discountAmount: string;
    finalPayable: string;
    paidAmount: string;
    pendingAmount: string;
    status: string;
  } | null;
  urgency: UrgencyInfo | null;
  memberships: Array<{
    id: number;
    packageName: string;
    startDate: string;
    expiryDate: string;
    finalPayable: string;
    paidAmount: string;
    pendingAmount: string;
    status: string;
  }>;
  payments: PaymentRecord[];
  renewals: Array<{
    id: number;
    packageName: string;
    startDate: string;
    expiryDate: string;
    totalFee: string;
    amountReceived: string;
    paymentMethod: string;
    processedByName: string;
  }>;
  attendance: Array<{
    id: number;
    attendanceDate: string;
    checkInTime: string;
    markedByName: string;
  }>;
  fitnessRecords: Array<{
    id: number;
    recordDate: string;
    weightKg: string | null;
    heightCm: string | null;
    waistCm: string | null;
    chestCm: string | null;
    bodyFatPercent: string | null;
    fitnessGoal: string;
    progressNotes: string;
  }>;
}

export function MemberProfileModal({
  memberId,
  gymId,
  canEditPersonal = true,
  canRecordPayment = true,
  canDelete = false,
  onClose,
  onUpdated,
  onDeleted,
  onToast,
}: {
  memberId: number;
  gymId?: number | null;
  canEditPersonal?: boolean;
  canRecordPayment?: boolean;
  canDelete?: boolean;
  onClose: () => void;
  onUpdated?: () => void;
  onDeleted?: () => void;
  onToast?: (type: 'success' | 'error' | 'info', msg: string) => void;
}) {
  const [data, setData] = useState<MemberProfileResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'overview' | 'payments' | 'attendance' | 'fitness'>('overview');
  const [receiptPayment, setReceiptPayment] = useState<PaymentRecord | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Edit personal form
  const [editing, setEditing] = useState(false);
  const [editGoal, setEditGoal] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editDob, setEditDob] = useState('');

  // Quick payment form
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('UPI');
  const [payRef, setPayRef] = useState('');

  // Fitness record form
  const [weightKg, setWeightKg] = useState('');
  const [waistCm, setWaistCm] = useState('');
  const [chestCm, setChestCm] = useState('');
  const [bodyFat, setBodyFat] = useState('');
  const [progressNotes, setProgressNotes] = useState('');

  const gymQuery = gymId ? `?gymId=${gymId}` : '';

  const loadProfile = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<MemberProfileResponse>(`/api/gym/members/${memberId}${gymQuery}`);
      setData(res);
      setEditGoal(res.member.fitnessGoal || '');
      setEditAddress(res.member.address || '');
      setEditNotes(res.member.notes || '');
      setEditEmail(res.member.email || '');
      setEditDob(res.member.dobOrAge || '');
      if (res.activeMembership && Number(res.activeMembership.pendingAmount) > 0) {
        setPayAmount(res.activeMembership.pendingAmount);
      }
    } catch (err) {
      onToast?.('error', err instanceof Error ? err.message : 'Unable to load member profile.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProfile();
  }, [memberId, gymId]);

  const handleSavePersonal = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch(`/api/gym/members/${memberId}${gymQuery}`, {
        method: 'PATCH',
        body: JSON.stringify({
          fitnessGoal: editGoal,
          address: editAddress,
          notes: editNotes,
          email: editEmail,
          dobOrAge: editDob,
        }),
      });
      onToast?.('success', 'Member personal details updated.');
      setEditing(false);
      await loadProfile();
      onUpdated?.();
    } catch (err) {
      onToast?.('error', err instanceof Error ? err.message : 'Update failed.');
    }
  };

  const handlePayPending = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data?.activeMembership) return;
    try {
      const res = await apiFetch<{ payment: PaymentRecord }>(`/api/gym/payments${gymQuery}`, {
        method: 'POST',
        body: JSON.stringify({
          memberId: data.member.id,
          membershipId: data.activeMembership.id,
          amount: Number(payAmount),
          paymentMethod: payMethod,
          referenceNo: payRef,
          notes: 'Pending fee collection',
        }),
      });
      onToast?.('success', `Payment recorded (${res.payment.receiptNo}).`);
      setReceiptPayment(res.payment);
      setPayRef('');
      await loadProfile();
      onUpdated?.();
    } catch (err) {
      onToast?.('error', err instanceof Error ? err.message : 'Payment failed.');
    }
  };

  const handleReversePayment = async (p: PaymentRecord) => {
    const reason = window.prompt(`Enter reason to reverse receipt ${p.receiptNo}:`);
    if (!reason || !reason.trim()) return;
    try {
      await apiFetch(`/api/gym/payments/${p.id}/reverse${gymQuery}`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      });
      onToast?.('info', `Payment ${p.receiptNo} reversed via auditable ledger entry.`);
      await loadProfile();
      onUpdated?.();
    } catch (err) {
      onToast?.('error', err instanceof Error ? err.message : 'Reversal failed.');
    }
  };

  const handleAddFitness = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch(`/api/gym/fitness/${memberId}${gymQuery}`, {
        method: 'POST',
        body: JSON.stringify({
          weightKg: weightKg ? Number(weightKg) : undefined,
          waistCm: waistCm ? Number(waistCm) : undefined,
          chestCm: chestCm ? Number(chestCm) : undefined,
          bodyFatPercent: bodyFat ? Number(bodyFat) : undefined,
          progressNotes,
        }),
      });
      onToast?.('success', 'Fitness progress entry logged.');
      setWeightKg('');
      setWaistCm('');
      setChestCm('');
      setBodyFat('');
      setProgressNotes('');
      await loadProfile();
    } catch (err) {
      onToast?.('error', err instanceof Error ? err.message : 'Failed to log fitness record.');
    }
  };

  const handleDownloadProfilePdf = () => {
    if (!data) return;
    const ms = data.activeMembership;
    downloadPdfReport(
      `member-${data.member.memberCode}.pdf`,
      `${data.gym.name} — Member Profile`,
      `Member ID: ${data.member.memberCode} | Joining Date: ${data.member.joiningDate}`,
      [
        `Name: ${data.member.fullName} | Mobile: ${data.member.mobile}`,
        `Package: ${ms?.packageName || 'None'} (${ms?.startDate || '-'} to ${ms?.expiryDate || '-'})`,
        `Total: INR ${ms?.finalPayable || '0'} | Paid: INR ${ms?.paidAmount || '0'} | Pending: INR ${ms?.pendingAmount || '0'}`,
        `Assigned Trainer: ${data.member.assignedTrainerName || 'Unassigned'} | Goal: ${data.member.fitnessGoal}`,
      ],
      ['Receipt No', 'Date', 'Method', 'Amount (INR)'],
      data.payments.map((p) => [p.receiptNo, p.paymentDate, p.paymentMethod, p.amount]),
    );
  };

  const handleDeleteMember = async () => {
    if (!data) return;
    setDeleting(true);
    try {
      await apiFetch(`/api/gym/members/${memberId}${gymQuery}`, {
        method: 'DELETE',
      });
      onToast?.('success', `Member ${data.member.fullName} deleted from admission records.`);
      onDeleted?.();
      onClose();
    } catch (err) {
      onToast?.('error', err instanceof Error ? err.message : 'Failed to delete member.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 bg-black/75 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Member Profile"
    >
      <div className="bg-[#15151C] border border-white/10 rounded-2xl max-w-4xl w-full max-h-[92vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <div className="flex items-center gap-3 min-w-0">
            {data && (
              <ProtectedImage
                photoId={data.member.photoId}
                alt={data.member.fullName}
                className="w-12 h-12 rounded-xl object-cover border border-white/10 shrink-0"
              />
            )}
            <div className="min-w-0">
              <h2 className="text-lg font-bold text-white truncate">
                {data?.member.fullName || 'Loading Member...'}
              </h2>
              {data && (
                <p className="text-xs text-[#A1A1AA] font-mono-nums truncate">
                  {data.member.memberCode} · {data.member.mobile} · Joined {data.member.joiningDate}
                </p>
              )}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {data && canDelete && !confirmDelete && (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="min-h-[38px] px-3 py-1.5 rounded-lg bg-red-500/15 border border-red-500/30 text-xs font-medium text-red-300 hover:bg-red-500/25 inline-flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete
              </button>
            )}
            {data && canDelete && confirmDelete && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={deleting}
                  onClick={handleDeleteMember}
                  className="min-h-[38px] px-3 py-1.5 rounded-lg bg-red-500 text-white text-xs font-semibold disabled:opacity-60"
                >
                  {deleting ? 'Deleting...' : 'Confirm Delete'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="min-h-[38px] px-2.5 py-1.5 rounded-lg bg-[#1C1C25] border border-white/10 text-xs text-[#A1A1AA] hover:text-white"
                >
                  Cancel
                </button>
              </div>
            )}
            {data && (
              <button
                type="button"
                onClick={handleDownloadProfilePdf}
                className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#1C1C25] border border-white/10 text-xs font-medium text-white hover:border-[#B7FF3C]/50 inline-flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                PDF
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close member profile"
              className="p-2 text-[#A1A1AA] hover:text-white"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Sub-navigation tabs */}
        <div className="flex gap-2 px-5 pt-3 border-b border-white/10 overflow-x-auto">
          {[
            { id: 'overview', label: 'Profile & Plan' },
            { id: 'payments', label: 'Payments & Renewals' },
            { id: 'attendance', label: 'Attendance' },
            { id: 'fitness', label: 'Fitness Progress' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as typeof tab)}
              className={`px-3 py-2 text-xs font-medium border-b-2 whitespace-nowrap transition-colors ${
                tab === t.id
                  ? 'border-[#B7FF3C] text-[#B7FF3C]'
                  : 'border-transparent text-[#A1A1AA] hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {loading || !data ? (
            <div className="py-12 text-center text-sm text-[#A1A1AA]">Loading member records...</div>
          ) : tab === 'overview' ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-4 rounded-xl bg-[#1C1C25] border border-white/10">
                  <p className="text-xs text-[#A1A1AA]">Current Package</p>
                  <p className="text-sm font-semibold text-white mt-1">
                    {data.activeMembership?.packageName || 'None'}
                  </p>
                  <div className="mt-2">
                    <UrgencyLabel urgency={data.urgency} />
                  </div>
                </div>
                <div className="p-4 rounded-xl bg-[#1C1C25] border border-white/10">
                  <p className="text-xs text-[#A1A1AA]">Subscription Dates</p>
                  <p className="text-sm font-mono-nums text-white mt-1">
                    {data.activeMembership?.startDate || '-'} → {data.activeMembership?.expiryDate || '-'}
                  </p>
                  <p className="text-xs text-[#A1A1AA] mt-2">
                    Trainer: {data.member.assignedTrainerName}
                  </p>
                </div>
                <div className="p-4 rounded-xl bg-[#1C1C25] border border-white/10">
                  <p className="text-xs text-[#A1A1AA]">Fee Balance</p>
                  <p className="text-sm font-mono-nums text-white mt-1">
                    Paid {formatCurrencyINR(data.activeMembership?.paidAmount || 0)} /{' '}
                    {formatCurrencyINR(data.activeMembership?.finalPayable || 0)}
                  </p>
                  <p
                    className={`text-xs font-mono-nums mt-2 font-medium ${
                      Number(data.activeMembership?.pendingAmount || 0) > 0
                        ? 'text-orange-400'
                        : 'text-emerald-400'
                    }`}
                  >
                    Pending: {formatCurrencyINR(data.activeMembership?.pendingAmount || 0)}
                  </p>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-[#1C1C25] border border-white/10 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-white">Personal Information</h3>
                  {canEditPersonal && (
                    <button
                      type="button"
                      onClick={() => setEditing(!editing)}
                      className="text-xs text-[#B7FF3C] hover:underline"
                    >
                      {editing ? 'Cancel Edit' : 'Edit Permitted Details'}
                    </button>
                  )}
                </div>

                {editing ? (
                  <form onSubmit={handleSavePersonal} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-[#A1A1AA] mb-1">Email</label>
                      <input
                        type="email"
                        value={editEmail}
                        onChange={(e) => setEditEmail(e.target.value)}
                        className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-[#A1A1AA] mb-1">Date of Birth</label>
                      <input
                        type="date"
                        max={getTodayISO()}
                        value={/^\d{4}-\d{2}-\d{2}$/.test(editDob) ? editDob : ''}
                        onChange={(e) => setEditDob(e.target.value)}
                        className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white font-mono-nums"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs text-[#A1A1AA] mb-1">Fitness Goal</label>
                      <input
                        type="text"
                        value={editGoal}
                        onChange={(e) => setEditGoal(e.target.value)}
                        className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs text-[#A1A1AA] mb-1">Address</label>
                      <input
                        type="text"
                        value={editAddress}
                        onChange={(e) => setEditAddress(e.target.value)}
                        className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs text-[#A1A1AA] mb-1">Notes</label>
                      <textarea
                        rows={2}
                        value={editNotes}
                        onChange={(e) => setEditNotes(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white"
                      />
                    </div>
                    <div className="sm:col-span-2 flex justify-end">
                      <button
                        type="submit"
                        className="min-h-[44px] px-4 py-2 rounded-lg bg-[#B7FF3C] text-[#0B0B0F] font-semibold text-xs inline-flex items-center gap-1.5"
                      >
                        <Save className="w-3.5 h-3.5" />
                        Save Personal Details
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-2 gap-x-6 text-sm">
                    <div className="flex justify-between border-b border-white/5 pb-1.5">
                      <span className="text-[#A1A1AA]">Email</span>
                      <span className="text-white">{data.member.email || 'Not provided'}</span>
                    </div>
                    <div className="flex justify-between border-b border-white/5 pb-1.5">
                      <span className="text-[#A1A1AA]">DOB / Age</span>
                      <span className="text-white font-mono-nums">
                        {data.member.dobOrAge
                          ? calculateAgeFromDob(data.member.dobOrAge) !== null
                            ? `${data.member.dobOrAge} (${calculateAgeFromDob(data.member.dobOrAge)} yrs)`
                            : data.member.dobOrAge
                          : 'Not provided'}
                      </span>
                    </div>
                    <div className="flex justify-between border-b border-white/5 pb-1.5">
                      <span className="text-[#A1A1AA]">Gender</span>
                      <span className="text-white">{data.member.gender || 'Not specified'}</span>
                    </div>
                    <div className="flex justify-between border-b border-white/5 pb-1.5">
                      <span className="text-[#A1A1AA]">Emergency Contact</span>
                      <span className="text-white">{data.member.emergencyContact || 'Not provided'}</span>
                    </div>
                    <div className="flex justify-between border-b border-white/5 pb-1.5 sm:col-span-2">
                      <span className="text-[#A1A1AA]">Address</span>
                      <span className="text-white text-right">{data.member.address || 'Not provided'}</span>
                    </div>
                    <div className="flex justify-between border-b border-white/5 pb-1.5 sm:col-span-2">
                      <span className="text-[#A1A1AA]">Fitness Goal</span>
                      <span className="text-white">{data.member.fitnessGoal}</span>
                    </div>
                    <div className="flex justify-between sm:col-span-2">
                      <span className="text-[#A1A1AA]">Notes</span>
                      <span className="text-white text-right">{data.member.notes || 'None'}</span>
                    </div>
                  </div>
                )}
              </div>

              {canRecordPayment &&
                data.activeMembership &&
                Number(data.activeMembership.pendingAmount) > 0 && (
                  <form
                    onSubmit={handlePayPending}
                    className="p-4 rounded-xl bg-[#1C1C25] border border-[#B7FF3C]/30 space-y-3"
                  >
                    <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                      <CreditCard className="w-4 h-4 text-[#B7FF3C]" />
                      Collect Pending Fee ({formatCurrencyINR(data.activeMembership.pendingAmount)})
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                      <input
                        type="number"
                        min={1}
                        max={Number(data.activeMembership.pendingAmount)}
                        required
                        value={payAmount}
                        onChange={(e) => setPayAmount(e.target.value)}
                        placeholder="Amount"
                        className="px-3 py-2 rounded-lg bg-[#0B0B0F] border border-white/10 text-sm text-white font-mono-nums"
                      />
                      <select
                        value={payMethod}
                        onChange={(e) => setPayMethod(e.target.value)}
                        className="px-3 py-2 rounded-lg bg-[#0B0B0F] border border-white/10 text-sm text-white"
                      >
                        <option value="Cash">Cash</option>
                        <option value="UPI">UPI</option>
                        <option value="Bank Transfer">Bank Transfer</option>
                        <option value="Card">Card</option>
                      </select>
                      <input
                        type="text"
                        value={payRef}
                        onChange={(e) => setPayRef(e.target.value)}
                        placeholder="UPI / Ref No (optional)"
                        className="px-3 py-2 rounded-lg bg-[#0B0B0F] border border-white/10 text-sm text-white"
                      />
                      <button
                        type="submit"
                        className="min-h-[40px] px-4 py-2 rounded-lg bg-[#B7FF3C] text-[#0B0B0F] font-semibold text-xs"
                      >
                        Record Payment
                      </button>
                    </div>
                  </form>
                )}
            </>
          ) : tab === 'payments' ? (
            <div className="space-y-5">
              <div>
                <h3 className="text-sm font-semibold text-white mb-2">Payment Transaction Ledger</h3>
                {data.payments.length === 0 ? (
                  <p className="text-xs text-[#A1A1AA]">No payments recorded yet.</p>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-white/10">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#1C1C25] text-[#A1A1AA]">
                        <tr>
                          <th className="p-3">Receipt</th>
                          <th className="p-3">Date</th>
                          <th className="p-3">Method</th>
                          <th className="p-3">Recorded By</th>
                          <th className="p-3 text-right">Amount</th>
                          <th className="p-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {data.payments.map((p) => (
                          <tr key={p.id} className="hover:bg-white/[0.02]">
                            <td className="p-3 font-mono-nums text-white">{p.receiptNo}</td>
                            <td className="p-3 font-mono-nums text-[#A1A1AA]">
                              {p.paymentDate} {p.paymentTime}
                            </td>
                            <td className="p-3 text-white">{p.paymentMethod}</td>
                            <td className="p-3 text-[#A1A1AA]">{p.recordedByName}</td>
                            <td
                              className={`p-3 text-right font-mono-nums font-medium ${
                                Number(p.amount) < 0 ? 'text-red-400' : 'text-[#B7FF3C]'
                              }`}
                            >
                              {formatCurrencyINR(p.amount)}
                            </td>
                            <td className="p-3 text-right space-x-2 whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => setReceiptPayment(p)}
                                className="text-xs text-white hover:text-[#B7FF3C]"
                              >
                                Receipt
                              </button>
                              {canRecordPayment &&
                                p.entryType === 'payment' &&
                                Number(p.amount) > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => handleReversePayment(p)}
                                    className="text-xs text-amber-400 hover:underline inline-flex items-center gap-1"
                                  >
                                    <RotateCcw className="w-3 h-3" />
                                    Reverse
                                  </button>
                                )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div>
                <h3 className="text-sm font-semibold text-white mb-2">Renewal & Subscription History</h3>
                <div className="space-y-2">
                  {data.memberships.map((ms) => (
                    <div
                      key={ms.id}
                      className="p-3 rounded-xl bg-[#1C1C25] border border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <span className="font-semibold text-white">{ms.packageName}</span>
                        <span className="text-[#A1A1AA] ml-2 font-mono-nums">
                          {ms.startDate} → {ms.expiryDate}
                        </span>
                      </div>
                      <div className="font-mono-nums text-[#A1A1AA]">
                        Paid {formatCurrencyINR(ms.paidAmount)} / {formatCurrencyINR(ms.finalPayable)} ·{' '}
                        <span className="text-white uppercase">{ms.status}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : tab === 'attendance' ? (
            <div className="space-y-3">
              <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                <Calendar className="w-4 h-4 text-[#B7FF3C]" />
                Attendance History ({data.attendance.length} check-ins)
              </h3>
              {data.attendance.length === 0 ? (
                <p className="text-sm text-[#A1A1AA]">No manual attendance records yet.</p>
              ) : (
                <div className="divide-y divide-white/5 rounded-xl border border-white/10 bg-[#1C1C25]">
                  {data.attendance.map((a) => (
                    <div key={a.id} className="p-3 flex justify-between text-xs">
                      <span className="font-mono-nums text-white">{a.attendanceDate}</span>
                      <span className="font-mono-nums text-[#A1A1AA]">Check-in {a.checkInTime}</span>
                      <span className="text-[#A1A1AA]">Marked by {a.markedByName}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                  <Activity className="w-4 h-4 text-[#B7FF3C]" />
                  Private Fitness Progress Tracking
                </h3>
                <span className="text-xs text-[#A1A1AA]">Visible only to authorized gym staff</span>
              </div>

              {data.fitnessRecords.length > 0 && (
                <div className="h-52 p-3 rounded-xl bg-[#1C1C25] border border-white/10">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart
                      data={data.fitnessRecords.map((r) => ({
                        date: r.recordDate,
                        weight: r.weightKg ? Number(r.weightKg) : null,
                        waist: r.waistCm ? Number(r.waistCm) : null,
                      }))}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#27272A" />
                      <XAxis dataKey="date" stroke="#A1A1AA" fontSize={11} />
                      <YAxis stroke="#A1A1AA" fontSize={11} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#15151C',
                          borderColor: '#3F3F46',
                          color: '#fff',
                        }}
                      />
                      <Line type="monotone" dataKey="weight" name="Weight (kg)" stroke="#B7FF3C" strokeWidth={2} />
                      <Line type="monotone" dataKey="waist" name="Waist (cm)" stroke="#38BDF8" strokeWidth={2} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}

              {canEditPersonal && (
                <form
                  onSubmit={handleAddFitness}
                  className="p-4 rounded-xl bg-[#1C1C25] border border-white/10 grid grid-cols-2 sm:grid-cols-5 gap-3"
                >
                  <input
                    type="number"
                    step="0.1"
                    value={weightKg}
                    onChange={(e) => setWeightKg(e.target.value)}
                    placeholder="Weight (kg)"
                    className="px-3 py-2 rounded-lg bg-[#0B0B0F] border border-white/10 text-xs text-white"
                  />
                  <input
                    type="number"
                    step="0.1"
                    value={waistCm}
                    onChange={(e) => setWaistCm(e.target.value)}
                    placeholder="Waist (cm)"
                    className="px-3 py-2 rounded-lg bg-[#0B0B0F] border border-white/10 text-xs text-white"
                  />
                  <input
                    type="number"
                    step="0.1"
                    value={chestCm}
                    onChange={(e) => setChestCm(e.target.value)}
                    placeholder="Chest (cm)"
                    className="px-3 py-2 rounded-lg bg-[#0B0B0F] border border-white/10 text-xs text-white"
                  />
                  <input
                    type="number"
                    step="0.1"
                    value={bodyFat}
                    onChange={(e) => setBodyFat(e.target.value)}
                    placeholder="Body Fat %"
                    className="px-3 py-2 rounded-lg bg-[#0B0B0F] border border-white/10 text-xs text-white"
                  />
                  <button
                    type="submit"
                    className="col-span-2 sm:col-span-1 px-3 py-2 rounded-lg bg-[#B7FF3C] text-[#0B0B0F] font-semibold text-xs"
                  >
                    Log Progress
                  </button>
                  <input
                    type="text"
                    value={progressNotes}
                    onChange={(e) => setProgressNotes(e.target.value)}
                    placeholder="Progress notes (lifts, stamina, diet adherence)..."
                    className="col-span-2 sm:col-span-5 px-3 py-2 rounded-lg bg-[#0B0B0F] border border-white/10 text-xs text-white"
                  />
                </form>
              )}

              <div className="space-y-2">
                {data.fitnessRecords.map((r) => (
                  <div
                    key={r.id}
                    className="p-3 rounded-xl bg-[#1C1C25] border border-white/10 text-xs flex flex-wrap justify-between gap-2"
                  >
                    <span className="font-mono-nums text-[#B7FF3C]">{r.recordDate}</span>
                    <span className="font-mono-nums text-white">
                      Weight: {r.weightKg || '-'}kg · Waist: {r.waistCm || '-'}cm · Chest:{' '}
                      {r.chestCm || '-'}cm · BF: {r.bodyFatPercent || '-'}%
                    </span>
                    <span className="text-[#A1A1AA] w-full">{r.progressNotes}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {receiptPayment && data && (
        <PaymentReceiptModal
          payment={receiptPayment}
          gymName={data.gym.name}
          memberName={data.member.fullName}
          onClose={() => setReceiptPayment(null)}
        />
      )}
    </div>
  );
}
