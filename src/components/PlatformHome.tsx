import React, { useEffect, useState } from 'react';
import { ArrowRight, ExternalLink, MapPin } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';

interface DirectoryGym {
  id: number;
  slug: string;
  name: string;
  tagline: string;
  location: string;
  openingHours: string;
  phone: string;
  heroImageUrl: string;
}

export function PlatformHome({
  onNavigateLogin,
  onNavigateWebsite,
  onNavigateDashboard,
  isAuthenticated,
}: {
  onNavigateLogin: () => void;
  onNavigateWebsite: (slug: string) => void;
  onNavigateDashboard: () => void;
  isAuthenticated: boolean;
}) {
  const [gyms, setGyms] = useState<DirectoryGym[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<{ gyms: DirectoryGym[] }>('/api/public/gyms')
      .then((res) => setGyms(res.gyms))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="min-h-screen bg-[#0B0B0F] text-white flex flex-col">
      {/* Clean 3-Zone Top Bar Contract */}
      <header className="border-b border-white/10 bg-[#0B0B0F]/95 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <span className="text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0">
            PR CREATIONS
          </span>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#A1A1AA]">
            <a href="#gyms" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Partner Gyms
            </a>
            <a href="#panels" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Role Portals
            </a>
            <a href="#capabilities" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Operations
            </a>
            <button
              type="button"
              onClick={() => onNavigateWebsite('aesthetics-gym-purnea')}
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Aesthetics Purnea
            </button>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={isAuthenticated ? onNavigateDashboard : onNavigateLogin}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-[#B7FF3C] text-[#0B0B0F] font-semibold text-xs sm:text-sm whitespace-nowrap shrink-0 hover:bg-[#c5ff61] transition-colors"
            >
              {isAuthenticated ? 'Open Dashboard' : 'Staff & Agency Login'}
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Split */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center space-y-5">
            <p className="text-xs font-medium text-[#B7FF3C]">
              Multi-Tenant Gym Operations & Growth Software
            </p>
            <h1
              className="font-athletic text-4xl sm:text-6xl font-bold tracking-tight text-white leading-[1.02]"
              style={{ textWrap: 'balance' }}
            >
              One Centralized Platform for Every Independent Gym
            </h1>
            <p className="text-base text-[#A1A1AA] max-w-xl leading-relaxed">
              Manage member onboarding with mandatory photo capture, automatic expiry reminders,
              renewals, ledger payments, trainer activity, and conversion-ready gym websites from
              one isolated PostgreSQL platform.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={isAuthenticated ? onNavigateDashboard : onNavigateLogin}
                className="min-h-[46px] px-6 py-3 rounded-xl bg-[#B7FF3C] text-[#0B0B0F] font-bold text-sm inline-flex items-center gap-2"
              >
                {isAuthenticated ? 'Go to Workspace' : 'Launch Admin / Staff Portal'}
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigateWebsite('aesthetics-gym-purnea')}
                className="min-h-[46px] px-5 py-3 rounded-xl bg-[#15151C] border border-white/10 text-white text-sm font-medium hover:border-[#B7FF3C]/50 inline-flex items-center gap-2"
              >
                Visit Aesthetics Gym Purnea
                <ExternalLink className="w-4 h-4 text-[#B7FF3C]" />
              </button>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="h-full min-h-[300px] rounded-2xl overflow-hidden border border-white/10 relative">
              <img
                src="/src/assets/images/hero_aesthetics_gym_1797485173558.jpg"
                alt="Aesthetics Gym Purnea strength floor"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0B0B0F]/90 via-transparent to-transparent flex items-end p-6">
                <div>
                  <p className="text-xs text-[#B7FF3C] font-medium">Flagship Partner Facility</p>
                  <p className="text-lg font-bold text-white">Aesthetics Gym Purnea</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Partner Gyms Directory */}
        <section id="gyms" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 border-t border-white/10 space-y-6">
          <div>
            <h2 className="text-2xl font-bold text-white">Live Gym Websites</h2>
            <p className="text-sm text-[#A1A1AA] mt-1">
              Every onboarded gym receives an isolated multi-page public website connected to its lead pipeline.
            </p>
          </div>

          {loading ? (
            <p className="text-sm text-[#A1A1AA]">Loading partner gyms...</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {gyms.map((g) => (
                <div
                  key={g.id}
                  className="rounded-2xl overflow-hidden bg-[#15151C] border border-white/10 flex flex-col justify-between"
                >
                  <div>
                    <img
                      src={g.heroImageUrl}
                      alt={g.name}
                      referrerPolicy="no-referrer"
                      className="w-full aspect-[16/9] object-cover"
                    />
                    <div className="p-5 space-y-2">
                      <h3 className="text-lg font-bold text-white">{g.name}</h3>
                      <p className="text-xs text-[#A1A1AA] flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-[#B7FF3C]" />
                        {g.location}
                      </p>
                      <p className="text-xs text-zinc-300 line-clamp-2">{g.tagline}</p>
                    </div>
                  </div>
                  <div className="px-5 pb-5">
                    <button
                      type="button"
                      onClick={() => onNavigateWebsite(g.slug)}
                      className="w-full min-h-[42px] rounded-xl bg-[#1C1C25] border border-white/10 hover:border-[#B7FF3C] text-xs font-semibold text-white inline-flex items-center justify-center gap-2"
                    >
                      Open Public Website <ExternalLink className="w-3.5 h-3.5 text-[#B7FF3C]" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Three Dedicated Administrative Panels */}
        <section id="panels" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 border-t border-white/10 space-y-6">
          <h2 className="text-2xl font-bold text-white">Three Role-Isolated Operational Portals</h2>
          <div id="capabilities" className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="p-6 rounded-2xl bg-[#15151C] border border-white/10 space-y-2">
              <p className="text-xs font-medium text-[#B7FF3C]">01. PR CREATIONS Agency Admin</p>
              <h3 className="text-lg font-bold text-white">Centralized Platform Governance</h3>
              <p className="text-sm text-[#A1A1AA] leading-relaxed">
                Onboard gyms, issue owner and trainer accounts, monitor cross-gym collections without mixing agency revenue, audit activity logs, and manage gym websites.
              </p>
            </div>
            <div className="p-6 rounded-2xl bg-[#15151C] border border-white/10 space-y-2">
              <p className="text-xs font-medium text-[#B7FF3C]">02. Gym Owner Panel</p>
              <h3 className="text-lg font-bold text-white">Visibility, Profit & Follow-ups</h3>
              <p className="text-sm text-[#A1A1AA] leading-relaxed">
                Track daily/monthly collections, pending dues, upcoming expirations, package-wise revenue, operating expenses, and trainer performance.
              </p>
            </div>
            <div className="p-6 rounded-2xl bg-[#15151C] border border-white/10 space-y-2">
              <p className="text-xs font-medium text-[#B7FF3C]">03. Mobile-First Trainer Desk</p>
              <h3 className="text-lg font-bold text-white">Fast Floor Execution</h3>
              <p className="text-sm text-[#A1A1AA] leading-relaxed">
                Register members with smartphone camera photo capture, check urgent expirations by color tier, process renewals, issue receipts, and log daily attendance.
              </p>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-white/10 py-6 px-4 text-xs text-[#A1A1AA]">
        <div className="max-w-7xl mx-auto flex flex-wrap justify-between gap-4">
          <span>PR CREATIONS · All-in-One Gym Management & Growth Platform</span>
          <span>PostgreSQL Multi-Tenant Architecture</span>
        </div>
      </footer>
    </div>
  );
}
