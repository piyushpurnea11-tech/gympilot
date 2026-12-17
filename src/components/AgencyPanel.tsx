import React, { useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  Building2,
  CreditCard,
  Download,
  ExternalLink,
  Globe,
  LogOut,
  Megaphone,
  Menu,
  Plus,
  Search,
  Shield,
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
import { formatCurrencyINR, getTodayISO } from '../utils/gymLogic.ts';
import { exportAgencyAllMembersPdf } from '../utils/pdfExport.ts';
import { AgencyWebsiteEditor } from './AgencyWebsiteEditor.tsx';
import { BulkPdfExportBar } from './BulkPdfExportBar.tsx';
import { EndedSubscriptionsCardList } from './EndedSubscriptionsCardList.tsx';
import { ProtectedImage } from './ProtectedImage.tsx';
import { MemberProfileModal } from './SharedModals.tsx';
import { UrgencyLabel } from './StatusBadge.tsx';
import type {
  ActivityLogRecord,
  AuthUser,
  GymRecord,
  LeadRecord,
  MemberRow,
  PaymentRecord,
} from '../types/platform.ts';

type AgencyTab =
  | 'overview'
  | 'gyms'
  | 'members'
  | 'expired'
  | 'financials'
  | 'activity'
  | 'websites'
  | 'marketing'
  | 'users';

interface AgencyOverviewData {
  dateRange: { range: string; startDate: string; endDate: string };
  metrics: {
    totalGyms: number;
    activeGyms: number;
    totalMembers: number;
    activeMembers: number;
    expiredMembers: number;
    upcomingExpirations: number;
    newRegistrations: number;
    totalRenewals: number;
    totalFeesCollected: number;
    totalPendingPayments: number;
  };
  recentGyms: GymRecord[];
  recentMembers: MemberRow[];
  recentActivity: ActivityLogRecord[];
  dailyCollectionsSeries: Array<{ date: string; amount: number }>;
  gymWiseCollections: Array<{
    gymId: number;
    gymName: string;
    collected: number;
    memberCount: number;
  }>;
}

export function AgencyPanel({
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
  const [tab, setTab] = useState<AgencyTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Date filter
  const [dateRange, setDateRange] = useState('30d');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');

  // Overview
  const [overview, setOverview] = useState<AgencyOverviewData | null>(null);

  // Gyms
  const [gyms, setGyms] = useState<GymRecord[]>([]);
  const [gymSearch, setGymSearch] = useState('');
  const [showCreateGym, setShowCreateGym] = useState(false);
  const [selectedGymDetails, setSelectedGymDetails] = useState<{
    gym: GymRecord;
    users: Array<{ id: number; name: string; email: string; role: string; status: string }>;
    members: MemberRow[];
    payments: PaymentRecord[];
    settings: { changeRequestsJson: string } | null;
  } | null>(null);

  // Create Gym form
  const [newGym, setNewGym] = useState({
    name: '',
    ownerName: '',
    phone: '',
    email: '',
    location: '',
    address: '',
    tagline: '',
    ownerAccountEmail: '',
    ownerAccountPassword: '',
  });

  // Members
  const [allMembers, setAllMembers] = useState<MemberRow[]>([]);
  const [expiredMembers, setExpiredMembers] = useState<MemberRow[]>([]);
  const [expiredGymFilter, setExpiredGymFilter] = useState('all');
  const [expiredSearch, setExpiredSearch] = useState('');
  const [memberSearch, setMemberSearch] = useState('');
  const [memberGymFilter, setMemberGymFilter] = useState('all');
  const [memberStatusFilter, setMemberStatusFilter] = useState('all');
  const [inspectMember, setInspectMember] = useState<{ id: number; gymId: number } | null>(null);
  const [exportingAgencyPdf, setExportingAgencyPdf] = useState<'running' | 'due_today' | null>(null);

  // Financials
  const [financials, setFinancials] = useState<{
    note: string;
    summary: {
      totalCollected: number;
      totalPendingFees: number;
      renewalCollections: number;
      transactionCount: number;
    };
    paymentMethods: Array<{ method: string; amount: number }>;
    gymWise: Array<{
      gymId: number;
      gymName: string;
      collected: number;
      pending: number;
      transactionCount: number;
    }>;
    monthlyRevenue: Array<{ month: string; amount: number }>;
    transactions: PaymentRecord[];
  } | null>(null);

  // Activity Logs
  const [logs, setLogs] = useState<ActivityLogRecord[]>([]);

  // Users
  const [usersList, setUsersList] = useState<
    Array<{
      id: number;
      name: string;
      email: string;
      phone: string;
      role: string;
      gymId: number | null;
      gymName: string;
      status: string;
    }>
  >([]);
  const [newUser, setNewUser] = useState({
    gymId: '',
    role: 'TRAINER',
    name: '',
    email: '',
    phone: '',
    dob: '',
    password: '',
    qualification: 'Certified Fitness Coach',
    specialization: 'Strength & Conditioning',
  });

  // Website Editor
  const [editGymId, setEditGymId] = useState<number | null>(null);

  // Marketing
  const [marketing, setMarketing] = useState<{
    gymPerformance: Array<{
      gymId: number;
      gymName: string;
      slug: string;
      websiteVisitors: number;
      whatsappClicks: number;
      totalEnquiries: number;
      trialBookings: number;
      convertedLeads: number;
      conversionRate: number;
    }>;
    campaigns: Array<{
      id: number;
      gymId: number;
      title: string;
      offerCode: string;
      discountText: string;
      channel: string;
      startDate: string;
      endDate: string;
      status: string;
    }>;
    leads: LeadRecord[];
  } | null>(null);
  const [newCampaign, setNewCampaign] = useState({
    gymId: '',
    title: '',
    offerCode: '',
    discountText: '',
    channel: 'Website Banner',
  });

  const buildRangeQuery = () => {
    const params = new URLSearchParams({ range: dateRange });
    if (dateRange === 'custom' && customStart && customEnd) {
      params.set('start', customStart);
      params.set('end', customEnd);
    }
    return params.toString();
  };

  const loadOverview = async () => {
    const res = await apiFetch<AgencyOverviewData>(`/api/agency/overview?${buildRangeQuery()}`);
    setOverview(res);
  };

  const loadGyms = async () => {
    const res = await apiFetch<{ gyms: GymRecord[] }>(
      `/api/agency/gyms?q=${encodeURIComponent(gymSearch)}`,
    );
    setGyms(res.gyms);
    if (!editGymId && res.gyms.length > 0) {
      setEditGymId(res.gyms[0].id);
    }
  };

  const loadMembers = async () => {
    const params = new URLSearchParams({
      q: memberSearch,
      gymId: memberGymFilter,
      status: memberStatusFilter,
    });
    const res = await apiFetch<{ members: MemberRow[] }>(`/api/agency/members?${params.toString()}`);
    setAllMembers(res.members);
  };

  const loadExpiredMembers = async () => {
    const params = new URLSearchParams({
      q: expiredSearch,
      gymId: expiredGymFilter,
      status: 'expired',
    });
    const res = await apiFetch<{ members: MemberRow[] }>(`/api/agency/members?${params.toString()}`);
    setExpiredMembers(res.members);
  };

  const handleDownloadAgencyPdf = async (mode: 'running' | 'due_today') => {
    setExportingAgencyPdf(mode);
    try {
      const params = new URLSearchParams({
        gymId:
          tab === 'members'
            ? memberGymFilter
            : tab === 'expired'
              ? expiredGymFilter
              : 'all',
        status: 'all',
      });
      const res = await apiFetch<{ members: MemberRow[] }>(`/api/agency/members?${params.toString()}`);
      exportAgencyAllMembersPdf(res.members, mode);
      onToast(
        'success',
        mode === 'running'
          ? `Downloaded Total Running Records PDF (${res.members.length} members).`
          : `Downloaded Today's Subscription Dues PDF.`,
      );
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to generate PDF.');
    } finally {
      setExportingAgencyPdf(null);
    }
  };

  const loadFinancials = async () => {
    const res = await apiFetch<typeof financials>(`/api/agency/financials?${buildRangeQuery()}`);
    setFinancials(res);
  };

  const loadLogs = async () => {
    const res = await apiFetch<{ logs: ActivityLogRecord[] }>('/api/agency/activity-logs');
    setLogs(res.logs);
  };

  const loadUsers = async () => {
    const res = await apiFetch<{ users: typeof usersList }>('/api/agency/users');
    setUsersList(res.users);
  };

  const loadMarketing = async () => {
    const res = await apiFetch<typeof marketing>('/api/agency/marketing');
    setMarketing(res);
  };

  useEffect(() => {
    loadOverview().catch((e) => onToast('error', e.message));
    loadGyms().catch(() => {});
  }, [dateRange]);

  useEffect(() => {
    if (tab === 'gyms') loadGyms().catch((e) => onToast('error', e.message));
    if (tab === 'members') loadMembers().catch((e) => onToast('error', e.message));
    if (tab === 'expired') loadExpiredMembers().catch((e) => onToast('error', e.message));
    if (tab === 'financials') loadFinancials().catch((e) => onToast('error', e.message));
    if (tab === 'activity') loadLogs().catch((e) => onToast('error', e.message));
    if (tab === 'users') {
      loadUsers().catch((e) => onToast('error', e.message));
      loadGyms().catch(() => {});
    }
    if (tab === 'marketing') {
      loadMarketing().catch((e) => onToast('error', e.message));
      loadGyms().catch(() => {});
    }
    if (tab === 'websites') {
      loadGyms().catch(() => {});
    }
  }, [tab, editGymId]);

  const handleCreateGym = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/agency/gyms', {
        method: 'POST',
        body: JSON.stringify(newGym),
      });
      onToast('success', `${newGym.name} created and website provisioned.`);
      setShowCreateGym(false);
      setNewGym({
        name: '',
        ownerName: '',
        phone: '',
        email: '',
        location: '',
        address: '',
        tagline: '',
        ownerAccountEmail: '',
        ownerAccountPassword: '',
      });
      await loadGyms();
      await loadOverview();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to create gym.');
    }
  };

  const handleToggleGymStatus = async (gym: GymRecord) => {
    try {
      const nextStatus = gym.status === 'active' ? 'inactive' : 'active';
      await apiFetch(`/api/agency/gyms/${gym.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      onToast('info', `${gym.name} marked ${nextStatus}.`);
      await loadGyms();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to update status.');
    }
  };

  const handleOpenGymDetails = async (gymId: number) => {
    try {
      const res = await apiFetch<typeof selectedGymDetails>(`/api/agency/gyms/${gymId}/details`);
      setSelectedGymDetails(res);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to load gym profile.');
    }
  };

  const handleApproveChangeRequest = async (
    gymId: number,
    requestId: string,
    decision: 'approved' | 'rejected',
  ) => {
    try {
      await apiFetch(`/api/agency/settings/${gymId}/approve-request`, {
        method: 'POST',
        body: JSON.stringify({ requestId, decision }),
      });
      onToast('success', `Change request ${decision}.`);
      await handleOpenGymDetails(gymId);
      await loadGyms();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to review request.');
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    const resolvedGymId =
      newUser.role === 'SUPER_ADMIN'
        ? undefined
        : Number(newUser.gymId || gyms[0]?.id || 0) || undefined;
    if (newUser.role !== 'SUPER_ADMIN' && !resolvedGymId) {
      onToast('error', 'Please select an assigned gym.');
      return;
    }
    try {
      await apiFetch('/api/agency/users', {
        method: 'POST',
        body: JSON.stringify({
          ...newUser,
          gymId: resolvedGymId,
        }),
      });
      onToast('success', `Account created for ${newUser.name}.`);
      setNewUser({
        gymId: resolvedGymId ? String(resolvedGymId) : '',
        role: newUser.role,
        name: '',
        email: '',
        phone: '',
        dob: '',
        password: '',
        qualification: 'Certified Fitness Coach',
        specialization: 'Strength & Conditioning',
      });
      await loadUsers();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Account creation failed.');
    }
  };

  const handleResetPassword = async (userId: number, email: string) => {
    const newPassword = window.prompt(`Enter new password (6+ chars) for ${email}:`);
    if (!newPassword) return;
    try {
      await apiFetch(`/api/agency/users/${userId}/reset-password`, {
        method: 'POST',
        body: JSON.stringify({ newPassword }),
      });
      onToast('success', `Password reset for ${email}.`);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to reset password.');
    }
  };

  const handleCreateCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/agency/marketing/campaigns', {
        method: 'POST',
        body: JSON.stringify({
          ...newCampaign,
          gymId: Number(newCampaign.gymId || gyms[0]?.id),
        }),
      });
      onToast('success', 'Promotional campaign published.');
      setNewCampaign({
        gymId: '',
        title: '',
        offerCode: '',
        discountText: '',
        channel: 'Website Banner',
      });
      await loadMarketing();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to create campaign.');
    }
  };

  const navItems: Array<{ id: AgencyTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'overview', label: 'Overview', icon: BarChart3 },
    { id: 'gyms', label: 'Gyms', icon: Building2 },
    { id: 'members', label: 'All Members', icon: Users },
    {
      id: 'expired',
      label: `Ended Subscriptions${overview ? ` (${overview.metrics.expiredMembers})` : ''}`,
      icon: UserX,
    },
    { id: 'financials', label: 'Financials', icon: CreditCard },
    { id: 'activity', label: 'Activity Logs', icon: Activity },
    { id: 'websites', label: 'Website Manager', icon: Globe },
    { id: 'marketing', label: 'Marketing & Leads', icon: Megaphone },
    { id: 'users', label: 'Accounts & Roles', icon: Shield },
  ];

  return (
    <div className="min-h-screen bg-[#0B0B0F] text-white flex flex-col lg:flex-row">
      {/* Mobile Header */}
      <div className="lg:hidden flex items-center justify-between px-4 py-3 bg-[#15151C] border-b border-white/10 sticky top-0 z-30">
        <div>
          <span className="font-bold tracking-tight text-white">PR CREATIONS</span>
          <span className="text-xs text-[#B7FF3C] ml-2">Agency Master</span>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          aria-label="Toggle agency navigation"
          className="min-h-[44px] min-w-[44px] p-2 rounded-lg bg-[#1C1C25] text-white flex items-center justify-center"
        >
          {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Sidebar */}
      <aside
        className={`${
          mobileMenuOpen ? 'block' : 'hidden'
        } lg:block w-full lg:w-64 shrink-0 bg-[#15151C] border-r border-white/10 flex flex-col justify-between p-4`}
      >
        <div className="space-y-6">
          <div className="hidden lg:block px-2 pt-1">
            <div className="text-lg font-bold tracking-tight text-white">PR CREATIONS</div>
            <div className="text-xs text-[#A1A1AA] mt-0.5">Master Agency Control</div>
          </div>

          <nav className="space-y-1" aria-label="Agency admin navigation">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setTab(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full min-h-[42px] px-3 py-2 rounded-xl text-sm font-medium flex items-center gap-3 transition-colors whitespace-nowrap ${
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

        <div className="pt-4 mt-6 border-t border-white/10 space-y-3">
          <div className="px-2">
            <div className="text-xs font-medium text-white truncate">{user.name}</div>
            <div className="text-[11px] text-[#A1A1AA] truncate">{user.email}</div>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-[#1C1C25] border border-white/10 text-xs font-medium text-[#A1A1AA] hover:text-white flex items-center justify-center gap-2"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 space-y-6">
        {/* Top contextual bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-white/10">
          <div>
            <p className="text-xs text-[#A1A1AA]">
              PR CREATIONS / {navItems.find((n) => n.id === tab)?.label}
            </p>
            <h1 className="text-2xl font-bold tracking-tight text-white mt-0.5">
              {navItems.find((n) => n.id === tab)?.label}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(tab === 'overview' || tab === 'financials') && (
              <div className="flex flex-wrap items-center gap-1.5 bg-[#15151C] p-1 rounded-xl border border-white/10">
                {[
                  { id: 'today', label: 'Today' },
                  { id: '7d', label: '7D' },
                  { id: '30d', label: '30D' },
                  { id: 'this_month', label: 'This Month' },
                  { id: 'prev_month', label: 'Prev Month' },
                  { id: 'custom', label: 'Custom' },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setDateRange(f.id)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                      dateRange === f.id
                        ? 'bg-[#B7FF3C] text-[#0B0B0F]'
                        : 'text-[#A1A1AA] hover:text-white'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            )}

            {dateRange === 'custom' && (tab === 'overview' || tab === 'financials') && (
              <div className="flex items-center gap-2">
                <input
                  type="date"
                  value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg bg-[#15151C] border border-white/10 text-xs text-white"
                />
                <input
                  type="date"
                  value={customEnd}
                  onChange={(e) => setCustomEnd(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg bg-[#15151C] border border-white/10 text-xs text-white"
                />
                <button
                  type="button"
                  onClick={() => (tab === 'overview' ? loadOverview() : loadFinancials())}
                  className="px-3 py-1.5 rounded-lg bg-[#B7FF3C] text-[#0B0B0F] text-xs font-semibold"
                >
                  Apply
                </button>
              </div>
            )}
          </div>
        </div>

        {/* TAB: OVERVIEW */}
        {tab === 'overview' && overview && (
          <div className="space-y-6">
            <div className="p-4 rounded-2xl bg-[#15151C] border border-white/10 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-white">Multi-Gym Bulk PDF Downloads</p>
                <p className="text-xs text-[#A1A1AA]">
                  Download all running member admission records or today's due subscription payments across every gym at once.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={exportingAgencyPdf !== null}
                  onClick={() => handleDownloadAgencyPdf('running')}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#1C1C25] border border-white/10 hover:border-[#B7FF3C]/50 text-xs font-semibold text-white inline-flex items-center gap-2 disabled:opacity-60"
                >
                  <Download className="w-3.5 h-3.5 text-[#B7FF3C]" />
                  {exportingAgencyPdf === 'running' ? 'Generating...' : 'Total Running Records PDF'}
                </button>
                <button
                  type="button"
                  disabled={exportingAgencyPdf !== null}
                  onClick={() => handleDownloadAgencyPdf('due_today')}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#B7FF3C] text-[#0B0B0F] text-xs font-bold inline-flex items-center gap-2 disabled:opacity-60"
                >
                  <Download className="w-3.5 h-3.5" />
                  {exportingAgencyPdf === 'due_today' ? 'Generating...' : "Today's Subscription Dues PDF"}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { label: 'Registered Gyms', value: overview.metrics.totalGyms, sub: `${overview.metrics.activeGyms} active` },
                { label: 'Total Members', value: overview.metrics.totalMembers, sub: `${overview.metrics.activeMembers} active`, onClick: () => setTab('members') },
                { label: 'Expired Members', value: overview.metrics.expiredMembers, sub: 'View ended with photos', onClick: () => setTab('expired') },
                { label: 'Expiring <= 7d', value: overview.metrics.upcomingExpirations, sub: 'Upcoming alerts' },
                { label: 'New Registrations', value: overview.metrics.newRegistrations, sub: 'Selected range' },
                { label: 'Total Renewals', value: overview.metrics.totalRenewals, sub: 'Membership renewals' },
                {
                  label: 'Gym Fees Collected',
                  value: formatCurrencyINR(overview.metrics.totalFeesCollected),
                  sub: 'Separate from agency rev.',
                  accent: true,
                },
                {
                  label: 'Pending Payments',
                  value: formatCurrencyINR(overview.metrics.totalPendingPayments),
                  sub: 'Across all gyms',
                },
              ].map((card) =>
                card.onClick ? (
                  <button
                    key={card.label}
                    type="button"
                    onClick={card.onClick}
                    className="p-4 rounded-2xl bg-[#1C1C25] border border-white/10 hover:border-[#B7FF3C]/50 space-y-1 text-left transition-colors"
                  >
                    <p className="text-xs text-[#A1A1AA]">{card.label}</p>
                    <p
                      className={`text-xl font-bold font-mono-nums ${
                        card.accent ? 'text-[#B7FF3C]' : 'text-white'
                      }`}
                    >
                      {card.value}
                    </p>
                    <p className="text-[11px] text-[#B7FF3C]">{card.sub}</p>
                  </button>
                ) : (
                  <div
                    key={card.label}
                    className="p-4 rounded-2xl bg-[#1C1C25] border border-white/10 space-y-1"
                  >
                    <p className="text-xs text-[#A1A1AA]">{card.label}</p>
                    <p
                      className={`text-xl font-bold font-mono-nums ${
                        card.accent ? 'text-[#B7FF3C]' : 'text-white'
                      }`}
                    >
                      {card.value}
                    </p>
                    <p className="text-[11px] text-[#A1A1AA]">{card.sub}</p>
                  </div>
                ),
              )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="p-5 rounded-2xl bg-[#15151C] border border-white/10 space-y-3">
                <h2 className="text-sm font-semibold text-white">Daily Gym Fee Collections</h2>
                <div className="h-60">
                  {overview.dailyCollectionsSeries.length === 0 ? (
                    <div className="h-full flex items-center justify-center text-xs text-[#A1A1AA]">
                      No collections recorded in this date range yet.
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={overview.dailyCollectionsSeries}>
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
                        <Area
                          type="monotone"
                          dataKey="amount"
                          stroke="#B7FF3C"
                          fill="#B7FF3C"
                          fillOpacity={0.18}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </div>

              <div className="p-5 rounded-2xl bg-[#15151C] border border-white/10 space-y-3">
                <h2 className="text-sm font-semibold text-white">Gym-Wise Collection Comparison</h2>
                <div className="h-60">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={overview.gymWiseCollections}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#27272A" />
                      <XAxis dataKey="gymName" stroke="#A1A1AA" fontSize={11} />
                      <YAxis stroke="#A1A1AA" fontSize={11} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#15151C',
                          borderColor: '#3F3F46',
                          color: '#fff',
                        }}
                      />
                      <Bar dataKey="collected" name="Collected (INR)" fill="#B7FF3C" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="p-5 rounded-2xl bg-[#15151C] border border-white/10 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-white">Recently Added Gyms</h2>
                  <button
                    type="button"
                    onClick={() => setTab('gyms')}
                    className="text-xs text-[#B7FF3C] hover:underline"
                  >
                    Manage All
                  </button>
                </div>
                <div className="divide-y divide-white/5">
                  {overview.recentGyms.map((g) => (
                    <div key={g.id} className="py-2.5 flex items-center justify-between text-sm">
                      <div>
                        <p className="font-medium text-white">{g.name}</p>
                        <p className="text-xs text-[#A1A1AA]">
                          {g.location} · Owner: {g.ownerName}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onNavigateWebsite(g.slug)}
                        className="text-xs text-[#B7FF3C] hover:underline inline-flex items-center gap-1"
                      >
                        Site <ExternalLink className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="p-5 rounded-2xl bg-[#15151C] border border-white/10 space-y-3">
                <h2 className="text-sm font-semibold text-white">Recent Platform Activity</h2>
                <div className="divide-y divide-white/5 max-h-64 overflow-y-auto">
                  {overview.recentActivity.length === 0 ? (
                    <p className="text-xs text-[#A1A1AA] py-4">No activity logged yet.</p>
                  ) : (
                    overview.recentActivity.slice(0, 8).map((log) => (
                      <div key={log.id} className="py-2 text-xs space-y-0.5">
                        <div className="flex justify-between">
                          <span className="font-medium text-white">{log.description}</span>
                          <span className="font-mono-nums text-[#A1A1AA]">{log.activityTime}</span>
                        </div>
                        <p className="text-[#A1A1AA]">
                          {log.userName} ({log.userRole}) · {log.gymName}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB: GYMS */}
        {tab === 'gyms' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative flex-1 min-w-[240px] max-w-md">
                <Search className="w-4 h-4 text-[#A1A1AA] absolute left-3 top-3" />
                <input
                  type="text"
                  value={gymSearch}
                  onChange={(e) => setGymSearch(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && loadGyms()}
                  placeholder="Search by gym name, owner, phone, or location..."
                  className="w-full pl-9 pr-20 py-2.5 rounded-xl bg-[#15151C] border border-white/10 text-sm text-white"
                />
                <button
                  type="button"
                  onClick={loadGyms}
                  className="absolute right-1.5 top-1.5 px-3 py-1 rounded-lg bg-[#1C1C25] text-xs text-white hover:text-[#B7FF3C]"
                >
                  Search
                </button>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateGym(true)}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-[#B7FF3C] text-[#0B0B0F] font-semibold text-sm inline-flex items-center gap-2 whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                Add New Gym
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {gyms.map((g) => (
                <div
                  key={g.id}
                  className="p-5 rounded-2xl bg-[#1C1C25] border border-white/10 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-mono-nums text-[#A1A1AA]">{g.gymCode}</p>
                        <h3 className="text-base font-bold text-white">{g.name}</h3>
                      </div>
                      <span
                        className={`text-xs font-medium px-2 py-0.5 rounded border ${
                          g.status === 'active'
                            ? 'text-emerald-400 border-emerald-500/30 bg-emerald-500/10'
                            : 'text-red-400 border-red-500/30 bg-red-500/10'
                        }`}
                      >
                        {g.status === 'active' ? 'Active' : 'Inactive'}
                      </span>
                    </div>
                    <p className="text-xs text-[#A1A1AA]">
                      Owner: {g.ownerName} · {g.phone}
                    </p>
                    <p className="text-xs text-[#A1A1AA]">{g.location}</p>
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-3 border-t border-white/10 text-center">
                    <div>
                      <p className="text-[11px] text-[#A1A1AA]">Members</p>
                      <p className="text-sm font-bold font-mono-nums text-white">{g.memberCount ?? 0}</p>
                    </div>
                    <div>
                      <p className="text-[11px] text-[#A1A1AA]">Collected</p>
                      <p className="text-sm font-bold font-mono-nums text-[#B7FF3C]">
                        {formatCurrencyINR(g.totalCollected ?? 0)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-[#A1A1AA]">Visits</p>
                      <p className="text-sm font-bold font-mono-nums text-white">{g.websiteVisitors ?? 0}</p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleOpenGymDetails(g.id)}
                      className="flex-1 min-h-[38px] px-3 py-1.5 rounded-lg bg-[#15151C] border border-white/10 text-xs font-medium text-white hover:border-[#B7FF3C]/50"
                    >
                      Manage Gym
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigateWebsite(g.slug)}
                      className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#15151C] border border-white/10 text-xs font-medium text-[#B7FF3C] inline-flex items-center gap-1"
                    >
                      Website <ExternalLink className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleGymStatus(g)}
                      className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#15151C] border border-white/10 text-xs text-[#A1A1AA] hover:text-white"
                    >
                      {g.status === 'active' ? 'Deactivate' : 'Activate'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB: CENTRALIZED MEMBERS */}
        {tab === 'members' && (
          <div className="space-y-4">
            <div className="p-4 rounded-2xl bg-[#15151C] border border-white/10 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-white">Export Centralized Member Records</p>
                <p className="text-xs text-[#A1A1AA]">
                  Download all running records or today's subscription due sheet across {memberGymFilter === 'all' ? 'all gyms' : 'the selected gym'}.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={exportingAgencyPdf !== null}
                  onClick={() => handleDownloadAgencyPdf('running')}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#1C1C25] border border-white/10 hover:border-[#B7FF3C]/50 text-xs font-semibold text-white inline-flex items-center gap-2 disabled:opacity-60"
                >
                  <Download className="w-3.5 h-3.5 text-[#B7FF3C]" />
                  {exportingAgencyPdf === 'running' ? 'Generating...' : 'Total Running Records PDF'}
                </button>
                <button
                  type="button"
                  disabled={exportingAgencyPdf !== null}
                  onClick={() => handleDownloadAgencyPdf('due_today')}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#B7FF3C] text-[#0B0B0F] text-xs font-bold inline-flex items-center gap-2 disabled:opacity-60"
                >
                  <Download className="w-3.5 h-3.5" />
                  {exportingAgencyPdf === 'due_today' ? 'Generating...' : "Today's Subscription Dues PDF"}
                </button>
              </div>
            </div>

            {memberGymFilter !== 'all' && (
              <BulkPdfExportBar
                gymId={Number(memberGymFilter)}
                gymName={gyms.find((g) => String(g.id) === memberGymFilter)?.name}
                onToast={onToast}
              />
            )}

            <div className="flex flex-wrap gap-3">
              <input
                type="text"
                value={memberSearch}
                onChange={(e) => setMemberSearch(e.target.value)}
                placeholder="Search member name, mobile, ID..."
                className="flex-1 min-w-[220px] px-3.5 py-2.5 rounded-xl bg-[#15151C] border border-white/10 text-sm text-white"
              />
              <select
                value={memberGymFilter}
                onChange={(e) => setMemberGymFilter(e.target.value)}
                className="px-3 py-2.5 rounded-xl bg-[#15151C] border border-white/10 text-sm text-white"
              >
                <option value="all">All Gyms</option>
                {gyms.map((g) => (
                  <option key={g.id} value={String(g.id)}>
                    {g.name}
                  </option>
                ))}
              </select>
              <select
                value={memberStatusFilter}
                onChange={(e) => setMemberStatusFilter(e.target.value)}
                className="px-3 py-2.5 rounded-xl bg-[#15151C] border border-white/10 text-sm text-white"
              >
                <option value="all">All Statuses</option>
                <option value="active">Active</option>
                <option value="expired">Expired</option>
              </select>
              <button
                type="button"
                onClick={loadMembers}
                className="px-4 py-2.5 rounded-xl bg-[#B7FF3C] text-[#0B0B0F] font-semibold text-sm"
              >
                Filter
              </button>
            </div>

            <div className="overflow-x-auto rounded-2xl bg-[#15151C] border border-white/10">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#1C1C25] text-[#A1A1AA]">
                  <tr>
                    <th className="p-3">Member</th>
                    <th className="p-3">Mobile</th>
                    <th className="p-3">Gym</th>
                    <th className="p-3">Package</th>
                    <th className="p-3">Expiry</th>
                    <th className="p-3">Status</th>
                    <th className="p-3 text-right">Paid / Total</th>
                    <th className="p-3 text-right">Pending</th>
                    <th className="p-3">Registered By</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {allMembers.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="p-8 text-center text-[#A1A1AA]">
                        No members match your filter criteria.
                      </td>
                    </tr>
                  ) : (
                    allMembers.map((m) => (
                      <tr
                        key={m.id}
                        onClick={() => setInspectMember({ id: m.id, gymId: m.gymId })}
                        className="hover:bg-white/[0.03] cursor-pointer"
                      >
                        <td className="p-3">
                          <div className="flex items-center gap-2.5">
                            <ProtectedImage
                              photoId={m.photoId}
                              alt={m.fullName}
                              caption={`${m.memberCode} · ${m.mobile}${m.gymName ? ` · ${m.gymName}` : ''}`}
                              className="w-8 h-8 rounded-full object-cover"
                            />
                            <div>
                              <div className="font-medium text-white">{m.fullName}</div>
                              <div className="text-[11px] font-mono-nums text-[#A1A1AA]">{m.memberCode}</div>
                            </div>
                          </div>
                        </td>
                        <td className="p-3 font-mono-nums text-white">{m.mobile}</td>
                        <td className="p-3 text-[#A1A1AA]">{m.gymName}</td>
                        <td className="p-3 text-white">{m.packageName}</td>
                        <td className="p-3 font-mono-nums text-[#A1A1AA]">{m.expiryDate}</td>
                        <td className="p-3">
                          <UrgencyLabel urgency={m.urgency} />
                        </td>
                        <td className="p-3 text-right font-mono-nums text-white">
                          {formatCurrencyINR(m.paidAmount ?? 0)} / {formatCurrencyINR(m.totalFees ?? 0)}
                        </td>
                        <td className="p-3 text-right font-mono-nums text-orange-400">
                          {formatCurrencyINR(m.pendingAmount ?? 0)}
                        </td>
                        <td className="p-3 text-[#A1A1AA]">{m.registeredByName}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB: ENDED SUBSCRIPTIONS */}
        {tab === 'expired' && (
          <div className="space-y-4">
            <div className="p-4 rounded-2xl bg-[#15151C] border border-white/10 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-white">
                  Ended Subscriptions Across Gyms ({expiredMembers.length})
                </h2>
                <p className="text-xs text-[#A1A1AA]">
                  Members whose subscription has ended with full admission, contact, and fee details. Click any photo to zoom.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={exportingAgencyPdf !== null}
                  onClick={() => handleDownloadAgencyPdf('running')}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#1C1C25] border border-white/10 hover:border-[#B7FF3C]/50 text-xs font-semibold text-white inline-flex items-center gap-2 disabled:opacity-60"
                >
                  <Download className="w-3.5 h-3.5 text-[#B7FF3C]" />
                  {exportingAgencyPdf === 'running' ? 'Generating...' : 'Total Running Records PDF'}
                </button>
                <button
                  type="button"
                  disabled={exportingAgencyPdf !== null}
                  onClick={() => handleDownloadAgencyPdf('due_today')}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#B7FF3C] text-[#0B0B0F] text-xs font-bold inline-flex items-center gap-2 disabled:opacity-60"
                >
                  <Download className="w-3.5 h-3.5" />
                  {exportingAgencyPdf === 'due_today' ? 'Generating...' : "Today's Subscription Dues PDF"}
                </button>
              </div>
            </div>

            {expiredGymFilter !== 'all' && (
              <BulkPdfExportBar
                gymId={Number(expiredGymFilter)}
                gymName={gyms.find((g) => String(g.id) === expiredGymFilter)?.name}
                onToast={onToast}
              />
            )}

            <div className="flex flex-wrap gap-3">
              <input
                type="text"
                value={expiredSearch}
                onChange={(e) => setExpiredSearch(e.target.value)}
                placeholder="Search ended members by name, mobile, ID..."
                className="flex-1 min-w-[220px] min-h-[44px] px-3.5 py-2 rounded-xl bg-[#15151C] border border-white/10 text-base sm:text-sm text-white"
              />
              <select
                aria-label="Filter ended subscriptions by gym"
                value={expiredGymFilter}
                onChange={(e) => setExpiredGymFilter(e.target.value)}
                className="min-h-[44px] px-3 py-2 rounded-xl bg-[#15151C] border border-white/10 text-base sm:text-sm text-white"
              >
                <option value="all">All Gyms</option>
                {gyms.map((g) => (
                  <option key={g.id} value={String(g.id)}>
                    {g.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={loadExpiredMembers}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#B7FF3C] text-[#0B0B0F] font-semibold text-sm"
              >
                Filter
              </button>
            </div>

            <EndedSubscriptionsCardList
              members={expiredMembers}
              showGymName={true}
              canRenew={false}
              canDelete={false}
              onInspect={(m) => setInspectMember({ id: m.id, gymId: m.gymId })}
            />
          </div>
        )}

        {/* TAB: FINANCIAL MONITORING */}
        {tab === 'financials' && financials && (
          <div className="space-y-6">
            <div className="p-4 rounded-xl bg-[#15151C] border border-[#B7FF3C]/30 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-white">{financials.note}</p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() =>
                    downloadCsv(
                      'pr-creations-gym-financials.csv',
                      ['Receipt', 'Date', 'Gym', 'Member', 'Method', 'Amount'],
                      financials.transactions.map((t) => [
                        t.receiptNo,
                        t.paymentDate,
                        t.gymName || '',
                        t.memberName || '',
                        t.paymentMethod,
                        t.amount,
                      ]),
                    )
                  }
                  className="px-3 py-1.5 rounded-lg bg-[#1C1C25] border border-white/10 text-xs text-white inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" /> CSV
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadPdfReport(
                      'pr-creations-gym-financials.pdf',
                      'PR CREATIONS — Multi-Gym Financial Report',
                      'Gym Membership Collections (Separate from Agency Revenue)',
                      [
                        `Total Collected: INR ${financials.summary.totalCollected}`,
                        `Total Pending: INR ${financials.summary.totalPendingFees}`,
                        `Renewal Revenue: INR ${financials.summary.renewalCollections}`,
                      ],
                      ['Receipt', 'Date', 'Gym', 'Member', 'Amount'],
                      financials.transactions.map((t) => [
                        t.receiptNo,
                        t.paymentDate,
                        t.gymName || '',
                        t.memberName || '',
                        t.amount,
                      ]),
                    )
                  }
                  className="px-3 py-1.5 rounded-lg bg-[#B7FF3C] text-[#0B0B0F] font-semibold text-xs inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" /> PDF
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="p-4 rounded-2xl bg-[#1C1C25] border border-white/10">
                <p className="text-xs text-[#A1A1AA]">Total Gym Fees Collected</p>
                <p className="text-xl font-bold font-mono-nums text-[#B7FF3C] mt-1">
                  {formatCurrencyINR(financials.summary.totalCollected)}
                </p>
              </div>
              <div className="p-4 rounded-2xl bg-[#1C1C25] border border-white/10">
                <p className="text-xs text-[#A1A1AA]">Outstanding Pending Fees</p>
                <p className="text-xl font-bold font-mono-nums text-orange-400 mt-1">
                  {formatCurrencyINR(financials.summary.totalPendingFees)}
                </p>
              </div>
              <div className="p-4 rounded-2xl bg-[#1C1C25] border border-white/10">
                <p className="text-xs text-[#A1A1AA]">Renewal Collections</p>
                <p className="text-xl font-bold font-mono-nums text-white mt-1">
                  {formatCurrencyINR(financials.summary.renewalCollections)}
                </p>
              </div>
              <div className="p-4 rounded-2xl bg-[#1C1C25] border border-white/10">
                <p className="text-xs text-[#A1A1AA]">Payment Transactions</p>
                <p className="text-xl font-bold font-mono-nums text-white mt-1">
                  {financials.summary.transactionCount}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="p-5 rounded-2xl bg-[#15151C] border border-white/10 space-y-3">
                <h2 className="text-sm font-semibold text-white">Gym-Wise Breakdown</h2>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="text-[#A1A1AA] border-b border-white/10">
                      <tr>
                        <th className="py-2">Gym</th>
                        <th className="py-2 text-right">Collected</th>
                        <th className="py-2 text-right">Pending</th>
                        <th className="py-2 text-right">Txns</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {financials.gymWise.map((g) => (
                        <tr key={g.gymId}>
                          <td className="py-2.5 text-white font-medium">{g.gymName}</td>
                          <td className="py-2.5 text-right font-mono-nums text-[#B7FF3C]">
                            {formatCurrencyINR(g.collected)}
                          </td>
                          <td className="py-2.5 text-right font-mono-nums text-orange-400">
                            {formatCurrencyINR(g.pending)}
                          </td>
                          <td className="py-2.5 text-right font-mono-nums text-[#A1A1AA]">
                            {g.transactionCount}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="p-5 rounded-2xl bg-[#15151C] border border-white/10 space-y-3">
                <h2 className="text-sm font-semibold text-white">Payment Methods</h2>
                <div className="space-y-2">
                  {financials.paymentMethods.length === 0 ? (
                    <p className="text-xs text-[#A1A1AA]">No payments in selected range.</p>
                  ) : (
                    financials.paymentMethods.map((pm) => (
                      <div
                        key={pm.method}
                        className="flex justify-between p-3 rounded-xl bg-[#1C1C25] text-sm"
                      >
                        <span className="text-white">{pm.method}</span>
                        <span className="font-mono-nums font-semibold text-[#B7FF3C]">
                          {formatCurrencyINR(pm.amount)}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB: ACTIVITY LOGS */}
        {tab === 'activity' && (
          <div className="overflow-x-auto rounded-2xl bg-[#15151C] border border-white/10">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#1C1C25] text-[#A1A1AA]">
                <tr>
                  <th className="p-3">Date & Time</th>
                  <th className="p-3">User</th>
                  <th className="p-3">Gym</th>
                  <th className="p-3">Activity</th>
                  <th className="p-3">Member</th>
                  <th className="p-3">Previous → Updated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {logs.map((l) => (
                  <tr key={l.id}>
                    <td className="p-3 font-mono-nums text-[#A1A1AA] whitespace-nowrap">
                      {l.activityDate} {l.activityTime}
                    </td>
                    <td className="p-3 text-white">
                      {l.userName} <span className="text-[#A1A1AA]">({l.userRole})</span>
                    </td>
                    <td className="p-3 text-[#A1A1AA]">{l.gymName}</td>
                    <td className="p-3 text-white">{l.description}</td>
                    <td className="p-3 text-white">{l.memberName || '-'}</td>
                    <td className="p-3 text-[#A1A1AA]">
                      {l.previousValue ? `${l.previousValue} → ` : ''}
                      <span className="text-white">{l.updatedValue || '-'}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* TAB: WEBSITE MANAGER */}
        {tab === 'websites' && (
          <AgencyWebsiteEditor
            gyms={gyms}
            editGymId={editGymId}
            onSelectGymId={setEditGymId}
            onNavigateWebsite={onNavigateWebsite}
            onSaved={loadGyms}
            onToast={onToast}
          />
        )}

        {/* TAB: MARKETING & LEADS */}
        {tab === 'marketing' && marketing && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {marketing.gymPerformance.map((gp) => (
                <div key={gp.gymId} className="p-5 rounded-2xl bg-[#1C1C25] border border-white/10 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-white">{gp.gymName}</h3>
                    <button
                      type="button"
                      onClick={() => onNavigateWebsite(gp.slug)}
                      className="text-xs text-[#B7FF3C] hover:underline"
                    >
                      Open Site
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <div>
                      <p className="text-[#A1A1AA]">Visitors</p>
                      <p className="text-base font-bold font-mono-nums text-white">{gp.websiteVisitors}</p>
                    </div>
                    <div>
                      <p className="text-[#A1A1AA]">Enquiries</p>
                      <p className="text-base font-bold font-mono-nums text-white">{gp.totalEnquiries}</p>
                    </div>
                    <div>
                      <p className="text-[#A1A1AA]">WA Clicks</p>
                      <p className="text-base font-bold font-mono-nums text-white">{gp.whatsappClicks}</p>
                    </div>
                    <div>
                      <p className="text-[#A1A1AA]">Trials</p>
                      <p className="text-base font-bold font-mono-nums text-white">{gp.trialBookings}</p>
                    </div>
                    <div>
                      <p className="text-[#A1A1AA]">Converted</p>
                      <p className="text-base font-bold font-mono-nums text-[#B7FF3C]">{gp.convertedLeads}</p>
                    </div>
                    <div>
                      <p className="text-[#A1A1AA]">Conv. Rate</p>
                      <p className="text-base font-bold font-mono-nums text-white">{gp.conversionRate}%</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <form
              onSubmit={handleCreateCampaign}
              className="p-5 rounded-2xl bg-[#15151C] border border-white/10 grid grid-cols-1 sm:grid-cols-5 gap-3"
            >
              <select
                value={newCampaign.gymId || gyms[0]?.id || ''}
                onChange={(e) => setNewCampaign({ ...newCampaign, gymId: e.target.value })}
                className="px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-sm text-white"
              >
                {gyms.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
              <input
                type="text"
                required
                value={newCampaign.title}
                onChange={(e) => setNewCampaign({ ...newCampaign, title: e.target.value })}
                placeholder="Campaign Title"
                className="px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-sm text-white"
              />
              <input
                type="text"
                value={newCampaign.offerCode}
                onChange={(e) => setNewCampaign({ ...newCampaign, offerCode: e.target.value })}
                placeholder="Promo Code"
                className="px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-sm text-white"
              />
              <input
                type="text"
                value={newCampaign.discountText}
                onChange={(e) => setNewCampaign({ ...newCampaign, discountText: e.target.value })}
                placeholder="Offer Details"
                className="px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-sm text-white"
              />
              <button
                type="submit"
                className="min-h-[40px] px-4 py-2 rounded-xl bg-[#B7FF3C] text-[#0B0B0F] font-semibold text-sm"
              >
                Launch Offer
              </button>
            </form>

            <div className="p-5 rounded-2xl bg-[#15151C] border border-white/10 space-y-3">
              <h2 className="text-sm font-semibold text-white">Recent Website Enquiries & Leads</h2>
              {marketing.leads.length === 0 ? (
                <p className="text-xs text-[#A1A1AA]">
                  No enquiries submitted yet. Enquiries from any gym's public Join Now page appear here automatically.
                </p>
              ) : (
                <div className="divide-y divide-white/5 text-xs">
                  {marketing.leads.slice(0, 15).map((l) => (
                    <div key={l.id} className="py-2.5 flex flex-wrap justify-between gap-2">
                      <div>
                        <span className="font-medium text-white">{l.name}</span>
                        <span className="font-mono-nums text-[#A1A1AA] ml-2">{l.mobile}</span>
                        <span className="text-[#A1A1AA] ml-2">· {l.interestedPackageName}</span>
                      </div>
                      <span className="text-[#B7FF3C] font-medium">{l.status}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB: USER ACCOUNTS & ROLES */}
        {tab === 'users' && (
          <div className="space-y-6">
            <form
              onSubmit={handleCreateUser}
              className="p-5 rounded-2xl bg-[#15151C] border border-white/10 space-y-4"
            >
              <h2 className="text-base font-bold text-white">Create Gym Owner or Trainer Account</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <select
                  aria-label="User Role"
                  value={newUser.role}
                  onChange={(e) => setNewUser({ ...newUser, role: e.target.value })}
                  className="min-h-[44px] px-3 py-2.5 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white"
                >
                  <option value="GYM_OWNER">Gym Owner</option>
                  <option value="TRAINER">Trainer</option>
                  <option value="SUPER_ADMIN">Agency Admin</option>
                </select>
                {newUser.role !== 'SUPER_ADMIN' && (
                  <select
                    aria-label="Assigned Gym"
                    required
                    value={newUser.gymId || gyms[0]?.id || ''}
                    onChange={(e) => setNewUser({ ...newUser, gymId: e.target.value })}
                    className="min-h-[44px] px-3 py-2.5 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white"
                  >
                    <option value="">Select Gym</option>
                    {gyms.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name}
                      </option>
                    ))}
                  </select>
                )}
                <input
                  type="text"
                  required
                  value={newUser.name}
                  onChange={(e) => setNewUser({ ...newUser, name: e.target.value })}
                  placeholder="Full Name"
                  className="min-h-[44px] px-3 py-2.5 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white"
                />
                <input
                  type="email"
                  required
                  value={newUser.email}
                  onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
                  placeholder="Email Address"
                  className="min-h-[44px] px-3 py-2.5 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white"
                />
                <input
                  type="text"
                  value={newUser.phone}
                  onChange={(e) => setNewUser({ ...newUser, phone: e.target.value })}
                  placeholder="Phone Number"
                  className="min-h-[44px] px-3 py-2.5 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white font-mono-nums"
                />
                {newUser.role === 'TRAINER' && (
                  <div>
                    <label htmlFor="trainer-dob-input" className="block text-[11px] text-[#A1A1AA] mb-1">
                      Trainer Date of Birth (optional)
                    </label>
                    <input
                      id="trainer-dob-input"
                      type="date"
                      max={getTodayISO()}
                      value={newUser.dob}
                      onChange={(e) => setNewUser({ ...newUser, dob: e.target.value })}
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white font-mono-nums"
                    />
                  </div>
                )}
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newUser.password}
                  onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
                  placeholder="Initial Password (6+ chars)"
                  className="min-h-[44px] px-3 py-2.5 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white"
                />
              </div>
              <button
                type="submit"
                className="min-h-[44px] px-5 py-2 rounded-xl bg-[#B7FF3C] text-[#0B0B0F] font-semibold text-sm"
              >
                Create Staff Account
              </button>
            </form>

            <div className="overflow-x-auto rounded-2xl bg-[#15151C] border border-white/10">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#1C1C25] text-[#A1A1AA]">
                  <tr>
                    <th className="p-3">Name</th>
                    <th className="p-3">Email</th>
                    <th className="p-3">Role</th>
                    <th className="p-3">Assigned Gym</th>
                    <th className="p-3">Status</th>
                    <th className="p-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {usersList.map((u) => (
                    <tr key={u.id}>
                      <td className="p-3 font-medium text-white">{u.name}</td>
                      <td className="p-3 text-[#A1A1AA]">{u.email}</td>
                      <td className="p-3 text-[#B7FF3C] font-medium">{u.role}</td>
                      <td className="p-3 text-white">{u.gymName}</td>
                      <td className="p-3 text-white">{u.status}</td>
                      <td className="p-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleResetPassword(u.id, u.email)}
                          className="text-xs text-[#B7FF3C] hover:underline"
                        >
                          Reset Password
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>

      {/* CREATE GYM MODAL */}
      {showCreateGym && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Create New Gym"
        >
          <form
            onSubmit={handleCreateGym}
            className="bg-[#15151C] border border-white/10 rounded-2xl max-w-lg w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-white">Onboard New Gym Tenant</h2>
              <button
                type="button"
                onClick={() => setShowCreateGym(false)}
                className="text-[#A1A1AA] hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                required
                placeholder="Gym Name *"
                value={newGym.name}
                onChange={(e) => setNewGym({ ...newGym, name: e.target.value })}
                className="sm:col-span-2 px-3 py-2.5 rounded-xl bg-[#0B0B0F] border border-white/10 text-sm text-white"
              />
              <input
                type="text"
                required
                placeholder="Owner Name *"
                value={newGym.ownerName}
                onChange={(e) => setNewGym({ ...newGym, ownerName: e.target.value })}
                className="px-3 py-2.5 rounded-xl bg-[#0B0B0F] border border-white/10 text-sm text-white"
              />
              <input
                type="text"
                required
                placeholder="Phone Number *"
                value={newGym.phone}
                onChange={(e) => setNewGym({ ...newGym, phone: e.target.value })}
                className="px-3 py-2.5 rounded-xl bg-[#0B0B0F] border border-white/10 text-sm text-white"
              />
              <input
                type="text"
                required
                placeholder="City / Location *"
                value={newGym.location}
                onChange={(e) => setNewGym({ ...newGym, location: e.target.value })}
                className="sm:col-span-2 px-3 py-2.5 rounded-xl bg-[#0B0B0F] border border-white/10 text-sm text-white"
              />
              <input
                type="text"
                placeholder="Full Street Address"
                value={newGym.address}
                onChange={(e) => setNewGym({ ...newGym, address: e.target.value })}
                className="sm:col-span-2 px-3 py-2.5 rounded-xl bg-[#0B0B0F] border border-white/10 text-sm text-white"
              />
              <div className="sm:col-span-2 pt-2 border-t border-white/10">
                <p className="text-xs font-medium text-[#B7FF3C] mb-2">
                  Optional: Create Gym Owner Login Now
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="email"
                    placeholder="Owner Login Email"
                    value={newGym.ownerAccountEmail}
                    onChange={(e) =>
                      setNewGym({ ...newGym, ownerAccountEmail: e.target.value })
                    }
                    className="px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-sm text-white"
                  />
                  <input
                    type="password"
                    placeholder="Owner Password"
                    value={newGym.ownerAccountPassword}
                    onChange={(e) =>
                      setNewGym({ ...newGym, ownerAccountPassword: e.target.value })
                    }
                    className="px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-sm text-white"
                  />
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCreateGym(false)}
                className="px-4 py-2 rounded-xl bg-[#1C1C25] text-sm text-white"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-[#B7FF3C] text-[#0B0B0F] font-semibold text-sm"
              >
                Create Gym & Website
              </button>
            </div>
          </form>
        </div>
      )}

      {/* GYM PROFILE DETAILS MODAL */}
      {selectedGymDetails && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Gym Tenant Details"
        >
          <div className="bg-[#15151C] border border-white/10 rounded-2xl max-w-3xl w-full max-h-[88vh] overflow-y-auto p-6 space-y-5">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-mono-nums text-[#B7FF3C]">{selectedGymDetails.gym.gymCode}</p>
                <h2 className="text-xl font-bold text-white">{selectedGymDetails.gym.name}</h2>
                <p className="text-xs text-[#A1A1AA]">
                  {selectedGymDetails.gym.address} · {selectedGymDetails.gym.openingHours}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedGymDetails(null)}
                className="text-[#A1A1AA] hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="p-3 rounded-xl bg-[#1C1C25]">
                <p className="text-xs text-[#A1A1AA]">Staff Accounts</p>
                <p className="text-lg font-bold font-mono-nums text-white">
                  {selectedGymDetails.users.length}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-[#1C1C25]">
                <p className="text-xs text-[#A1A1AA]">Members</p>
                <p className="text-lg font-bold font-mono-nums text-white">
                  {selectedGymDetails.members.length}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-[#1C1C25]">
                <p className="text-xs text-[#A1A1AA]">Payments</p>
                <p className="text-lg font-bold font-mono-nums text-[#B7FF3C]">
                  {formatCurrencyINR(
                    selectedGymDetails.payments.reduce((s, p) => s + Number(p.amount || 0), 0),
                  )}
                </p>
              </div>
            </div>

            <BulkPdfExportBar
              gymId={selectedGymDetails.gym.id}
              gymName={selectedGymDetails.gym.name}
              onToast={onToast}
            />

            {selectedGymDetails.settings && (
              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-white">Owner Change Requests</h3>
                {(() => {
                  const reqs = JSON.parse(
                    selectedGymDetails.settings.changeRequestsJson || '[]',
                  ) as Array<{
                    id: string;
                    field: string;
                    requestedValue: string;
                    reason: string;
                    requestedBy: string;
                    status: string;
                  }>;
                  if (reqs.length === 0) {
                    return <p className="text-xs text-[#A1A1AA]">No pending change requests.</p>;
                  }
                  return reqs.map((r) => (
                    <div
                      key={r.id}
                      className="p-3 rounded-xl bg-[#1C1C25] border border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <span className="font-semibold text-white">{r.field}</span> →{' '}
                        <span className="text-[#B7FF3C]">{r.requestedValue}</span>
                        <p className="text-[#A1A1AA]">
                          By {r.requestedBy} · {r.reason} · Status: {r.status}
                        </p>
                      </div>
                      {r.status === 'pending' && (
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              handleApproveChangeRequest(selectedGymDetails.gym.id, r.id, 'approved')
                            }
                            className="px-3 py-1 rounded-lg bg-[#B7FF3C] text-[#0B0B0F] font-semibold"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleApproveChangeRequest(selectedGymDetails.gym.id, r.id, 'rejected')
                            }
                            className="px-3 py-1 rounded-lg bg-red-500/20 text-red-300"
                          >
                            Reject
                          </button>
                        </div>
                      )}
                    </div>
                  ));
                })()}
              </div>
            )}
          </div>
        </div>
      )}

      {inspectMember && (
        <MemberProfileModal
          memberId={inspectMember.id}
          gymId={inspectMember.gymId}
          onClose={() => setInspectMember(null)}
          onUpdated={() => {
            if (tab === 'expired') loadExpiredMembers().catch(() => {});
            else loadMembers().catch(() => {});
          }}
          onToast={onToast}
        />
      )}
    </div>
  );
}
