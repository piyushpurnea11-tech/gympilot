import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  Bell,
  CalendarCheck,
  Download,
  ExternalLink,
  LogOut,
  Menu,
  Package,
  Receipt,
  Settings,
  UserCheck,
  Users,
  UserX,
  X,
} from 'lucide-react';
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import { apiFetch, downloadCsv, downloadPdfReport } from '../lib/api.ts';
import { formatCurrencyINR } from '../utils/gymLogic.ts';
import { BulkPdfExportBar } from './BulkPdfExportBar.tsx';
import { EndedSubscriptionsCardList } from './EndedSubscriptionsCardList.tsx';
import { ProtectedImage } from './ProtectedImage.tsx';
import { MemberProfileModal } from './SharedModals.tsx';
import { UrgencyLabel } from './StatusBadge.tsx';
import type {
  ActivityLogRecord,
  AuthUser,
  ExpenseRecord,
  GymRecord,
  LeadRecord,
  MemberRow,
  NotificationRecord,
  PackageRecord,
  PaymentRecord,
  TrainerRecord,
} from '../types/platform.ts';

type OwnerTab =
  | 'overview'
  | 'members'
  | 'expired'
  | 'expiring'
  | 'reports'
  | 'expenses'
  | 'packages'
  | 'trainers'
  | 'leads'
  | 'notifications'
  | 'settings';

