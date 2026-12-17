import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  CalendarCheck,
  CreditCard,
  Home,
  LogOut,
  PhoneCall,
  RefreshCw,
  Search,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import {
  calculateAgeFromDob,
  calculateExpiryDate,
  calculateFinancialSummary,
  calculateRenewalStartDate,
  formatCurrencyINR,
  getTodayISO,
} from '../utils/gymLogic.ts';
import { BulkPdfExportBar } from './BulkPdfExportBar.tsx';
import { EndedSubscriptionsCardList } from './EndedSubscriptionsCardList.tsx';
import { PhotoCaptureInput } from './PhotoCaptureInput.tsx';
import { ProtectedImage } from './ProtectedImage.tsx';
import { MemberProfileModal, PaymentReceiptModal } from './SharedModals.tsx';
import { UrgencyLabel } from './StatusBadge.tsx';
import type {
  AuthUser,
  GymRecord,
  LeadRecord,
  MemberRow,
  NotificationRecord,
  PackageRecord,
  PaymentRecord,
  TrainerRecord,
} from '../types/platform.ts';

type TrainerTab = 'home' | 'register' | 'renew' | 'members' | 'expired' | 'attendance' | 'leads' | 'alerts';

export function TrainerPanel({
  user,
  onLogout,
  onToast,
}: {
  user: AuthUser;
  onLogout: () => void;
  onToast: (type: 'success' | 'error' | 'info', msg: string) => void;
}) {
  const [tab, setTab] = useState<TrainerTab>('home');
  const [dashboardFilter, setDashboardFilter] = useState<'all' | 'expiring' | 'expired'>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [admissionSearch, setAdmissionSearch] = useState('');
  const [gym, setGym] = useState<GymRecord | null>(null);
  const [stats, setStats] = useState<{
    totalMembers: number;
    activeMembers: number;
    newRegistrationsToday: number;
    newRegistrationsMonth: number;
    expiringSoonCount: number;
    expiredMembers: number;
    totalRenewals: number;
    unreadNotificationsCount: number;
  } | null>(null);

  const [expiringList, setExpiringList] = useState<
    Array<{
      memberId: number;
      memberCode: string;
      fullName: string;
      mobile: string;
      photoId: number | null;
      packageName: string;
      expiryDate: string;
      remainingDays: number;
      statusKey: 'green' | 'yellow' | 'orange' | 'red' | 'grey';
      label: string;
      isExpired: boolean;
      renewalStatus: string;
      pendingAmount: number;
    }>
  >([]);

  const [packages, setPackages] = useState<PackageRecord[]>([]);
  const [trainers, setTrainers] = useState<TrainerRecord[]>([]);
  const [members, setMembers] = useState<MemberRow[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [inspectMemberId, setInspectMemberId] = useState<number | null>(null);
  const [receiptModal, setReceiptModal] = useState<{
    payment: PaymentRecord;
    memberName: string;
  } | null>(null);

  // Registration Form State
  const [regForm, setRegForm] = useState({
    fullName: '',
    mobile: '',
    email: '',
    dobOrAge: '',
    gender: '',
    address: '',
    emergencyContact: '',
    photoBase64: '',
    packageId: '',
    startDate: getTodayISO(),
    discountAmount: '0',
    paidAmount: '',
    paymentMethod: 'Cash',
    paymentDate: getTodayISO(),
    referenceNo: '',
    assignedTrainerId: '',
    fitnessGoal: 'Muscle & Strength',
    notes: '',
  });
  const [regSubmitting, setRegSubmitting] = useState(false);

  // Renewal Form State
  const [renewSearch, setRenewSearch] = useState('');
  const [selectedRenewMember, setSelectedRenewMember] = useState<MemberRow | null>(null);
  const [renewForm, setRenewForm] = useState({
    packageId: '',
    startDate: getTodayISO(),
    discountAmount: '0',
    amountReceived: '',
    paymentMethod: 'UPI',
    referenceNo: '',
  });
  const [renewSubmitting, setRenewSubmitting] = useState(false);

  // Attendance State
  const [attendanceRecords, setAttendanceRecords] = useState<
    Array<{ id: number; memberId: number; memberName: string; memberCode: string; checkInTime: string }>
  >([]);
  const [attendanceSearch, setAttendanceSearch] = useState('');

  // Leads & Alerts
  const [leads, setLeads] = useState<LeadRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [whatsappConfigured, setWhatsappConfigured] = useState(false);

  const loadDashboard = async () => {
    const res = await apiFetch<{
      gym: GymRecord;
      stats: typeof stats;
      expiringSoonList: typeof expiringList;
    }>('/api/gym/dashboard');
    setGym(res.gym);
    setStats(res.stats);
    setExpiringList(res.expiringSoonList);
  };

  const loadMeta = async () => {
    const [pkgRes, trRes, memRes] = await Promise.all([
      apiFetch<{ packages: PackageRecord[] }>('/api/gym/packages'),
      apiFetch<{ trainers: TrainerRecord[] }>('/api/gym/trainers'),
      apiFetch<{ members: MemberRow[] }>('/api/gym/members?pageSize=500'),
    ]);
    setPackages(pkgRes.packages.filter((p) => p.isActive));
    setTrainers(trRes.trainers);
    setMembers(memRes.members);
    if (pkgRes.packages.length > 0 && !regForm.packageId) {
      const first = pkgRes.packages[0];
      setRegForm((prev) => ({
        ...prev,
        packageId: String(first.id),
        paidAmount: String(Number(first.price)),
      }));
      setRenewForm((prev) => ({
        ...prev,
        packageId: String(first.id),
        amountReceived: String(Number(first.price)),
      }));
    }
  };

  useEffect(() => {
    loadDashboard().catch((e) => onToast('error', e.message));
    loadMeta().catch((e) => onToast('error', e.message));
  }, []);

  useEffect(() => {
    if (tab === 'attendance') {
      apiFetch<{ records: typeof attendanceRecords }>('/api/gym/attendance')
        .then((r) => setAttendanceRecords(r.records))
        .catch(() => {});
    }
    if (tab === 'leads') {
      apiFetch<{ leads: LeadRecord[] }>('/api/gym/leads')
        .then((r) => setLeads(r.leads))
        .catch(() => {});
    }
    if (tab === 'alerts') {
      apiFetch<{ notifications: NotificationRecord[]; whatsappApiConfigured: boolean }>(
        '/api/gym/notifications',
      )
        .then((r) => {
          setNotifications(r.notifications);
          setWhatsappConfigured(r.whatsappApiConfigured);
        })
        .catch(() => {});
    }
  }, [tab]);

  // Live registration calculation
  const regPreview = useMemo(() => {
    const pkg = packages.find((p) => p.id === Number(regForm.packageId));
    if (!pkg) return null;
    try {
      const expiry = calculateExpiryDate(
        regForm.startDate,
        pkg.durationValue,
        pkg.durationType,
        gym?.monthDaysPolicy || 'calendar_month',
      );
      const fin = calculateFinancialSummary(
        Number(pkg.price),
        Number(regForm.discountAmount || 0),
        Number(regForm.paidAmount || 0),
      );
      return { expiry, ...fin, pkgName: pkg.name };
    } catch {
      return null;
    }
  }, [regForm, packages, gym]);

  // Live renewal calculation
  const renewPreview = useMemo(() => {
    const pkg = packages.find((p) => p.id === Number(renewForm.packageId));
    if (!pkg) return null;
    try {
      const expiry = calculateExpiryDate(
        renewForm.startDate,
        pkg.durationValue,
        pkg.durationType,
        gym?.monthDaysPolicy || 'calendar_month',
      );
      const fin = calculateFinancialSummary(
        Number(pkg.price),
        Number(renewForm.discountAmount || 0),
        Number(renewForm.amountReceived || 0),
      );
      return { expiry, ...fin };
    } catch {
      return null;
    }
  }, [renewForm, packages, gym]);

  const handleRegisterMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!regForm.photoBase64) {
      onToast('error', 'Client photograph is mandatory. Capture or upload a photo before saving.');
      return;
    }
    setRegSubmitting(true);
    try {
      const pkg = packages.find((p) => p.id === Number(regForm.packageId));
      const res = await apiFetch<{
        member: MemberRow;
        payment: PaymentRecord | null;
      }>('/api/gym/members', {
        method: 'POST',
        body: JSON.stringify({
          ...regForm,
          packageId: Number(regForm.packageId),
          totalPrice: pkg ? Number(pkg.price) : 0,
          discountAmount: Number(regForm.discountAmount || 0),
          paidAmount: Number(regForm.paidAmount || 0),
          assignedTrainerId: regForm.assignedTrainerId ? Number(regForm.assignedTrainerId) : undefined,
        }),
      });
      onToast('success', `${res.member.fullName} registered (${res.member.memberCode})!`);
      if (res.payment) {
        setReceiptModal({ payment: res.payment, memberName: res.member.fullName });
      }
      setRegForm((prev) => ({
        ...prev,
        fullName: '',
        mobile: '',
        email: '',
        dobOrAge: '',
        gender: '',
        address: '',
        emergencyContact: '',
        photoBase64: '',
        discountAmount: '0',
        referenceNo: '',
        notes: '',
      }));
      await loadDashboard();
      await loadMeta();
      setTab('home');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setRegSubmitting(false);
    }
  };

  const startRenewForMember = (m: MemberRow) => {
    setSelectedRenewMember(m);
    const defaultPkg = packages[0];
    const autoStart = calculateRenewalStartDate(
      getTodayISO(),
      m.expiryDate && m.expiryDate !== '-' ? m.expiryDate : null,
      gym?.renewalPolicy || 'after_expiry',
    );
    setRenewForm({
      packageId: defaultPkg ? String(defaultPkg.id) : '',
      startDate: autoStart,
      discountAmount: '0',
      amountReceived: defaultPkg ? String(Number(defaultPkg.price)) : '0',
      paymentMethod: 'UPI',
      referenceNo: '',
    });
    setTab('renew');
  };

  const handleRenewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRenewMember) return;
    setRenewSubmitting(true);
    try {
      const pkg = packages.find((p) => p.id === Number(renewForm.packageId));
      const res = await apiFetch<{ payment: PaymentRecord | null }>(
        `/api/gym/members/${selectedRenewMember.id}/renew`,
        {
          method: 'POST',
          body: JSON.stringify({
            packageId: Number(renewForm.packageId),
            startDate: renewForm.startDate,
            totalFee: pkg ? Number(pkg.price) : 0,
            discountAmount: Number(renewForm.discountAmount || 0),
            amountReceived: Number(renewForm.amountReceived || 0),
            paymentMethod: renewForm.paymentMethod,
            referenceNo: renewForm.referenceNo,
          }),
        },
      );
      onToast('success', `Membership renewed for ${selectedRenewMember.fullName}!`);
      if (res.payment) {
        setReceiptModal({ payment: res.payment, memberName: selectedRenewMember.fullName });
      }
      setSelectedRenewMember(null);
      await loadDashboard();
      await loadMeta();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Renewal failed.');
    } finally {
      setRenewSubmitting(false);
    }
  };

  const handleMarkAttendance = async (member: MemberRow) => {
    try {
      await apiFetch('/api/gym/attendance', {
        method: 'POST',
        body: JSON.stringify({ memberId: member.id }),
      });
      onToast('success', `${member.fullName} marked present today.`);
      const r = await apiFetch<{ records: typeof attendanceRecords }>('/api/gym/attendance');
      setAttendanceRecords(r.records);
      await loadDashboard();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to mark attendance.');
    }
  };

  const handleDeleteMember = async (member: MemberRow) => {
    try {
      await apiFetch(`/api/gym/members/${member.id}`, {
        method: 'DELETE',
      });
      onToast('success', `${member.fullName} deleted from admission records.`);
      setConfirmDeleteId(null);
      await Promise.all([loadDashboard(), loadMeta()]);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to delete member.');
    }
  };

  const handleUpdateLeadStatus = async (leadId: number, status: string) => {
    try {
      await apiFetch(`/api/gym/leads/${leadId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status, assignToMe: true }),
      });
      onToast('success', `Lead status updated to ${status}.`);
      const r = await apiFetch<{ leads: LeadRecord[] }>('/api/gym/leads');
      setLeads(r.leads);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to update lead.');
    }
  };

  const endedMembers = useMemo(
    () => members.filter((m) => m.computedStatus === 'expired' || m.urgency?.isExpired),
    [members],
  );

  const dashboardRows = useMemo(() => {
    if (dashboardFilter === 'expired') return expiringList.filter((i) => i.isExpired);
    if (dashboardFilter === 'expiring') return expiringList.filter((i) => !i.isExpired && i.remainingDays <= 7);
    return expiringList;
  }, [expiringList, dashboardFilter]);

  const filteredMembers = members.filter((m) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.trim().toLowerCase();
    return (
      m.fullName.toLowerCase().includes(q) ||
      m.mobile.toLowerCase().includes(q) ||
      m.memberCode.toLowerCase().includes(q)
    );
  });

  const renewMatches = members.filter((m) => {
    if (!renewSearch.trim()) return true;
    const q = renewSearch.trim().toLowerCase();
    return (
      m.fullName.toLowerCase().includes(q) ||
      m.mobile.toLowerCase().includes(q) ||
      m.memberCode.toLowerCase().includes(q)
    );
  });

  return (
    <div className="min-h-screen bg-[#0B0B0F] text-white pb-24 md:pb-8">
      {/* Compact Sticky Top Bar */}
      <header className="sticky top-0 z-30 h-14 px-4 lg:px-8 bg-[#15151C]/95 backdrop-blur-md border-b border-white/10 flex items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm font-bold text-white truncate">{gym?.name || 'Trainer Desk'}</p>
        </div>

        {/* Desktop Nav Links (1024px+ / iPad Landscape & Desktop) */}
        <nav className="hidden lg:flex items-center gap-1" aria-label="Trainer navigation">
          {[
            { id: 'home', label: 'Dashboard' },
            { id: 'register', label: 'Register Member' },
            { id: 'renew', label: 'Renewals' },
            { id: 'members', label: 'Member Search' },
            { id: 'expired', label: `Ended (${endedMembers.length})` },
            { id: 'attendance', label: 'Attendance' },
            { id: 'leads', label: 'Leads' },
            { id: 'alerts', label: 'Alerts' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as TrainerTab)}
              className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                tab === item.id
                  ? 'bg-[#B7FF3C] text-[#0B0B0F] font-semibold'
                  : 'text-[#A1A1AA] hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setTab('alerts')}
            aria-label="Open notifications"
            className="min-h-[44px] min-w-[44px] rounded-xl bg-[#1C1C25] border border-white/10 flex items-center justify-center relative"
          >
            <Bell className="w-4 h-4 text-white" />
            {(stats?.unreadNotificationsCount ?? 0) > 0 && (
              <span className="absolute -top-1 -right-1 px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-[#B7FF3C] text-[#0B0B0F]">
                {stats?.unreadNotificationsCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={onLogout}
            aria-label="Sign out"
            className="min-h-[44px] px-3 rounded-xl bg-[#1C1C25] border border-white/10 text-xs text-[#A1A1AA] hover:text-white inline-flex items-center gap-1.5"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Sign Out</span>
          </button>
        </div>
      </header>

      {/* Tablet Portrait Nav Strip (768px - 1023px / iPad) */}
      <nav
        className="hidden md:flex lg:hidden items-center gap-2 px-4 py-2.5 bg-[#15151C] border-b border-white/10 overflow-x-auto"
        aria-label="Tablet trainer navigation"
      >
        {[
          { id: 'home', label: 'Dashboard' },
          { id: 'register', label: 'Register Member' },
          { id: 'renew', label: 'Renewals' },
          { id: 'members', label: 'Member Search' },
          { id: 'expired', label: `Ended (${endedMembers.length})` },
          { id: 'attendance', label: 'Attendance' },
          { id: 'leads', label: 'Leads' },
          { id: 'alerts', label: 'Alerts' },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id as TrainerTab)}
            className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
              tab === item.id
                ? 'bg-[#B7FF3C] text-[#0B0B0F] font-semibold'
                : 'bg-[#1C1C25] text-[#A1A1AA] hover:text-white'
            }`}
          >
            {item.label}
          </button>
        ))}
      </nav>

      {/* Secondary Mobile Quick Pills for Ended / Attendance / Leads */}
      <div className="md:hidden flex items-center gap-2 px-4 pt-3 overflow-x-auto">
        {[
          { id: 'expired', label: `Ended (${endedMembers.length})` },
          { id: 'attendance', label: 'Attendance' },
          { id: 'leads', label: 'Leads' },
          { id: 'alerts', label: 'Notifications' },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id as TrainerTab)}
            className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 ${
              tab === item.id
                ? 'bg-[#B7FF3C] text-[#0B0B0F]'
                : 'bg-[#15151C] border border-white/10 text-[#A1A1AA]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <main className="max-w-6xl mx-auto p-4 lg:p-8 space-y-6">
        {/* TRAINER DASHBOARD */}
        {tab === 'home' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-xl sm:text-2xl font-bold text-white">Trainer Operations</h1>
                <p className="text-xs text-[#A1A1AA]">
                  Signed in as {user.name} · Quick member onboarding & expiry follow-up
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTab('register')}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#B7FF3C] text-[#0B0B0F] font-semibold text-sm inline-flex items-center gap-2"
              >
                <UserPlus className="w-4 h-4" />
                New Member Registration
              </button>
            </div>

            {stats && (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                {[
                  { label: 'Total Members', value: stats.totalMembers },
                  { label: 'Active', value: stats.activeMembers },
                  { label: "Today's Reg.", value: stats.newRegistrationsToday },
                  { label: 'Expiring <= 7d', value: stats.expiringSoonCount, accent: true },
                  { label: 'Ended / Expired', value: stats.expiredMembers, onClick: () => setTab('expired') },
                  { label: 'Renewals', value: stats.totalRenewals },
                ].map((k) => (
                  <div
                    key={k.label}
                    onClick={k.onClick}
                    className={`p-3.5 rounded-2xl bg-[#1C1C25] border border-white/10 ${
                      k.onClick ? 'cursor-pointer hover:border-red-400/40' : ''
                    }`}
                  >
                    <p className="text-[11px] text-[#A1A1AA]">{k.label}</p>
                    <p className={`text-xl font-bold font-mono-nums mt-0.5 ${k.accent ? 'text-[#B7FF3C]' : 'text-white'}`}>
                      {k.value}
                    </p>
                  </div>
                ))}
              </div>
            )}

            <BulkPdfExportBar gymName={gym?.name} onToast={onToast} />

            {/* PROMINENT EXPIRING SOON & ENDED SECTION */}
            <section className="p-4 sm:p-5 rounded-2xl bg-[#15151C] border border-white/10 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold tracking-tight text-white">
                    MEMBERSHIPS EXPIRING & ENDED
                  </h2>
                  <p className="text-xs text-[#A1A1AA]">
                    Click any photo to zoom · Green &gt;7d · Yellow 3–7d · Orange 1–2d · Red Today · Grey Ended
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { id: 'all', label: `All (${expiringList.length})` },
                    { id: 'expiring', label: `Expiring <=7d` },
                    { id: 'expired', label: `Ended (${endedMembers.length})` },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setDashboardFilter(f.id as typeof dashboardFilter)}
                      className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-medium ${
                        dashboardFilter === f.id
                          ? 'bg-[#B7FF3C] text-[#0B0B0F] font-semibold'
                          : 'bg-[#1C1C25] text-[#A1A1AA] hover:text-white'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              {dashboardRows.length === 0 ? (
                <div className="p-6 text-center rounded-xl bg-[#1C1C25] border border-white/10 space-y-3">
                  <p className="text-sm text-[#A1A1AA]">No matching memberships in this view.</p>
                  {expiringList.length === 0 && (
                    <button
                      type="button"
                      onClick={() => setTab('register')}
                      className="min-h-[44px] px-4 py-2 rounded-xl bg-[#B7FF3C] text-[#0B0B0F] font-semibold text-sm"
                    >
                      Register First Member
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-2.5">
                  {dashboardRows.map((item) => (
                    <div
                      key={item.memberId}
                      className="p-3.5 rounded-2xl bg-[#1C1C25] border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <ProtectedImage
                          photoId={item.photoId}
                          alt={item.fullName}
                          caption={`${item.memberCode} · ${item.mobile} · Exp: ${item.expiryDate}`}
                          className="w-12 h-12 rounded-full object-cover shrink-0 border border-white/10"
                        />
                        <button
                          type="button"
                          onClick={() => setInspectMemberId(item.memberId)}
                          className="text-left min-w-0 flex-1 hover:opacity-90"
                        >
                          <p className="text-sm font-semibold text-white truncate">{item.fullName}</p>
                          <p className="text-xs font-mono-nums text-[#A1A1AA] break-words sm:truncate">
                            {item.mobile} · {item.packageName} · Exp: {item.expiryDate}
                            {item.pendingAmount > 0 ? ` · Pending ${formatCurrencyINR(item.pendingAmount)}` : ''}
                          </p>
                        </button>
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-2.5 shrink-0">
                        <UrgencyLabel
                          urgency={{
                            remainingDays: item.remainingDays,
                            statusKey: item.statusKey,
                            label: item.label,
                            isExpired: item.isExpired,
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const found = members.find((m) => m.id === item.memberId);
                            if (found) startRenewForMember(found);
                          }}
                          className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#B7FF3C] text-[#0B0B0F] font-semibold text-xs inline-flex items-center gap-1"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          Renew
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {/* NEW MEMBER REGISTRATION */}
        {tab === 'register' && (
          <form
            onSubmit={handleRegisterMember}
            className="max-w-3xl mx-auto p-5 sm:p-6 rounded-2xl bg-[#15151C] border border-white/10 space-y-6"
          >
            <div>
              <h1 className="text-xl font-bold text-white">New Member Registration</h1>
              <p className="text-xs text-[#A1A1AA]">
                Collect personal details, mandatory client photograph, and initial payment.
              </p>
            </div>

            <PhotoCaptureInput
              value={regForm.photoBase64}
              onChange={(val) => setRegForm({ ...regForm, photoBase64: val })}
            />

            <div className="space-y-3">
              <h2 className="text-sm font-semibold text-[#B7FF3C]">Personal Information</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="reg-name" className="block text-xs text-[#A1A1AA] mb-1">
                    Full Name *
                  </label>
                  <input
                    id="reg-name"
                    type="text"
                    required
                    value={regForm.fullName}
                    onChange={(e) => setRegForm({ ...regForm, fullName: e.target.value })}
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white"
                  />
                </div>
                <div>
                  <label htmlFor="reg-mobile" className="block text-xs text-[#A1A1AA] mb-1">
                    Mobile Number *
                  </label>
                  <input
                    id="reg-mobile"
                    type="tel"
                    required
                    value={regForm.mobile}
                    onChange={(e) => setRegForm({ ...regForm, mobile: e.target.value })}
                    placeholder="10-digit mobile number"
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white font-mono-nums"
                  />
                </div>
                <div>
                  <label htmlFor="reg-email" className="block text-xs text-[#A1A1AA] mb-1">
                    Email (optional)
                  </label>
                  <input
                    id="reg-email"
                    type="email"
                    value={regForm.email}
                    onChange={(e) => setRegForm({ ...regForm, email: e.target.value })}
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label htmlFor="reg-dob" className="block text-xs text-[#A1A1AA]">
                      Date of Birth
                    </label>
                    {calculateAgeFromDob(regForm.dobOrAge) !== null && (
                      <span className="text-[11px] font-mono-nums text-[#B7FF3C]">
                        Age: {calculateAgeFromDob(regForm.dobOrAge)} yrs
                      </span>
                    )}
                  </div>
                  <input
                    id="reg-dob"
                    type="date"
                    max={getTodayISO()}
                    value={/^\d{4}-\d{2}-\d{2}$/.test(regForm.dobOrAge) ? regForm.dobOrAge : ''}
                    onChange={(e) => setRegForm({ ...regForm, dobOrAge: e.target.value })}
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white font-mono-nums"
                  />
                </div>
                <div>
                  <label htmlFor="reg-gender" className="block text-xs text-[#A1A1AA] mb-1">
                    Gender (optional)
                  </label>
                  <select
                    id="reg-gender"
                    value={regForm.gender}
                    onChange={(e) => setRegForm({ ...regForm, gender: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B0B0F] border border-white/10 text-sm text-white"
                  >
                    <option value="">Prefer not to say</option>
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="reg-emergency" className="block text-xs text-[#A1A1AA] mb-1">
                    Emergency Contact (optional)
                  </label>
                  <input
                    id="reg-emergency"
                    type="text"
                    value={regForm.emergencyContact}
                    onChange={(e) => setRegForm({ ...regForm, emergencyContact: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B0B0F] border border-white/10 text-sm text-white"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="reg-address" className="block text-xs text-[#A1A1AA] mb-1">
                    Full Address (optional)
                  </label>
                  <input
                    id="reg-address"
                    type="text"
                    value={regForm.address}
                    onChange={(e) => setRegForm({ ...regForm, address: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B0B0F] border border-white/10 text-sm text-white"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-3 pt-2 border-t border-white/10">
              <h2 className="text-sm font-semibold text-[#B7FF3C]">Membership & Payment</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="reg-pkg" className="block text-xs text-[#A1A1AA] mb-1">
                    Membership Package *
                  </label>
                  <select
                    id="reg-pkg"
                    required
                    value={regForm.packageId}
                    onChange={(e) => {
                      const pkg = packages.find((p) => p.id === Number(e.target.value));
                      setRegForm({
                        ...regForm,
                        packageId: e.target.value,
                        paidAmount: pkg ? String(Number(pkg.price)) : regForm.paidAmount,
                      });
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B0B0F] border border-white/10 text-sm text-white"
                  >
                    {packages.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} — {formatCurrencyINR(p.price)} ({p.durationValue} {p.durationType})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="reg-start" className="block text-xs text-[#A1A1AA] mb-1">
                    Membership Start Date *
                  </label>
                  <input
                    id="reg-start"
                    type="date"
                    required
                    value={regForm.startDate}
                    onChange={(e) => setRegForm({ ...regForm, startDate: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B0B0F] border border-white/10 text-sm text-white font-mono-nums"
                  />
                </div>
                <div>
                  <label htmlFor="reg-discount" className="block text-xs text-[#A1A1AA] mb-1">
                    Discount (INR)
                  </label>
                  <input
                    id="reg-discount"
                    type="number"
                    min={0}
                    value={regForm.discountAmount}
                    onChange={(e) => setRegForm({ ...regForm, discountAmount: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B0B0F] border border-white/10 text-sm text-white font-mono-nums"
                  />
                </div>
                <div>
                  <label htmlFor="reg-paid" className="block text-xs text-[#A1A1AA] mb-1">
                    Amount Paid Now (INR)
                  </label>
                  <input
                    id="reg-paid"
                    type="number"
                    min={0}
                    required
                    value={regForm.paidAmount}
                    onChange={(e) => setRegForm({ ...regForm, paidAmount: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B0B0F] border border-white/10 text-sm text-white font-mono-nums"
                  />
                </div>
                <div>
                  <label htmlFor="reg-method" className="block text-xs text-[#A1A1AA] mb-1">
                    Payment Method
                  </label>
                  <select
                    id="reg-method"
                    value={regForm.paymentMethod}
                    onChange={(e) => setRegForm({ ...regForm, paymentMethod: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B0B0F] border border-white/10 text-sm text-white"
                  >
                    <option value="Cash">Cash</option>
                    <option value="UPI">UPI</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="Card">Card</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="reg-trainer" className="block text-xs text-[#A1A1AA] mb-1">
                    Assigned Trainer
                  </label>
                  <select
                    id="reg-trainer"
                    value={regForm.assignedTrainerId}
                    onChange={(e) => setRegForm({ ...regForm, assignedTrainerId: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B0B0F] border border-white/10 text-sm text-white"
                  >
                    <option value="">Unassigned</option>
                    {trainers.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="reg-goal" className="block text-xs text-[#A1A1AA] mb-1">
                    Fitness Goal
                  </label>
                  <input
                    id="reg-goal"
                    type="text"
                    value={regForm.fitnessGoal}
                    onChange={(e) => setRegForm({ ...regForm, fitnessGoal: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B0B0F] border border-white/10 text-sm text-white"
                  />
                </div>
                <div>
                  <label htmlFor="reg-ref" className="block text-xs text-[#A1A1AA] mb-1">
                    Transaction Ref (optional)
                  </label>
                  <input
                    id="reg-ref"
                    type="text"
                    value={regForm.referenceNo}
                    onChange={(e) => setRegForm({ ...regForm, referenceNo: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B0B0F] border border-white/10 text-sm text-white"
                  />
                </div>
              </div>

              {regPreview && (
                <div className="p-4 rounded-xl bg-[#1C1C25] border border-white/10 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div>
                    <span className="text-[#A1A1AA]">Calculated Expiry</span>
                    <p className="font-mono-nums font-bold text-white mt-0.5">{regPreview.expiry}</p>
                  </div>
                  <div>
                    <span className="text-[#A1A1AA]">Final Payable</span>
                    <p className="font-mono-nums font-bold text-white mt-0.5">
                      {formatCurrencyINR(regPreview.finalPayable)}
                    </p>
                  </div>
                  <div>
                    <span className="text-[#A1A1AA]">Paying Today</span>
                    <p className="font-mono-nums font-bold text-[#B7FF3C] mt-0.5">
                      {formatCurrencyINR(regPreview.paidAmount)}
                    </p>
                  </div>
                  <div>
                    <span className="text-[#A1A1AA]">Pending Balance</span>
                    <p className="font-mono-nums font-bold text-orange-400 mt-0.5">
                      {formatCurrencyINR(regPreview.pendingAmount)}
                    </p>
                  </div>
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={regSubmitting}
              className="w-full min-h-[48px] py-3 rounded-xl bg-[#B7FF3C] text-[#0B0B0F] font-bold text-sm disabled:opacity-60"
            >
              {regSubmitting ? 'Saving Member & Photograph...' : 'Complete Registration'}
            </button>
          </form>
        )}

        {/* ADMITTED MEMBERS MANAGE & DELETE INSIDE ADMISSION PORTAL */}
        {tab === 'register' && (
          <section className="max-w-3xl mx-auto p-5 sm:p-6 rounded-2xl bg-[#15151C] border border-white/10 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-white">Admission Portal — Manage & Delete Members</h2>
                <p className="text-xs text-[#A1A1AA]">
                  View recent admissions, click any photo to zoom, or delete a member record if needed.
                </p>
              </div>
              <input
                type="text"
                value={admissionSearch}
                onChange={(e) => setAdmissionSearch(e.target.value)}
                placeholder="Filter by name, ID, or mobile..."
                className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#0B0B0F] border border-white/10 text-sm text-white sm:w-64"
              />
            </div>

            {members.length === 0 ? (
              <p className="text-xs text-[#A1A1AA]">No members admitted yet.</p>
            ) : (
              <div className="space-y-2 max-h-96 overflow-y-auto">
                {members
                  .filter((m) => {
                    if (!admissionSearch.trim()) return true;
                    const q = admissionSearch.trim().toLowerCase();
                    return (
                      m.fullName.toLowerCase().includes(q) ||
                      m.mobile.toLowerCase().includes(q) ||
                      m.memberCode.toLowerCase().includes(q)
                    );
                  })
                  .map((m) => (
                    <div
                      key={m.id}
                      className="p-3 rounded-xl bg-[#1C1C25] border border-white/10 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <ProtectedImage
                          photoId={m.photoId}
                          alt={m.fullName}
                          caption={`${m.memberCode} · Admitted ${m.joiningDate}`}
                          className="w-11 h-11 rounded-xl object-cover shrink-0 border border-white/10"
                        />
                        <button
                          type="button"
                          onClick={() => setInspectMemberId(m.id)}
                          className="text-left min-w-0 flex-1 hover:opacity-90"
                        >
                          <p className="text-sm font-semibold text-white truncate">{m.fullName}</p>
                          <p className="text-xs font-mono-nums text-[#A1A1AA] truncate">
                            {m.memberCode} · {m.mobile} · Admitted {m.joiningDate}
                          </p>
                        </button>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <UrgencyLabel urgency={m.urgency} />
                        {confirmDeleteId === m.id ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleDeleteMember(m)}
                              className="min-h-[38px] px-3 py-1.5 rounded-lg bg-red-500 text-white text-xs font-semibold"
                            >
                              Confirm Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="min-h-[38px] px-2.5 py-1.5 rounded-lg bg-[#0B0B0F] border border-white/10 text-xs text-[#A1A1AA]"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(m.id)}
                            aria-label={`Delete ${m.fullName}`}
                            className="min-h-[38px] px-3 py-1.5 rounded-lg bg-red-500/15 border border-red-500/30 text-red-300 hover:bg-red-500/25 text-xs font-medium inline-flex items-center gap-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Delete
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
              </div>
            )}
          </section>
        )}

        {/* MEMBERSHIP RENEWAL */}
        {tab === 'renew' && (
          <div className="max-w-3xl mx-auto space-y-5">
            <div className="p-5 rounded-2xl bg-[#15151C] border border-white/10 space-y-4">
              <h1 className="text-xl font-bold text-white">Membership Renewal</h1>
              <input
                type="text"
                value={renewSearch}
                onChange={(e) => setRenewSearch(e.target.value)}
                placeholder="Search member by name, mobile, or ID to renew..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B0B0F] border border-white/10 text-sm text-white"
              />
              {!selectedRenewMember && (
                <div className="space-y-2 max-h-72 overflow-y-auto">
                  {renewMatches.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => startRenewForMember(m)}
                      className="w-full p-3 rounded-xl bg-[#1C1C25] border border-white/10 hover:border-[#B7FF3C]/50 flex items-center justify-between text-left"
                    >
                      <div className="flex items-center gap-3">
                        <ProtectedImage photoId={m.photoId} alt={m.fullName} className="w-10 h-10 rounded-full object-cover" />
                        <div>
                          <p className="text-sm font-semibold text-white">{m.fullName}</p>
                          <p className="text-xs font-mono-nums text-[#A1A1AA]">
                            {m.memberCode} · {m.mobile} · Exp: {m.expiryDate}
                          </p>
                        </div>
                      </div>
                      <UrgencyLabel urgency={m.urgency} />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {selectedRenewMember && (
              <form
                onSubmit={handleRenewSubmit}
                className="p-5 rounded-2xl bg-[#15151C] border border-[#B7FF3C]/40 space-y-4"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <ProtectedImage
                      photoId={selectedRenewMember.photoId}
                      alt={selectedRenewMember.fullName}
                      className="w-12 h-12 rounded-xl object-cover"
                    />
                    <div>
                      <h2 className="text-base font-bold text-white">{selectedRenewMember.fullName}</h2>
                      <p className="text-xs font-mono-nums text-[#A1A1AA]">
                        {selectedRenewMember.memberCode} · Prior Exp: {selectedRenewMember.expiryDate}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedRenewMember(null)}
                    className="text-xs text-[#A1A1AA] hover:text-white"
                  >
                    Change Member
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-[#A1A1AA] mb-1">Renewal Package</label>
                    <select
                      value={renewForm.packageId}
                      onChange={(e) => {
                        const pkg = packages.find((p) => p.id === Number(e.target.value));
                        setRenewForm({
                          ...renewForm,
                          packageId: e.target.value,
                          amountReceived: pkg ? String(Number(pkg.price)) : renewForm.amountReceived,
                        });
                      }}
                      className="w-full px-3 py-2.5 rounded-xl bg-[#0B0B0F] border border-white/10 text-sm text-white"
                    >
                      {packages.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} — {formatCurrencyINR(p.price)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-[#A1A1AA] mb-1">New Start Date</label>
                    <input
                      type="date"
                      required
                      value={renewForm.startDate}
                      onChange={(e) => setRenewForm({ ...renewForm, startDate: e.target.value })}
                      className="w-full px-3 py-2.5 rounded-xl bg-[#0B0B0F] border border-white/10 text-sm text-white font-mono-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#A1A1AA] mb-1">Amount Received (INR)</label>
                    <input
                      type="number"
                      min={0}
                      required
                      value={renewForm.amountReceived}
                      onChange={(e) => setRenewForm({ ...renewForm, amountReceived: e.target.value })}
                      className="w-full px-3 py-2.5 rounded-xl bg-[#0B0B0F] border border-white/10 text-sm text-white font-mono-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#A1A1AA] mb-1">Payment Method</label>
                    <select
                      value={renewForm.paymentMethod}
                      onChange={(e) => setRenewForm({ ...renewForm, paymentMethod: e.target.value })}
                      className="w-full px-3 py-2.5 rounded-xl bg-[#0B0B0F] border border-white/10 text-sm text-white"
                    >
                      <option value="UPI">UPI</option>
                      <option value="Cash">Cash</option>
                      <option value="Bank Transfer">Bank Transfer</option>
                      <option value="Card">Card</option>
                    </select>
                  </div>
                </div>

                {renewPreview && (
                  <div className="p-3 rounded-xl bg-[#1C1C25] text-xs flex flex-wrap justify-between gap-2">
                    <span className="text-[#A1A1AA]">
                      New Expiry: <strong className="text-white font-mono-nums">{renewPreview.expiry}</strong>
                    </span>
                    <span className="text-[#A1A1AA]">
                      Pending Balance:{' '}
                      <strong className="text-orange-400 font-mono-nums">
                        {formatCurrencyINR(renewPreview.pendingAmount)}
                      </strong>
                    </span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={renewSubmitting}
                  className="w-full min-h-[46px] rounded-xl bg-[#B7FF3C] text-[#0B0B0F] font-bold text-sm"
                >
                  {renewSubmitting ? 'Processing Renewal...' : 'Confirm Renewal & Issue Receipt'}
                </button>
              </form>
            )}
          </div>
        )}

        {/* FAST MEMBER SEARCH */}
        {tab === 'members' && (
          <div className="space-y-4">
            <BulkPdfExportBar gymName={gym?.name} onToast={onToast} />

            <div className="relative">
              <Search className="w-4 h-4 text-[#A1A1AA] absolute left-3.5 top-3.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Fast search by member name, mobile number, or Member ID..."
                className="w-full pl-10 pr-4 py-3 rounded-2xl bg-[#15151C] border border-white/10 text-sm text-white"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredMembers.map((m) => (
                <div
                  key={m.id}
                  className="p-4 rounded-2xl bg-[#1C1C25] border border-white/10 hover:border-[#B7FF3C]/50 flex flex-col gap-3"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <ProtectedImage
                        photoId={m.photoId}
                        alt={m.fullName}
                        caption={`${m.memberCode} · ${m.mobile}`}
                        className="w-12 h-12 rounded-xl object-cover shrink-0 border border-white/10"
                      />
                      <button
                        type="button"
                        onClick={() => setInspectMemberId(m.id)}
                        className="min-w-0 text-left flex-1 hover:opacity-90"
                      >
                        <p className="text-sm font-bold text-white truncate">{m.fullName}</p>
                        <p className="text-xs font-mono-nums text-[#A1A1AA] truncate">
                          {m.memberCode} · {m.mobile}
                        </p>
                        <p className="text-xs text-[#A1A1AA] truncate">
                          {m.packageName} · Pending {formatCurrencyINR(m.pendingFees ?? 0)}
                        </p>
                      </button>
                    </div>
                    <UrgencyLabel urgency={m.urgency} />
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/5 text-xs">
                    <span className="font-mono-nums text-[#A1A1AA]">
                      Joined {m.joiningDate} · Exp {m.expiryDate}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setInspectMemberId(m.id)}
                        className="px-2.5 py-1 rounded-lg bg-[#15151C] border border-white/10 text-white hover:border-[#B7FF3C]/50"
                      >
                        Details
                      </button>
                      {confirmDeleteId === m.id ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleDeleteMember(m)}
                            className="px-2.5 py-1 rounded-lg bg-red-500 text-white font-semibold"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-1 rounded-lg bg-[#15151C] text-[#A1A1AA]"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(m.id)}
                          aria-label={`Delete ${m.fullName}`}
                          className="px-2.5 py-1 rounded-lg bg-red-500/15 border border-red-500/30 text-red-300 hover:bg-red-500/25 inline-flex items-center gap-1"
                        >
                          <Trash2 className="w-3 h-3" />
                          Delete
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ENDED SUBSCRIPTIONS (FULL DETAILS + ZOOMABLE PHOTO) */}
        {tab === 'expired' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-xl font-bold text-white">
                  Ended Subscriptions ({endedMembers.length})
                </h1>
                <p className="text-xs text-[#A1A1AA]">
                  Members whose subscription has ended — click any photo to zoom or renew/delete directly.
                </p>
              </div>
            </div>

            <BulkPdfExportBar gymName={gym?.name} onToast={onToast} />

            <EndedSubscriptionsCardList
              members={endedMembers}
              canRenew={true}
              canDelete={true}
              onInspect={(m) => setInspectMemberId(m.id)}
              onRenew={(m) => startRenewForMember(m)}
              onDelete={handleDeleteMember}
            />
          </div>
        )}

        {/* MANUAL ATTENDANCE */}
        {tab === 'attendance' && (
          <div className="space-y-5">
            <div className="p-5 rounded-2xl bg-[#15151C] border border-white/10 space-y-3">
              <h1 className="text-lg font-bold text-white">Manual Daily Attendance ({getTodayISO()})</h1>
              <input
                type="text"
                value={attendanceSearch}
                onChange={(e) => setAttendanceSearch(e.target.value)}
                placeholder="Find member to mark present..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B0B0F] border border-white/10 text-sm text-white"
              />
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {members
                  .filter((m) =>
                    attendanceSearch.trim()
                      ? m.fullName.toLowerCase().includes(attendanceSearch.toLowerCase()) ||
                        m.mobile.includes(attendanceSearch)
                      : true,
                  )
                  .map((m) => {
                    const marked = attendanceRecords.some((a) => a.memberId === m.id);
                    return (
                      <div
                        key={m.id}
                        className="p-3 rounded-xl bg-[#1C1C25] flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3">
                          <ProtectedImage photoId={m.photoId} alt={m.fullName} className="w-9 h-9 rounded-full object-cover" />
                          <div>
                            <p className="text-sm font-medium text-white">{m.fullName}</p>
                            <p className="text-xs font-mono-nums text-[#A1A1AA]">{m.mobile}</p>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={marked}
                          onClick={() => handleMarkAttendance(m)}
                          className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-semibold ${
                            marked
                              ? 'bg-emerald-500/20 text-emerald-300 cursor-default'
                              : 'bg-[#B7FF3C] text-[#0B0B0F]'
                          }`}
                        >
                          {marked ? 'Present Today' : 'Mark Present'}
                        </button>
                      </div>
                    );
                  })}
              </div>
            </div>
          </div>
        )}

        {/* LEADS */}
        {tab === 'leads' && (
          <div className="space-y-3">
            <h1 className="text-lg font-bold text-white">Website Enquiries & Leads</h1>
            {leads.length === 0 ? (
              <p className="text-sm text-[#A1A1AA]">No leads yet.</p>
            ) : (
              leads.map((l) => (
                <div key={l.id} className="p-4 rounded-2xl bg-[#1C1C25] border border-white/10 space-y-2">
                  <div className="flex flex-wrap justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-white">{l.name}</p>
                      <p className="text-xs font-mono-nums text-[#A1A1AA]">
                        <PhoneCall className="w-3 h-3 inline mr-1" />
                        {l.mobile} · {l.interestedPackageName}
                      </p>
                    </div>
                    <select
                      value={l.status}
                      onChange={(e) => handleUpdateLeadStatus(l.id, e.target.value)}
                      className="px-3 py-1.5 rounded-lg bg-[#0B0B0F] border border-white/10 text-xs text-white"
                    >
                      {[
                        'New',
                        'Contacted',
                        'Interested',
                        'Trial Booked',
                        'Converted',
                        'Not Interested',
                        'Follow-up Required',
                      ].map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>
                  {l.message && <p className="text-xs text-[#A1A1AA]">{l.message}</p>}
                </div>
              ))
            )}
          </div>
        )}

        {/* NOTIFICATIONS */}
        {tab === 'alerts' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h1 className="text-lg font-bold text-white">Automated Expiry Notifications</h1>
              <span className="text-xs text-[#A1A1AA]">
                {whatsappConfigured
                  ? 'WhatsApp Business API Connected'
                  : 'In-App & Email Active (WhatsApp API not configured yet)'}
              </span>
            </div>
            {notifications.length === 0 ? (
              <p className="text-sm text-[#A1A1AA]">No expiry notifications triggered yet.</p>
            ) : (
              notifications.map((n) => (
                <div key={n.id} className="p-4 rounded-2xl bg-[#1C1C25] border border-white/10 space-y-1">
                  <p className="text-sm font-semibold text-white">{n.title}</p>
                  <p className="text-xs text-[#A1A1AA]">{n.message}</p>
                  <p className="text-[11px] font-mono-nums text-[#A1A1AA]">
                    {n.scheduledForDate} · Method: {n.deliveryMethod}
                  </p>
                </div>
              ))
            )}
          </div>
        )}
      </main>

      {/* Mobile Fixed Bottom Thumb Navigation (<= 64px height -> < 8% of 844px viewport) */}
      <nav
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 h-16 bg-[#15151C]/95 backdrop-blur-md border-t border-white/10 grid grid-cols-4 items-center"
        aria-label="Mobile trainer navigation"
      >
        {[
          { id: 'home', label: 'Home', icon: Home },
          { id: 'register', label: 'Register', icon: UserPlus },
          { id: 'renew', label: 'Renew', icon: CreditCard },
          { id: 'members', label: 'Members', icon: Users },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as TrainerTab)}
              className={`h-full flex flex-col items-center justify-center gap-1 ${
                active ? 'text-[#B7FF3C]' : 'text-[#A1A1AA]'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px] font-medium">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {inspectMemberId && (
        <MemberProfileModal
          memberId={inspectMemberId}
          canEditPersonal={true}
          canRecordPayment={true}
          canDelete={true}
          onClose={() => setInspectMemberId(null)}
          onUpdated={() => {
            loadDashboard();
            loadMeta();
          }}
          onDeleted={() => {
            loadDashboard();
            loadMeta();
          }}
          onToast={onToast}
        />
      )}

      {receiptModal && gym && (
        <PaymentReceiptModal
          payment={receiptModal.payment}
          gymName={gym.name}
          memberName={receiptModal.memberName}
          onClose={() => setReceiptModal(null)}
        />
      )}
    </div>
  );
}
