import React, { useState } from 'react';
import { Calendar, Mail, MapPin, Phone, RefreshCw, ShieldAlert, Trash2, User } from 'lucide-react';
import type { MemberRow } from '../types/platform.ts';
import { calculateAgeFromDob, formatCurrencyINR } from '../utils/gymLogic.ts';
import { ProtectedImage } from './ProtectedImage.tsx';
import { UrgencyLabel } from './StatusBadge.tsx';

export function EndedSubscriptionsCardList({
  members,
  showGymName = false,
  canRenew = false,
  canDelete = false,
  onInspect,
  onRenew,
  onDelete,
}: {
  members: MemberRow[];
  showGymName?: boolean;
  canRenew?: boolean;
  canDelete?: boolean;
  onInspect: (member: MemberRow) => void;
  onRenew?: (member: MemberRow) => void;
  onDelete?: (member: MemberRow) => Promise<void> | void;
}) {
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const handleConfirmDelete = async (m: MemberRow) => {
    if (!onDelete) return;
    setDeletingId(m.id);
    try {
      await onDelete(m);
      setConfirmDeleteId(null);
    } finally {
      setDeletingId(null);
    }
  };

  if (members.length === 0) {
    return (
      <div className="p-8 text-center rounded-2xl bg-[#15151C] border border-white/10 text-sm text-[#A1A1AA]">
        No ended subscriptions match your filter.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {members.map((m) => {
        const age = calculateAgeFromDob(m.dobOrAge);
        const total = m.totalFees ?? 0;
        const paid = m.paidFees ?? m.paidAmount ?? 0;
        const pending = m.pendingFees ?? m.pendingAmount ?? 0;

        return (
          <div
            key={m.id}
            className="p-4 sm:p-5 rounded-2xl bg-[#1C1C25] border border-red-500/20 hover:border-red-400/40 transition-colors space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div className="flex items-start gap-3.5 min-w-0">
                <ProtectedImage
                  photoId={m.photoId}
                  alt={m.fullName}
                  caption={`${m.memberCode} · ${m.mobile}${m.expiryDate ? ` · Ended ${m.expiryDate}` : ''}`}
                  className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-cover border border-white/15 shrink-0"
                />
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-bold text-white">{m.fullName}</h3>
                    <span className="text-xs font-mono-nums text-[#A1A1AA]">{m.memberCode}</span>
                    {showGymName && m.gymName && (
                      <span className="text-xs px-2 py-0.5 rounded bg-white/5 border border-white/10 text-[#B7FF3C]">
                        {m.gymName}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#A1A1AA]">
                    <span className="inline-flex items-center gap-1 font-mono-nums text-white">
                      <Phone className="w-3.5 h-3.5 text-[#B7FF3C]" />
                      {m.mobile}
                    </span>
                    {m.email && (
                      <span className="inline-flex items-center gap-1">
                        <Mail className="w-3.5 h-3.5 text-[#A1A1AA]" />
                        {m.email}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1 font-mono-nums">
                      <Calendar className="w-3.5 h-3.5 text-[#A1A1AA]" />
                      DOB:{' '}
                      {m.dobOrAge
                        ? age !== null
                          ? `${m.dobOrAge} (${age} yrs)`
                          : m.dobOrAge
                        : 'Not set'}
                    </span>
                  </div>
                  {m.address && (
                    <p className="text-xs text-[#A1A1AA] inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 shrink-0" />
                      {m.address}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <UrgencyLabel urgency={m.urgency} />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 p-3 rounded-xl bg-[#0B0B0F] border border-white/10 text-xs">
              <div>
                <p className="text-[#A1A1AA]">Admission Date</p>
                <p className="font-mono-nums font-semibold text-white mt-0.5">{m.joiningDate}</p>
              </div>
              <div>
                <p className="text-[#A1A1AA]">Last Package</p>
                <p className="font-semibold text-white mt-0.5 truncate">{m.packageName || 'None'}</p>
              </div>
              <div>
                <p className="text-[#A1A1AA]">Ended / Expiry Date</p>
                <p className="font-mono-nums font-semibold text-red-400 mt-0.5">{m.expiryDate || '-'}</p>
              </div>
              <div>
                <p className="text-[#A1A1AA]">Paid / Total Fee</p>
                <p className="font-mono-nums font-semibold text-white mt-0.5">
                  {formatCurrencyINR(paid)} / {formatCurrencyINR(total)}
                </p>
              </div>
              <div>
                <p className="text-[#A1A1AA]">Pending Due</p>
                <p className={`font-mono-nums font-semibold mt-0.5 ${pending > 0 ? 'text-orange-400' : 'text-emerald-400'}`}>
                  {formatCurrencyINR(pending)}
                </p>
              </div>
              <div>
                <p className="text-[#A1A1AA]">Trainer / Goal</p>
                <p className="text-white mt-0.5 truncate">
                  {m.assignedTrainerName || 'Unassigned'} · {m.fitnessGoal || 'Fitness'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="text-xs text-[#A1A1AA] flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1">
                  <User className="w-3.5 h-3.5" />
                  Registered by: <strong className="text-white">{m.registeredByName || 'Staff'}</strong>
                </span>
                {m.emergencyContact && (
                  <span className="inline-flex items-center gap-1">
                    <ShieldAlert className="w-3.5 h-3.5 text-amber-400" />
                    Emergency: <strong className="text-white">{m.emergencyContact}</strong>
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onInspect(m)}
                  className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-[#15151C] border border-white/10 hover:border-[#B7FF3C]/50 text-xs font-medium text-white"
                >
                  Full Details
                </button>
                {canRenew && onRenew && (
                  <button
                    type="button"
                    onClick={() => onRenew(m)}
                    className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-[#B7FF3C] text-[#0B0B0F] font-semibold text-xs inline-flex items-center gap-1.5"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Renew Plan
                  </button>
                )}
                {canDelete && onDelete && confirmDeleteId !== m.id && (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(m.id)}
                    aria-label={`Delete ${m.fullName}`}
                    className="min-h-[40px] px-3 py-1.5 rounded-xl bg-red-500/15 border border-red-500/30 text-red-300 hover:bg-red-500/25 text-xs font-medium inline-flex items-center gap-1.5"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete
                  </button>
                )}
                {canDelete && onDelete && confirmDeleteId === m.id && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={deletingId === m.id}
                      onClick={() => handleConfirmDelete(m)}
                      className="min-h-[40px] px-3 py-1.5 rounded-xl bg-red-500 text-white text-xs font-semibold disabled:opacity-60"
                    >
                      {deletingId === m.id ? 'Deleting...' : 'Confirm Delete'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="min-h-[40px] px-2.5 py-1.5 rounded-xl bg-[#15151C] border border-white/10 text-xs text-[#A1A1AA]"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