export function OwnerPanel({
  user,
  onLogout,
  onNavigateWebsite,
  onToast,
}: {
  user: AuthUser;
  onLogout: () => void;
  onNavigateWebsite: (slug: string) => void;
  onToast: (type: 'success' | 'error' | 'info', msg: string) => void;
}) {
  const [tab, setTab] = useState<OwnerTab>('overview');
  const [mobileMenu, setMobileMenu] = useState(false);

  const [dashboard, setDashboard] = useState<{
    gym: GymRecord;
    stats: {
      totalMembers: number;
      activeMembers: number;
      expiredMembers: number;
      expiringSoonCount: number;
      newRegistrationsToday: number;
      newRegistrationsMonth: number;
      todayCollections: number;
      monthlyCollections: number;
      monthlyExpenses: number;
      pendingPaymentsTotal: number;
      totalRenewals: number;
      todayAttendanceCount: number;
      unreadNotificationsCount: number;
    };
    expiringSoonList: Array<{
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
      pendingAmount: number;
    }>;
    recentTransactions: PaymentRecord[];
    recentActivity: ActivityLogRecord[];
    revenueChart: Array<{ date: string; amount: number }>;
  } | null>(null);

  const [members, setMembers] = useState<MemberRow[]>([]);
  const [memberSearch, setMemberSearch] = useState('');
  const [expiredSearch, setExpiredSearch] = useState('');
  const [expiryFilter, setExpiryFilter] = useState('7d');
  const [inspectMemberId, setInspectMemberId] = useState<number | null>(null);

  // Reports
  const [reports, setReports] = useState<{
    summary: {
      dailyCollection: number;
      weeklyCollection: number;
      monthlyCollection: number;
      totalPending: number;
      renewalRevenue: number;
    };
    packageWiseRevenue: Array<{ packageName: string; amount: number }>;
    trainerWiseRegistrations: Array<{
      trainerName: string;
      registrations: number;
      renewals: number;
    }>;
    paymentHistory: PaymentRecord[];
  } | null>(null);

  // Expenses
  const [expensesData, setExpensesData] = useState<{
    month: string;
    expenses: ExpenseRecord[];
    monthlySummary: {
      monthlyIncome: number;
      monthlyExpenses: number;
      estimatedOperatingProfit: number;
      note: string;
    };
  } | null>(null);
  const [newExpense, setNewExpense] = useState({
    category: 'Rent',
    title: '',
    amount: '',
    paymentMethod: 'Bank Transfer',
    notes: '',
  });

  // Packages
  const [packages, setPackages] = useState<PackageRecord[]>([]);
  const [newPkg, setNewPkg] = useState({
    name: '',
    durationValue: '1',
    durationType: 'months',
    price: '',
    discountPercent: '0',
    description: '',
  });

  // Trainers & Attendance
  const [trainersData, setTrainersData] = useState<{
    trainers: TrainerRecord[];
    trainerActivityLogs: ActivityLogRecord[];
  } | null>(null);
  const [attendanceToday, setAttendanceToday] = useState<
    Array<{ id: number; memberName: string; checkInTime: string; markedByName: string }>
  >([]);

  // Leads & Notifications
  const [leadsData, setLeadsData] = useState<{
    leads: LeadRecord[];
    metrics: { totalEnquiries: number; convertedEnquiries: number; conversionRate: number };
  } | null>(null);
  const [notificationsList, setNotificationsList] = useState<NotificationRecord[]>([]);

  // Settings
  const [changeRequests, setChangeRequests] = useState<
    Array<{ id: string; field: string; requestedValue: string; reason: string; status: string }>
  >([]);
  const [changeForm, setChangeForm] = useState({
    field: 'openingHours',
    requestedValue: '',
    reason: '',
  });

  const loadDashboard = async () => {
    const res = await apiFetch<typeof dashboard>('/api/gym/dashboard');
    setDashboard(res);
  };

  const loadMembers = async (exp = 'all', qOverride?: string) => {
    const params = new URLSearchParams({
      q: qOverride !== undefined ? qOverride : memberSearch,
      expiry: exp,
      pageSize: '500',
    });
    const res = await apiFetch<{ members: MemberRow[] }>(`/api/gym/members?${params.toString()}`);
    setMembers(res.members);
  };

  useEffect(() => {
    loadDashboard().catch((e) => onToast('error', e.message));
  }, []);

  useEffect(() => {
    if (tab === 'members') loadMembers('all').catch((e) => onToast('error', e.message));
    if (tab === 'expired') loadMembers('all', '').catch((e) => onToast('error', e.message));
    if (tab === 'expiring') loadMembers(expiryFilter).catch((e) => onToast('error', e.message));
    if (tab === 'reports')
      apiFetch<typeof reports>('/api/gym/reports')
        .then(setReports)
        .catch((e) => onToast('error', e.message));
    if (tab === 'expenses')
      apiFetch<typeof expensesData>('/api/gym/expenses')
        .then(setExpensesData)
        .catch((e) => onToast('error', e.message));
    if (tab === 'packages')
      apiFetch<{ packages: PackageRecord[] }>('/api/gym/packages')
        .then((r) => setPackages(r.packages))
        .catch((e) => onToast('error', e.message));
    if (tab === 'trainers') {
      apiFetch<typeof trainersData>('/api/gym/trainers')
        .then(setTrainersData)
        .catch((e) => onToast('error', e.message));
      apiFetch<{ records: typeof attendanceToday }>('/api/gym/attendance')
        .then((r) => setAttendanceToday(r.records))
        .catch(() => {});
    }
    if (tab === 'leads')
      apiFetch<typeof leadsData>('/api/gym/leads')
        .then(setLeadsData)
        .catch((e) => onToast('error', e.message));
    if (tab === 'notifications')
      apiFetch<{ notifications: NotificationRecord[] }>('/api/gym/notifications')
        .then((r) => setNotificationsList(r.notifications))
        .catch((e) => onToast('error', e.message));
    if (tab === 'settings')
      apiFetch<{ changeRequests: typeof changeRequests }>('/api/gym/settings')
        .then((r) => setChangeRequests(r.changeRequests))
        .catch((e) => onToast('error', e.message));
  }, [tab, expiryFilter]);

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/gym/expenses', {
        method: 'POST',
        body: JSON.stringify({ ...newExpense, amount: Number(newExpense.amount) }),
      });
      onToast('success', 'Expense recorded.');
      setNewExpense({ category: 'Rent', title: '', amount: '', paymentMethod: 'Bank Transfer', notes: '' });
      const res = await apiFetch<typeof expensesData>('/api/gym/expenses');
      setExpensesData(res);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to record expense.');
    }
  };

  const handleAddPackage = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/gym/packages', {
        method: 'POST',
        body: JSON.stringify({
          ...newPkg,
          durationValue: Number(newPkg.durationValue),
          price: Number(newPkg.price),
          discountPercent: Number(newPkg.discountPercent),
        }),
      });
      onToast('success', 'Membership package created.');
      setNewPkg({
        name: '',
        durationValue: '1',
        durationType: 'months',
        price: '',
        discountPercent: '0',
        description: '',
      });
      const res = await apiFetch<{ packages: PackageRecord[] }>('/api/gym/packages');
      setPackages(res.packages);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to create package.');
    }
  };

  const handleSubmitChangeRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<{ requests: typeof changeRequests }>(
        '/api/gym/settings/request-change',
        {
          method: 'POST',
          body: JSON.stringify(changeForm),
        },
      );
      setChangeRequests(res.requests);
      setChangeForm({ field: 'openingHours', requestedValue: '', reason: '' });
      onToast('success', 'Change request submitted to PR CREATIONS for approval.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to submit request.');
    }
  };

  const navItems: Array<{ id: OwnerTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'overview', label: 'Owner Dashboard', icon: BarChart3 },
    { id: 'members', label: 'Members', icon: Users },
    {
      id: 'expired',
      label: `Ended Subscriptions${dashboard ? ` (${dashboard.stats.expiredMembers})` : ''}`,
      icon: UserX,
    },
    { id: 'expiring', label: 'Upcoming Expirations', icon: AlertCircle },
    { id: 'reports', label: 'Financial Reports', icon: Receipt },
    { id: 'expenses', label: 'Expenses & Profit', icon: Receipt },
    { id: 'packages', label: 'Packages', icon: Package },
    { id: 'trainers', label: 'Trainers & Attendance', icon: UserCheck },
    { id: 'leads', label: 'Website Leads', icon: CalendarCheck },
    { id: 'notifications', label: 'Notifications', icon: Bell },
    { id: 'settings', label: 'Gym Settings', icon: Settings },
  ];

  const expiredMembersList = members.filter((m) => {
    if (m.computedStatus !== 'expired') return false;
    const q = expiredSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      m.fullName.toLowerCase().includes(q) ||
      m.mobile.toLowerCase().includes(q) ||
      m.memberCode.toLowerCase().includes(q)
    );
  });

  return (
    <div className="min-h-screen bg-[#0B0B0F] text-white flex flex-col lg:flex-row">
      {/* Mobile Header */}
      <div className="lg:hidden flex items-center justify-between px-4 py-3 bg-[#15151C] border-b border-white/10 sticky top-0 z-30">
        <span className="font-bold text-white truncate">{dashboard?.gym.name || 'Gym Owner Panel'}</span>
        <button
          type="button"
          onClick={() => setMobileMenu(!mobileMenu)}
          aria-label="Toggle owner navigation"
          className="min-h-[44px] min-w-[44px] p-2 rounded-lg bg-[#1C1C25] flex items-center justify-center"
        >
          {mobileMenu ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Sidebar */}
      <aside
        className={`${
          mobileMenu ? 'block' : 'hidden'
        } lg:block w-full lg:w-64 shrink-0 bg-[#15151C] border-r border-white/10 flex flex-col justify-between p-4`}
      >
        <div className="space-y-6">
          <div className="hidden lg:block px-2 pt-1">
            <div className="text-base font-bold text-white truncate">
              {dashboard?.gym.name || 'Gym Owner'}
            </div>
            <div className="text-xs text-[#A1A1AA] mt-0.5">Owner Operations & Reports</div>
          </div>

          <nav className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setTab(item.id);
                    setMobileMenu(false);
                  }}
                  className={`w-full min-h-[40px] px-3 py-2 rounded-xl text-sm font-medium flex items-center gap-3 transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#B7FF3C] text-[#0B0B0F] font-semibold'
                      : 'text-[#A1A1AA] hover:text-white hover:bg-white/5'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="pt-4 mt-6 border-t border-white/10 space-y-2">
          {dashboard?.gym && (
            <button
              type="button"
              onClick={() => onNavigateWebsite(dashboard.gym.slug)}
              className="w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-[#1C1C25] border border-white/10 text-xs text-[#B7FF3C] flex items-center justify-center gap-1.5"
            >
              View Public Website <ExternalLink className="w-3.5 h-3.5" />
            </button>
          )}
          <div className="px-2 pt-1">
            <div className="text-xs font-medium text-white truncate">{user.name}</div>
            <div className="text-[11px] text-[#A1A1AA] truncate">GYM OWNER</div>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-[#1C1C25] border border-white/10 text-xs text-[#A1A1AA] hover:text-white flex items-center justify-center gap-2"
          >
            <LogOut className="w-3.5 h-3.5" /> Sign Out
          </button>
        </div>
      </aside>

      <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/10">
          <div>
            <p className="text-xs text-[#A1A1AA]">
              {dashboard?.gym.name || 'Gym'} / {navItems.find((n) => n.id === tab)?.label}
            </p>
            <h1 className="text-2xl font-bold text-white mt-0.5">
              {navItems.find((n) => n.id === tab)?.label}
            </h1>
          </div>
        </div>

        {/* OWNER OVERVIEW */}
        {tab === 'overview' && dashboard && (
          <div className="space-y-6">
            <BulkPdfExportBar
              gymId={dashboard.gym.id}
              gymName={dashboard.gym.name}
              onToast={onToast}
            />

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { label: 'Total Members', value: dashboard.stats.totalMembers, sub: `${dashboard.stats.activeMembers} active`, onClick: () => setTab('members') },
                { label: 'Expiring / Ended', value: dashboard.stats.expiringSoonCount, sub: `${dashboard.stats.expiredMembers} ended · View all`, onClick: () => setTab('expired') },
                { label: "Today's Collection", value: formatCurrencyINR(dashboard.stats.todayCollections), sub: 'Real-time', accent: true },
                { label: 'Monthly Collection', value: formatCurrencyINR(dashboard.stats.monthlyCollections), sub: `Pending ${formatCurrencyINR(dashboard.stats.pendingPaymentsTotal)}` },
                { label: 'New Registrations', value: dashboard.stats.newRegistrationsMonth, sub: `${dashboard.stats.newRegistrationsToday} today` },
                { label: 'Renewals Completed', value: dashboard.stats.totalRenewals, sub: 'Total renewals' },
                { label: 'Attendance Today', value: dashboard.stats.todayAttendanceCount, sub: 'Manual check-ins' },
                { label: 'Alerts Unread', value: dashboard.stats.unreadNotificationsCount, sub: 'Expiry reminders' },
              ].map((kpi) =>
                kpi.onClick ? (
                  <button
                    key={kpi.label}
                    type="button"
                    onClick={kpi.onClick}
                    className="p-4 rounded-2xl bg-[#1C1C25] border border-white/10 hover:border-[#B7FF3C]/50 text-left transition-colors"
                  >
                    <p className="text-xs text-[#A1A1AA]">{kpi.label}</p>
                    <p className={`text-xl font-bold font-mono-nums mt-1 ${kpi.accent ? 'text-[#B7FF3C]' : 'text-white'}`}>
                      {kpi.value}
                    </p>
                    <p className="text-[11px] text-[#B7FF3C] mt-0.5">{kpi.sub}</p>
                  </button>
                ) : (
                  <div key={kpi.label} className="p-4 rounded-2xl bg-[#1C1C25] border border-white/10">
                    <p className="text-xs text-[#A1A1AA]">{kpi.label}</p>
                    <p className={`text-xl font-bold font-mono-nums mt-1 ${kpi.accent ? 'text-[#B7FF3C]' : 'text-white'}`}>
                      {kpi.value}
                    </p>
                    <p className="text-[11px] text-[#A1A1AA] mt-0.5">{kpi.sub}</p>
                  </div>
                ),
              )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="p-5 rounded-2xl bg-[#15151C] border border-white/10 space-y-3">
                <h2 className="text-sm font-semibold text-white">Daily Collection Trend</h2>
                <div className="h-56">
                  {dashboard.revenueChart.length === 0 ? (
                    <div className="h-full flex items-center justify-center text-xs text-[#A1A1AA]">
                      No transactions recorded yet.
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={dashboard.revenueChart}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#27272A" />
                        <XAxis dataKey="date" stroke="#A1A1AA" fontSize={11} />
                        <YAxis stroke="#A1A1AA" fontSize={11} />
                        <Tooltip contentStyle={{ backgroundColor: '#15151C', borderColor: '#3F3F46' }} />
                        <Area type="monotone" dataKey="amount" stroke="#B7FF3C" fill="#B7FF3C" fillOpacity={0.18} />
                      </AreaChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </div>

              <div className="p-5 rounded-2xl bg-[#15151C] border border-white/10 space-y-3">
                <h2 className="text-sm font-semibold text-white">Recent Transactions</h2>
                <div className="divide-y divide-white/5 max-h-56 overflow-y-auto text-xs">
                  {dashboard.recentTransactions.length === 0 ? (
                    <p className="text-[#A1A1AA] py-4">No transactions yet.</p>
                  ) : (
                    dashboard.recentTransactions.map((t) => (
                      <div key={t.id} className="py-2.5 flex justify-between">
                        <div>
                          <span className="font-medium text-white">{t.memberName}</span>
                          <span className="text-[#A1A1AA] ml-2 font-mono-nums">{t.receiptNo}</span>
                        </div>
                        <span className="font-mono-nums text-[#B7FF3C] font-semibold">
                          {formatCurrencyINR(t.amount)}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* MEMBERS TABLE */}
        {tab === 'members' && (
          <div className="space-y-4">
            <BulkPdfExportBar
              gymId={dashboard?.gym.id}
              gymName={dashboard?.gym.name}
              onToast={onToast}
            />

            <div className="flex flex-wrap gap-3">
              <input
                type="text"
                value={memberSearch}
                onChange={(e) => setMemberSearch(e.target.value)}
                placeholder="Search member name, mobile, or ID..."
                className="flex-1 min-w-[200px] max-w-md min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#15151C] border border-white/10 text-base sm:text-sm text-white"
              />
              <button
                type="button"
                onClick={() => loadMembers('all')}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#B7FF3C] text-[#0B0B0F] font-semibold text-sm"
              >
                Search
              </button>
            </div>
            <div className="overflow-x-auto rounded-2xl bg-[#15151C] border border-white/10">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#1C1C25] text-[#A1A1AA]">
                  <tr>
                    <th className="p-3">Member</th>
                    <th className="p-3">Mobile</th>
                    <th className="p-3">Joining</th>
                    <th className="p-3">Package</th>
                    <th className="p-3">Start → Expiry</th>
                    <th className="p-3 text-right">Total / Paid / Pending</th>
                    <th className="p-3">Status</th>
                    <th className="p-3">Trainer</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {members.map((m) => (
                    <tr
                      key={m.id}
                      onClick={() => setInspectMemberId(m.id)}
                      className="hover:bg-white/[0.03] cursor-pointer"
                    >
                      <td className="p-3">
                        <div className="flex items-center gap-2.5">
                          <ProtectedImage
                            photoId={m.photoId}
                            alt={m.fullName}
                            caption={`${m.memberCode} · ${m.mobile}`}
                            className="w-8 h-8 rounded-full object-cover"
                          />
                          <div>
                            <div className="font-medium text-white">{m.fullName}</div>
                            <div className="font-mono-nums text-[11px] text-[#A1A1AA]">{m.memberCode}</div>
                          </div>
                        </div>
                      </td>
                      <td className="p-3 font-mono-nums text-white">{m.mobile}</td>
                      <td className="p-3 font-mono-nums text-[#A1A1AA]">{m.joiningDate}</td>
                      <td className="p-3 text-white">{m.packageName}</td>
                      <td className="p-3 font-mono-nums text-[#A1A1AA]">
                        {m.startDate} → {m.expiryDate}
                      </td>
                      <td className="p-3 text-right font-mono-nums">
                        <span className="text-white">{formatCurrencyINR(m.totalFees ?? 0)}</span> /{' '}
                        <span className="text-[#B7FF3C]">{formatCurrencyINR(m.paidFees ?? 0)}</span> /{' '}
                        <span className="text-orange-400">{formatCurrencyINR(m.pendingFees ?? 0)}</span>
                      </td>
                      <td className="p-3">
                        <UrgencyLabel urgency={m.urgency} />
                      </td>
                      <td className="p-3 text-[#A1A1AA]">{m.assignedTrainerName}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ENDED SUBSCRIPTIONS */}
        {tab === 'expired' && (
          <div className="space-y-4">
            <BulkPdfExportBar
              gymId={dashboard?.gym.id}
              gymName={dashboard?.gym.name}
              onToast={onToast}
            />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-white">
                  Ended Subscriptions ({expiredMembersList.length})
                </h2>
                <p className="text-xs text-[#A1A1AA]">
                  All members whose subscription has ended with full admission, fee, and contact details. Click any photo to zoom.
                </p>
              </div>
              <input
                type="text"
                value={expiredSearch}
                onChange={(e) => setExpiredSearch(e.target.value)}
                placeholder="Filter ended members by name, mobile, ID..."
                className="w-full sm:w-72 min-h-[44px] px-3.5 py-2 rounded-xl bg-[#15151C] border border-white/10 text-base sm:text-sm text-white"
              />
            </div>

            <EndedSubscriptionsCardList
              members={expiredMembersList}
              canRenew={false}
              canDelete={false}
              onInspect={(m) => setInspectMemberId(m.id)}
            />
          </div>
        )}

        {/* UPCOMING MEMBERSHIP EXPIRATIONS */}
        {tab === 'expiring' && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {[
                { id: '7d', label: 'Within 7 Days' },
                { id: '3d', label: 'Within 3 Days' },
                { id: '2d', label: 'Within 2 Days' },
                { id: 'today', label: 'Expiring Today' },
                { id: 'expired', label: 'Already Expired' },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setExpiryFilter(f.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-medium ${
                    expiryFilter === f.id
                      ? 'bg-[#B7FF3C] text-[#0B0B0F] font-semibold'
                      : 'bg-[#15151C] border border-white/10 text-[#A1A1AA] hover:text-white'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="space-y-2">
              {members.length === 0 ? (
                <div className="p-8 text-center rounded-2xl bg-[#15151C] border border-white/10 text-sm text-[#A1A1AA]">
                  No memberships match this expiry window.
                </div>
              ) : (
                members.map((m) => (
                  <div
                    key={m.id}
                    onClick={() => setInspectMemberId(m.id)}
                    className="p-4 rounded-2xl bg-[#1C1C25] border border-white/10 flex flex-wrap items-center justify-between gap-3 cursor-pointer hover:border-[#B7FF3C]/40"
                  >
                    <div className="flex items-center gap-3">
                      <ProtectedImage
                        photoId={m.photoId}
                        alt={m.fullName}
                        caption={`${m.memberCode} · ${m.mobile} · Exp: ${m.expiryDate}`}
                        className="w-10 h-10 rounded-full object-cover"
                      />
                      <div>
                        <p className="text-sm font-semibold text-white">{m.fullName}</p>
                        <p className="text-xs font-mono-nums text-[#A1A1AA]">
                          {m.mobile} · {m.packageName} · Exp: {m.expiryDate}
                        </p>
                      </div>
                    </div>
                    <UrgencyLabel urgency={m.urgency} />
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* FINANCIAL REPORTS */}
        {tab === 'reports' && reports && (
          <div className="space-y-6">
            <BulkPdfExportBar
              gymId={dashboard?.gym.id}
              gymName={dashboard?.gym.name}
              onToast={onToast}
            />

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() =>
                  downloadCsv(
                    'gym-financial-report.csv',
                    ['Receipt', 'Date', 'Member', 'Method', 'Recorded By', 'Amount'],
                    reports.paymentHistory.map((p) => [
                      p.receiptNo,
                      p.paymentDate,
                      p.memberName || '',
                      p.paymentMethod,
                      p.recordedByName,
                      p.amount,
                    ]),
                  )
                }
                className="px-3.5 py-2 rounded-xl bg-[#1C1C25] border border-white/10 text-xs text-white inline-flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" /> Export CSV
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadPdfReport(
                    'gym-financial-report.pdf',
                    `${dashboard?.gym.name || 'Gym'} — Financial Report`,
                    'Generated from live database transactions',
                    [
                      `Daily: INR ${reports.summary.dailyCollection} | Weekly: INR ${reports.summary.weeklyCollection}`,
                      `Monthly: INR ${reports.summary.monthlyCollection} | Pending: INR ${reports.summary.totalPending}`,
                    ],
                    ['Receipt', 'Date', 'Member', 'Method', 'Amount'],
                    reports.paymentHistory.map((p) => [
                      p.receiptNo,
                      p.paymentDate,
                      p.memberName || '',
                      p.paymentMethod,
                      p.amount,
                    ]),
                  )
                }
                className="px-3.5 py-2 rounded-xl bg-[#B7FF3C] text-[#0B0B0F] font-semibold text-xs inline-flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" /> Export PDF
              </button>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
              {[
                { label: 'Daily Collection', val: reports.summary.dailyCollection },
                { label: 'Weekly Collection', val: reports.summary.weeklyCollection },
                { label: 'Monthly Collection', val: reports.summary.monthlyCollection },
                { label: 'Renewal Revenue', val: reports.summary.renewalRevenue },
                { label: 'Total Pending', val: reports.summary.totalPending },
              ].map((s) => (
                <div key={s.label} className="p-4 rounded-2xl bg-[#1C1C25] border border-white/10">
                  <p className="text-xs text-[#A1A1AA]">{s.label}</p>
                  <p className="text-lg font-bold font-mono-nums text-white mt-1">
                    {formatCurrencyINR(s.val)}
                  </p>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="p-5 rounded-2xl bg-[#15151C] border border-white/10">
                <h2 className="text-sm font-semibold text-white mb-3">Package-Wise Revenue</h2>
                <div className="h-52">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={reports.packageWiseRevenue}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#27272A" />
                      <XAxis dataKey="packageName" stroke="#A1A1AA" fontSize={11} />
                      <YAxis stroke="#A1A1AA" fontSize={11} />
                      <Tooltip contentStyle={{ backgroundColor: '#15151C', borderColor: '#3F3F46' }} />
                      <Bar dataKey="amount" fill="#B7FF3C" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="p-5 rounded-2xl bg-[#15151C] border border-white/10 space-y-2">
                <h2 className="text-sm font-semibold text-white">Trainer-Wise Registrations & Renewals</h2>
                {reports.trainerWiseRegistrations.map((tr) => (
                  <div key={tr.trainerName} className="p-3 rounded-xl bg-[#1C1C25] flex justify-between text-xs">
                    <span className="font-medium text-white">{tr.trainerName}</span>
                    <span className="font-mono-nums text-[#A1A1AA]">
                      {tr.registrations} registrations · {tr.renewals} renewals
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* EXPENSES & OPERATING PROFIT */}
        {tab === 'expenses' && expensesData && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-4 rounded-2xl bg-[#1C1C25] border border-white/10">
                <p className="text-xs text-[#A1A1AA]">Monthly Income ({expensesData.month})</p>
                <p className="text-xl font-bold font-mono-nums text-[#B7FF3C] mt-1">
                  {formatCurrencyINR(expensesData.monthlySummary.monthlyIncome)}
                </p>
              </div>
              <div className="p-4 rounded-2xl bg-[#1C1C25] border border-white/10">
                <p className="text-xs text-[#A1A1AA]">Monthly Expenses</p>
                <p className="text-xl font-bold font-mono-nums text-red-400 mt-1">
                  {formatCurrencyINR(expensesData.monthlySummary.monthlyExpenses)}
                </p>
              </div>
              <div className="p-4 rounded-2xl bg-[#1C1C25] border border-white/10">
                <p className="text-xs text-[#A1A1AA]">Estimated Operating Profit</p>
                <p className="text-xl font-bold font-mono-nums text-white mt-1">
                  {formatCurrencyINR(expensesData.monthlySummary.estimatedOperatingProfit)}
                </p>
                <p className="text-[11px] text-[#A1A1AA] mt-0.5">{expensesData.monthlySummary.note}</p>
              </div>
            </div>

            <form
              onSubmit={handleAddExpense}
              className="p-5 rounded-2xl bg-[#15151C] border border-white/10 grid grid-cols-1 sm:grid-cols-5 gap-3"
            >
              <select
                value={newExpense.category}
                onChange={(e) => setNewExpense({ ...newExpense, category: e.target.value })}
                className="px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-sm text-white"
              >
                {['Rent', 'Electricity', 'Trainer Salaries', 'Equipment', 'Maintenance', 'Marketing', 'Cleaning', 'Other'].map(
                  (c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ),
                )}
              </select>
              <input
                type="text"
                required
                value={newExpense.title}
                onChange={(e) => setNewExpense({ ...newExpense, title: e.target.value })}
                placeholder="Expense Title"
                className="px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-sm text-white"
              />
              <input
                type="number"
                required
                min={1}
                value={newExpense.amount}
                onChange={(e) => setNewExpense({ ...newExpense, amount: e.target.value })}
                placeholder="Amount (INR)"
                className="px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-sm text-white"
              />
              <select
                value={newExpense.paymentMethod}
                onChange={(e) => setNewExpense({ ...newExpense, paymentMethod: e.target.value })}
                className="px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-sm text-white"
              >
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="UPI">UPI</option>
                <option value="Cash">Cash</option>
              </select>
              <button
                type="submit"
                className="min-h-[40px] px-4 py-2 rounded-xl bg-[#B7FF3C] text-[#0B0B0F] font-semibold text-sm"
              >
                Record Expense
              </button>
            </form>

            <div className="overflow-x-auto rounded-2xl bg-[#15151C] border border-white/10">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#1C1C25] text-[#A1A1AA]">
                  <tr>
                    <th className="p-3">Date</th>
                    <th className="p-3">Category</th>
                    <th className="p-3">Title</th>
                    <th className="p-3">Method</th>
                    <th className="p-3 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {expensesData.expenses.map((ex) => (
                    <tr key={ex.id}>
                      <td className="p-3 font-mono-nums text-[#A1A1AA]">{ex.expenseDate}</td>
                      <td className="p-3 text-white">{ex.category}</td>
                      <td className="p-3 text-white">{ex.title}</td>
                      <td className="p-3 text-[#A1A1AA]">{ex.paymentMethod}</td>
                      <td className="p-3 text-right font-mono-nums text-red-400">
                        {formatCurrencyINR(ex.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* MEMBERSHIP PACKAGES */}
        {tab === 'packages' && (
          <div className="space-y-6">
            <form
              onSubmit={handleAddPackage}
              className="p-5 rounded-2xl bg-[#15151C] border border-white/10 grid grid-cols-1 sm:grid-cols-6 gap-3"
            >
              <input
                type="text"
                required
                value={newPkg.name}
                onChange={(e) => setNewPkg({ ...newPkg, name: e.target.value })}
                placeholder="Package Name"
                className="sm:col-span-2 px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-sm text-white"
              />
              <input
                type="number"
                required
                min={1}
                value={newPkg.durationValue}
                onChange={(e) => setNewPkg({ ...newPkg, durationValue: e.target.value })}
                placeholder="Duration"
                className="px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-sm text-white"
              />
              <select
                value={newPkg.durationType}
                onChange={(e) => setNewPkg({ ...newPkg, durationType: e.target.value })}
                className="px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-sm text-white"
              >
                <option value="days">Days</option>
                <option value="months">Months</option>
                <option value="years">Years</option>
              </select>
              <input
                type="number"
                required
                min={0}
                value={newPkg.price}
                onChange={(e) => setNewPkg({ ...newPkg, price: e.target.value })}
                placeholder="Price (INR)"
                className="px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-sm text-white"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#B7FF3C] text-[#0B0B0F] font-semibold text-sm"
              >
                Add Package
              </button>
            </form>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {packages.map((p) => (
                <div key={p.id} className="p-5 rounded-2xl bg-[#1C1C25] border border-white/10 space-y-2">
                  <div className="flex justify-between items-start">
                    <h3 className="font-bold text-white">{p.name}</h3>
                    <span className="font-mono-nums font-bold text-[#B7FF3C]">
                      {formatCurrencyINR(p.price)}
                    </span>
                  </div>
                  <p className="text-xs text-[#A1A1AA]">
                    Duration: {p.durationValue} {p.durationType} · {p.validityNote}
                  </p>
                  <p className="text-xs text-[#A1A1AA]">{p.description}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TRAINERS & ATTENDANCE */}
        {tab === 'trainers' && trainersData && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {trainersData.trainers.map((t) => (
                <div key={t.id} className="p-5 rounded-2xl bg-[#1C1C25] border border-white/10 flex gap-4">
                  <img
                    src={t.photoUrl || '/src/assets/images/trainer_portrait_lead_1797485173075.jpg'}
                    alt={t.name}
                    referrerPolicy="no-referrer"
                    className="w-16 h-16 rounded-xl object-cover shrink-0"
                  />
                  <div className="space-y-1 text-xs">
                    <h3 className="text-base font-bold text-white">{t.name}</h3>
                    <p className="text-[#B7FF3C]">{t.specialization}</p>
                    <p className="text-[#A1A1AA]">
                      {t.qualification} · {t.experienceYears} yrs exp
                    </p>
                    <p className="font-mono-nums text-white pt-1">
                      Assigned: {t.assignedMembers ?? 0} · Registered: {t.registeredCount ?? 0} · Renewals:{' '}
                      {t.renewalsCount ?? 0}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            <div className="p-5 rounded-2xl bg-[#15151C] border border-white/10 space-y-3">
              <h2 className="text-sm font-semibold text-white">Today's Manual Attendance ({attendanceToday.length})</h2>
              {attendanceToday.length === 0 ? (
                <p className="text-xs text-[#A1A1AA]">No check-ins recorded today yet.</p>
              ) : (
                <div className="divide-y divide-white/5 text-xs">
                  {attendanceToday.map((a) => (
                    <div key={a.id} className="py-2 flex justify-between">
                      <span className="text-white font-medium">{a.memberName}</span>
                      <span className="font-mono-nums text-[#A1A1AA]">
                        {a.checkInTime} · Marked by {a.markedByName}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* LEADS */}
        {tab === 'leads' && leadsData && (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-3">
              <div className="p-4 rounded-2xl bg-[#1C1C25] border border-white/10">
                <p className="text-xs text-[#A1A1AA]">Total Enquiries</p>
                <p className="text-xl font-bold font-mono-nums text-white">{leadsData.metrics.totalEnquiries}</p>
              </div>
              <div className="p-4 rounded-2xl bg-[#1C1C25] border border-white/10">
                <p className="text-xs text-[#A1A1AA]">Converted</p>
                <p className="text-xl font-bold font-mono-nums text-[#B7FF3C]">
                  {leadsData.metrics.convertedEnquiries}
                </p>
              </div>
              <div className="p-4 rounded-2xl bg-[#1C1C25] border border-white/10">
                <p className="text-xs text-[#A1A1AA]">Conversion Rate</p>
                <p className="text-xl font-bold font-mono-nums text-white">
                  {leadsData.metrics.conversionRate}%
                </p>
              </div>
            </div>
            <div className="space-y-2">
              {leadsData.leads.map((l) => (
                <div key={l.id} className="p-4 rounded-2xl bg-[#1C1C25] border border-white/10 flex flex-wrap justify-between gap-2 text-xs">
                  <div>
                    <p className="text-sm font-semibold text-white">{l.name}</p>
                    <p className="font-mono-nums text-[#A1A1AA]">
                      {l.mobile} · {l.interestedPackageName} · {l.message}
                    </p>
                  </div>
                  <span className="text-[#B7FF3C] font-medium">{l.status}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* NOTIFICATIONS */}
        {tab === 'notifications' && (
          <div className="space-y-2">
            {notificationsList.length === 0 ? (
              <div className="p-8 text-center rounded-2xl bg-[#15151C] border border-white/10 text-sm text-[#A1A1AA]">
                No automated expiry alerts generated yet.
              </div>
            ) : (
              notificationsList.map((n) => (
                <div key={n.id} className="p-4 rounded-2xl bg-[#1C1C25] border border-white/10 flex flex-wrap justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-white">{n.title}</p>
                    <p className="text-xs text-[#A1A1AA] mt-0.5">{n.message}</p>
                    <p className="text-[11px] font-mono-nums text-[#A1A1AA] mt-1">
                      {n.scheduledForDate} · Delivery: {n.deliveryMethod} · Status: {n.status}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* GYM SETTINGS CHANGE REQUESTS */}
        {tab === 'settings' && (
          <div className="space-y-6 max-w-2xl">
            <form
              onSubmit={handleSubmitChangeRequest}
              className="p-5 rounded-2xl bg-[#15151C] border border-white/10 space-y-4"
            >
              <div>
                <h2 className="text-base font-bold text-white">Request Gym Profile or Policy Change</h2>
                <p className="text-xs text-[#A1A1AA]">
                  Important gym setting updates are reviewed and applied by PR CREATIONS.
                </p>
              </div>
              <select
                value={changeForm.field}
                onChange={(e) => setChangeForm({ ...changeForm, field: e.target.value })}
                className="w-full px-3 py-2.5 rounded-xl bg-[#0B0B0F] border border-white/10 text-sm text-white"
              >
                <option value="openingHours">Opening Hours</option>
                <option value="phone">Contact Phone Number</option>
                <option value="address">Gym Address</option>
                <option value="packagePricing">Membership Package Pricing</option>
                <option value="gymPhotos">Gym Photographs</option>
              </select>
              <input
                type="text"
                required
                value={changeForm.requestedValue}
                onChange={(e) => setChangeForm({ ...changeForm, requestedValue: e.target.value })}
                placeholder="New requested value..."
                className="w-full px-3 py-2.5 rounded-xl bg-[#0B0B0F] border border-white/10 text-sm text-white"
              />
              <input
                type="text"
                value={changeForm.reason}
                onChange={(e) => setChangeForm({ ...changeForm, reason: e.target.value })}
                placeholder="Reason for change"
                className="w-full px-3 py-2.5 rounded-xl bg-[#0B0B0F] border border-white/10 text-sm text-white"
              />
              <button
                type="submit"
                className="min-h-[42px] px-5 py-2 rounded-xl bg-[#B7FF3C] text-[#0B0B0F] font-semibold text-sm"
              >
                Submit Change Request
              </button>
            </form>

            <div className="space-y-2">
              {changeRequests.map((r) => (
                <div key={r.id} className="p-4 rounded-xl bg-[#1C1C25] border border-white/10 text-xs flex justify-between">
                  <div>
                    <span className="font-semibold text-white">{r.field}</span> →{' '}
                    <span className="text-[#B7FF3C]">{r.requestedValue}</span>
                    <p className="text-[#A1A1AA] mt-0.5">{r.reason}</p>
                  </div>
                  <span className="uppercase font-medium text-white">{r.status}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>

      {inspectMemberId && (
        <MemberProfileModal
          memberId={inspectMemberId}
          canEditPersonal={false}
          canRecordPayment={false}
          onClose={() => setInspectMemberId(null)}
          onToast={onToast}
        />
      )}
    </div>
  );
}
