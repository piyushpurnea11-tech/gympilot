import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Instagram,
  MapPin,
  MessageCircle,
  Phone,
} from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import { formatCurrencyINR } from '../utils/gymLogic.ts';
import {
  buildDefaultWebsiteCopy,
  DEFAULT_WEBSITE_PALETTE,
  type WebsiteCopyConfig,
  type WebsiteThemePalette,
} from '../utils/websiteConfig.ts';
import type { PackageRecord } from '../types/platform.ts';

type WebsitePage =
  | 'home'
  | 'about'
  | 'membership'
  | 'trainers'
  | 'gallery'
  | 'transformations'
  | 'contact'
  | 'join';

interface PublicGymData {
  gym: {
    id: number;
    slug: string;
    name: string;
    tagline: string;
    phone: string;
    email: string;
    location: string;
    address: string;
    openingHours: string;
    brandAccent: string;
  };
  website: {
    heroTitle: string;
    heroSubtitle: string;
    heroImageUrl: string;
    aboutIntro: string;
    aboutHistory: string;
    aboutFacilities: string;
    aboutMission: string;
    instagramUrl: string;
    whatsappNumber: string;
    googleMapsUrl: string;
    announcementText: string;
    promoOfferTitle: string;
    promoOfferDetails: string;
  } | null;
  palette?: WebsiteThemePalette;
  copy?: WebsiteCopyConfig;
  packages: PackageRecord[];
  trainers: Array<{
    id: number;
    name: string;
    qualification: string;
    experienceYears: number;
    specialization: string;
    photoUrl: string;
    bio: string;
  }>;
  gallery: Array<{ id: string; title: string; category: string; imageUrl: string }>;
  transformations: Array<{
    id: string;
    memberName: string;
    timeframe: string;
    summary: string;
    beforeLabel: string;
    afterLabel: string;
    imageUrl: string;
    memberConsent: boolean;
  }>;
  testimonials: Array<{ id: string; author: string; role: string; quote: string }>;
}

export function PublicGymWebsite({
  slug,
  onNavigateHome,
  onNavigateLogin,
}: {
  slug: string;
  onNavigateHome: () => void;
  onNavigateLogin: () => void;
}) {
  const [data, setData] = useState<PublicGymData | null>(null);
  const [error, setError] = useState('');
  const [activePage, setActivePage] = useState<WebsitePage>('home');

  // Join Now Form
  const [joinName, setJoinName] = useState('');
  const [joinMobile, setJoinMobile] = useState('');
  const [joinPackageId, setJoinPackageId] = useState('');
  const [joinDate, setJoinDate] = useState('');
  const [joinMessage, setJoinMessage] = useState('');
  const [joinSubmitting, setJoinSubmitting] = useState(false);
  const [joinSuccess, setJoinSuccess] = useState('');
  const [joinError, setJoinError] = useState('');

  useEffect(() => {
    setError('');
    apiFetch<PublicGymData>(`/api/public/gyms/${encodeURIComponent(slug)}?trackVisit=1`)
      .then((res) => {
        setData(res);
        if (res.packages.length > 0) {
          setJoinPackageId(String(res.packages[0].id));
        }
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Gym website unavailable.'));
  }, [slug]);

  const handleWhatsAppClick = async () => {
    try {
      await apiFetch(`/api/public/gyms/${encodeURIComponent(slug)}/whatsapp-click`, {
        method: 'POST',
      });
    } catch {
      // non-blocking
    }
    const phone = data?.website?.whatsappNumber || data?.gym.phone.replace(/\D/g, '') || '';
    if (phone) {
      window.location.href = `https://wa.me/${phone}?text=${encodeURIComponent(
        `Hi ${data?.gym.name}, I would like to enquire about membership plans.`,
      )}`;
    }
  };

  const handleEnquire = async (e: React.FormEvent) => {
    e.preventDefault();
    setJoinError('');
    setJoinSuccess('');
    setJoinSubmitting(true);
    try {
      await apiFetch(`/api/public/gyms/${encodeURIComponent(slug)}/enquire`, {
        method: 'POST',
        body: JSON.stringify({
          name: joinName,
          mobile: joinMobile,
          interestedPackageId: joinPackageId ? Number(joinPackageId) : undefined,
          preferredJoiningDate: joinDate,
          message: joinMessage,
          source: 'website_join_form',
        }),
      });
      setJoinSuccess(
        'Enquiry received! Our coaching team will contact you shortly to schedule your visit.',
      );
      setJoinName('');
      setJoinMobile('');
      setJoinDate('');
      setJoinMessage('');
    } catch (err) {
      setJoinError(err instanceof Error ? err.message : 'Unable to submit enquiry.');
    } finally {
      setJoinSubmitting(false);
    }
  };

  if (error) {
    return (
      <div className="min-h-screen bg-[#0B0B0F] text-white flex flex-col items-center justify-center p-6 text-center space-y-4">
        <h1 className="text-2xl font-bold">{error}</h1>
        <button
          type="button"
          onClick={onNavigateHome}
          className="px-5 py-2.5 rounded-xl bg-[#B7FF3C] text-[#0B0B0F] font-semibold text-sm"
        >
          Back to Directory
        </button>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="min-h-screen bg-[#0B0B0F] text-[#A1A1AA] flex items-center justify-center text-sm">
        Loading gym website...
      </div>
    );
  }

  const { gym, website } = data;
  const palette: WebsiteThemePalette = data.palette || {
    ...DEFAULT_WEBSITE_PALETTE,
    accent: gym.brandAccent || DEFAULT_WEBSITE_PALETTE.accent,
  };
  const copy: WebsiteCopyConfig = data.copy || buildDefaultWebsiteCopy(gym.name);
  const admissionCharge = Number(copy.membership.admissionFeeAmount || 0);

  const navLinks: Array<{ id: WebsitePage; label: string }> = [
    { id: 'home', label: 'Home' },
    { id: 'about', label: 'About Us' },
    { id: 'membership', label: 'Membership' },
    { id: 'trainers', label: 'Trainers' },
    { id: 'gallery', label: 'Gallery' },
    { id: 'transformations', label: 'Transformations' },
    { id: 'contact', label: 'Contact' },
  ];

  return (
    <div
      className="min-h-screen flex flex-col transition-colors"
      style={{ backgroundColor: palette.background, color: palette.textPrimary }}
    >
      {/* Top Bar */}
      <header
        className="sticky top-0 z-30 backdrop-blur-md border-b border-zinc-500/20"
        style={{ backgroundColor: palette.surface }}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4 sm:gap-8">
          <button
            type="button"
            onClick={() => setActivePage('home')}
            className="text-base sm:text-lg font-bold tracking-tight whitespace-nowrap truncate"
            style={{ color: palette.textPrimary }}
          >
            {gym.name}
          </button>

          <nav className="hidden lg:flex items-center gap-5 text-sm font-medium">
            {navLinks.map((link) => (
              <button
                key={link.id}
                type="button"
                onClick={() => setActivePage(link.id)}
                className="whitespace-nowrap shrink-0 transition-opacity hover:opacity-100"
                style={{
                  color: activePage === link.id ? palette.accent : palette.textMuted,
                }}
              >
                {link.label}
              </button>
            ))}
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => setActivePage('join')}
              className="min-h-[44px] px-4 py-2 rounded-xl font-semibold text-xs sm:text-sm whitespace-nowrap shrink-0"
              style={{ backgroundColor: palette.accent, color: palette.accentText }}
            >
              {copy.home.heroCtaText}
            </button>
          </div>
        </div>
      </header>

      {/* Mobile & iPad Portrait 8-Page Navigation Bar */}
      <div className="lg:hidden border-b border-zinc-500/20" style={{ backgroundColor: palette.surface }}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2 flex items-center gap-2 overflow-x-auto">
          {[...navLinks, { id: 'join' as WebsitePage, label: copy.home.heroCtaText }].map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setActivePage(p.id)}
              className="min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors"
              style={{
                backgroundColor: activePage === p.id ? palette.accent : palette.cardSurface,
                color: activePage === p.id ? palette.accentText : palette.textMuted,
              }}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      <main className="flex-1">
        {/* PAGE 1: HOME */}
        {activePage === 'home' && (
          <div className="space-y-14 sm:space-y-16 pb-16">
            <section className="relative min-h-[480px] sm:min-h-[540px] flex items-end overflow-hidden border-b border-zinc-500/20">
              <img
                src={
                  website?.heroImageUrl ||
                  '/src/assets/images/hero_aesthetics_gym_1797485173558.jpg'
                }
                alt={gym.name}
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover"
              />
              <div
                className="absolute inset-0"
                style={{
                  background: `linear-gradient(to top, ${palette.background}, ${palette.background}b8 55%, rgba(0,0,0,0.28))`,
                }}
              />

              <div className="relative max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-12 sm:py-14 space-y-5">
                {website?.announcementText && (
                  <p className="text-xs font-semibold" style={{ color: palette.accent }}>
                    {website.announcementText}
                  </p>
                )}
                <h1
                  className="font-athletic text-4xl sm:text-6xl font-bold tracking-tight max-w-3xl"
                  style={{ textWrap: 'balance', color: palette.textPrimary }}
                >
                  {website?.heroTitle || gym.name}
                </h1>
                <p className="text-base sm:text-lg max-w-2xl leading-relaxed" style={{ color: palette.textPrimary }}>
                  {website?.heroSubtitle || gym.tagline}
                </p>
                <p className="text-xs" style={{ color: palette.textMuted }}>
                  {gym.location} · {gym.openingHours}
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setActivePage('join')}
                    className="min-h-[46px] px-6 py-3 rounded-xl font-bold text-sm inline-flex items-center gap-2"
                    style={{ backgroundColor: palette.accent, color: palette.accentText }}
                  >
                    {copy.home.heroCtaText} <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleWhatsAppClick}
                    className="min-h-[46px] px-5 py-3 rounded-xl border border-zinc-500/30 font-medium text-sm inline-flex items-center gap-2"
                    style={{ backgroundColor: palette.surface, color: palette.textPrimary }}
                  >
                    <MessageCircle className="w-4 h-4" style={{ color: palette.accent }} />
                    {copy.home.whatsappButtonText}
                  </button>
                </div>
              </div>
            </section>

            {/* Promotional Offer + Featured Membership Snapshot */}
            <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
              {website?.promoOfferTitle && (
                <div
                  className="p-6 rounded-2xl border flex flex-wrap items-center justify-between gap-4"
                  style={{ backgroundColor: palette.surface, borderColor: `${palette.accent}55` }}
                >
                  <div>
                    <p className="text-xs font-semibold" style={{ color: palette.accent }}>
                      {copy.home.promoBadgeText}
                    </p>
                    <h2 className="text-xl font-bold mt-1" style={{ color: palette.textPrimary }}>
                      {website.promoOfferTitle}
                    </h2>
                    <p className="text-sm mt-1" style={{ color: palette.textMuted }}>
                      {website.promoOfferDetails}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActivePage('join')}
                    className="min-h-[44px] px-5 py-2 rounded-xl font-semibold text-sm"
                    style={{ backgroundColor: palette.accent, color: palette.accentText }}
                  >
                    Claim Offer
                  </button>
                </div>
              )}

              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-2xl font-bold" style={{ color: palette.textPrimary }}>
                    {copy.home.plansHeading}
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActivePage('membership')}
                    className="text-sm font-medium hover:underline"
                    style={{ color: palette.accent }}
                  >
                    {copy.home.plansLinkText}
                  </button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  {data.packages.map((pkg) => (
                    <div
                      key={pkg.id}
                      className="p-5 rounded-2xl border border-zinc-500/20 flex flex-col justify-between gap-4"
                      style={{ backgroundColor: palette.cardSurface }}
                    >
                      <div className="space-y-2">
                        <h3 className="font-bold" style={{ color: palette.textPrimary }}>
                          {pkg.name}
                        </h3>
                        <p
                          className="text-2xl font-bold font-mono-nums"
                          style={{ color: palette.accent }}
                        >
                          {formatCurrencyINR(pkg.price)}
                        </p>
                        <p className="text-xs" style={{ color: palette.textMuted }}>
                          {pkg.validityNote}
                        </p>
                        <p className="text-xs leading-relaxed" style={{ color: palette.textMuted }}>
                          {pkg.description}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setJoinPackageId(String(pkg.id));
                          setActivePage('join');
                        }}
                        className="w-full min-h-[44px] py-2 rounded-xl border border-zinc-500/25 text-xs font-semibold"
                        style={{ backgroundColor: palette.surface, color: palette.textPrimary }}
                      >
                        Enquire for Plan
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {data.testimonials.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {data.testimonials.map((t) => (
                    <div
                      key={t.id}
                      className="p-6 rounded-2xl border border-zinc-500/20 space-y-2"
                      style={{ backgroundColor: palette.surface }}
                    >
                      <p className="text-sm leading-relaxed" style={{ color: palette.textPrimary }}>
                        "{t.quote}"
                      </p>
                      <p className="text-xs font-semibold" style={{ color: palette.textPrimary }}>
                        {t.author}{' '}
                        <span className="font-normal" style={{ color: palette.textMuted }}>
                          · {t.role}
                        </span>
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {/* PAGE 2: ABOUT US */}
        {activePage === 'about' && (
          <section className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
            <h1 className="text-3xl sm:text-4xl font-bold" style={{ color: palette.textPrimary }}>
              {copy.about.pageHeading}
            </h1>
            {copy.about.aboutImageUrl && (
              <div className="rounded-2xl overflow-hidden border border-zinc-500/20">
                <img
                  src={copy.about.aboutImageUrl}
                  alt={copy.about.pageHeading}
                  referrerPolicy="no-referrer"
                  className="w-full max-h-[360px] object-cover"
                />
              </div>
            )}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div
                className="p-6 rounded-2xl border border-zinc-500/20 space-y-3"
                style={{ backgroundColor: palette.surface }}
              >
                <h2 className="text-base font-bold" style={{ color: palette.accent }}>
                  {copy.about.introHeading}
                </h2>
                <p className="text-sm leading-relaxed" style={{ color: palette.textPrimary }}>
                  {website?.aboutIntro}
                </p>
                <p className="text-sm leading-relaxed" style={{ color: palette.textMuted }}>
                  {website?.aboutHistory}
                </p>
              </div>
              <div
                className="p-6 rounded-2xl border border-zinc-500/20 space-y-3"
                style={{ backgroundColor: palette.surface }}
              >
                <h2 className="text-base font-bold" style={{ color: palette.accent }}>
                  {copy.about.facilitiesHeading}
                </h2>
                <p className="text-sm leading-relaxed" style={{ color: palette.textPrimary }}>
                  {website?.aboutFacilities}
                </p>
                <p className="text-sm leading-relaxed" style={{ color: palette.textMuted }}>
                  {website?.aboutMission}
                </p>
              </div>
            </div>
          </section>
        )}

        {/* PAGE 3: MEMBERSHIP & CHARGES */}
        {activePage === 'membership' && (
          <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
            <div>
              <h1 className="text-3xl font-bold" style={{ color: palette.textPrimary }}>
                {copy.membership.pageHeading}
              </h1>
              <p className="text-sm mt-1" style={{ color: palette.textMuted }}>
                {copy.membership.pageSubtitle}
              </p>
            </div>

            <div
              className="p-5 rounded-2xl border border-zinc-500/20 flex flex-wrap items-center justify-between gap-4"
              style={{ backgroundColor: palette.surface }}
            >
              <div>
                <p className="text-xs font-semibold" style={{ color: palette.accent }}>
                  {copy.membership.admissionFeeLabel}
                </p>
                <p className="text-sm mt-1" style={{ color: palette.textMuted }}>
                  {copy.membership.paymentTermsNote}
                </p>
              </div>
              <span
                className="text-xl font-bold font-mono-nums"
                style={{ color: palette.textPrimary }}
              >
                {admissionCharge > 0 ? formatCurrencyINR(admissionCharge) : 'Free / Waived'}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {data.packages.map((pkg) => {
                const benefits = (() => {
                  try {
                    return JSON.parse(pkg.benefitsJson || '[]') as string[];
                  } catch {
                    return [];
                  }
                })();
                return (
                  <div
                    key={pkg.id}
                    className="p-6 rounded-2xl border border-zinc-500/20 flex flex-col justify-between gap-5"
                    style={{ backgroundColor: palette.surface }}
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h2 className="text-lg font-bold" style={{ color: palette.textPrimary }}>
                            {pkg.name}
                          </h2>
                          <p className="text-xs" style={{ color: palette.textMuted }}>
                            {pkg.validityNote}
                            {Number(pkg.discountPercent) > 0
                              ? ` · Save ${Number(pkg.discountPercent)}%`
                              : ''}
                          </p>
                        </div>
                        <span
                          className="text-2xl font-bold font-mono-nums"
                          style={{ color: palette.accent }}
                        >
                          {formatCurrencyINR(pkg.price)}
                        </span>
                      </div>
                      <p className="text-sm" style={{ color: palette.textMuted }}>
                        {pkg.description}
                      </p>
                      {benefits.length > 0 && (
                        <ul className="space-y-1.5 pt-2">
                          {benefits.map((b) => (
                            <li
                              key={b}
                              className="text-xs flex items-center gap-2"
                              style={{ color: palette.textPrimary }}
                            >
                              <CheckCircle2
                                className="w-3.5 h-3.5 shrink-0"
                                style={{ color: palette.accent }}
                              />
                              {b}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setJoinPackageId(String(pkg.id));
                        setActivePage('join');
                      }}
                      className="min-h-[44px] w-full rounded-xl font-semibold text-sm"
                      style={{ backgroundColor: palette.accent, color: palette.accentText }}
                    >
                      Enquire for {pkg.name}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* PAGE 4: TRAINERS */}
        {activePage === 'trainers' && (
          <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
            <div>
              <h1 className="text-3xl font-bold" style={{ color: palette.textPrimary }}>
                {copy.trainers.pageHeading}
              </h1>
              <p className="text-sm mt-1" style={{ color: palette.textMuted }}>
                {copy.trainers.pageSubtitle}
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {data.trainers.map((t) => (
                <div
                  key={t.id}
                  className="p-6 rounded-2xl border border-zinc-500/20 flex flex-col sm:flex-row gap-5"
                  style={{ backgroundColor: palette.surface }}
                >
                  <img
                    src={t.photoUrl || '/src/assets/images/trainer_portrait_lead_1797485173075.jpg'}
                    alt={t.name}
                    referrerPolicy="no-referrer"
                    className="w-28 h-28 rounded-2xl object-cover shrink-0"
                  />
                  <div className="space-y-1.5">
                    <h2 className="text-xl font-bold" style={{ color: palette.textPrimary }}>
                      {t.name}
                    </h2>
                    <p className="text-xs font-medium" style={{ color: palette.accent }}>
                      {t.specialization}
                    </p>
                    <p className="text-xs" style={{ color: palette.textMuted }}>
                      {t.qualification} · {t.experienceYears} Years Experience
                    </p>
                    <p className="text-sm leading-relaxed pt-1" style={{ color: palette.textPrimary }}>
                      {t.bio}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* PAGE 5: GALLERY */}
        {activePage === 'gallery' && (
          <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
            <div>
              <h1 className="text-3xl font-bold" style={{ color: palette.textPrimary }}>
                {copy.gallery.pageHeading}
              </h1>
              <p className="text-sm mt-1" style={{ color: palette.textMuted }}>
                {copy.gallery.pageSubtitle}
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              {data.gallery.map((item) => (
                <div
                  key={item.id}
                  className="rounded-2xl overflow-hidden border border-zinc-500/20"
                  style={{ backgroundColor: palette.surface }}
                >
                  <img
                    src={item.imageUrl}
                    alt={item.title}
                    referrerPolicy="no-referrer"
                    className="w-full aspect-[4/3] object-cover"
                  />
                  <div className="p-4">
                    <p className="text-xs" style={{ color: palette.accent }}>
                      {item.category}
                    </p>
                    <h2 className="text-base font-semibold mt-0.5" style={{ color: palette.textPrimary }}>
                      {item.title}
                    </h2>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* PAGE 6: TRANSFORMATIONS (ALWAYS AVAILABLE FOR EVERY GYM) */}
        {activePage === 'transformations' && (
          <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
            <div>
              <h1 className="text-3xl font-bold" style={{ color: palette.textPrimary }}>
                {copy.transformations.pageHeading}
              </h1>
              <p className="text-sm mt-1" style={{ color: palette.textMuted }}>
                {copy.transformations.pageSubtitle}
              </p>
            </div>
            {data.transformations.length === 0 ? (
              <div
                className="p-8 rounded-2xl border border-zinc-500/20 text-center space-y-3"
                style={{ backgroundColor: palette.surface }}
              >
                <p className="text-sm" style={{ color: palette.textMuted }}>
                  {copy.transformations.emptyMessage}
                </p>
                <button
                  type="button"
                  onClick={() => setActivePage('join')}
                  className="min-h-[44px] px-5 py-2 rounded-xl font-semibold text-xs"
                  style={{ backgroundColor: palette.accent, color: palette.accentText }}
                >
                  Start Your Transformation
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {data.transformations.map((tr) => (
                  <div
                    key={tr.id}
                    className="rounded-2xl overflow-hidden border border-zinc-500/20"
                    style={{ backgroundColor: palette.surface }}
                  >
                    <img
                      src={tr.imageUrl}
                      alt={tr.memberName}
                      referrerPolicy="no-referrer"
                      className="w-full aspect-[4/3] object-cover"
                    />
                    <div className="p-5 space-y-2">
                      <p className="text-xs font-medium" style={{ color: palette.accent }}>
                        {tr.timeframe}
                      </p>
                      <h2 className="text-lg font-bold" style={{ color: palette.textPrimary }}>
                        {tr.memberName}
                      </h2>
                      <p className="text-sm" style={{ color: palette.textPrimary }}>
                        {tr.summary}
                      </p>
                      <p className="text-xs font-mono-nums pt-1" style={{ color: palette.textMuted }}>
                        {tr.beforeLabel} → {tr.afterLabel}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* PAGE 7: CONTACT */}
        {activePage === 'contact' && (
          <section className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-6">
            <h1 className="text-3xl font-bold" style={{ color: palette.textPrimary }}>
              {copy.contact.pageHeading}
            </h1>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div
                className="p-5 rounded-2xl border border-zinc-500/20 space-y-2"
                style={{ backgroundColor: palette.surface }}
              >
                <p className="text-xs flex items-center gap-1.5" style={{ color: palette.textMuted }}>
                  <Phone className="w-3.5 h-3.5" style={{ color: palette.accent }} />{' '}
                  {copy.contact.phoneLabel}
                </p>
                <p
                  className="text-base font-mono-nums font-semibold"
                  style={{ color: palette.textPrimary }}
                >
                  {gym.phone}
                </p>
                <button
                  type="button"
                  onClick={handleWhatsAppClick}
                  className="mt-2 min-h-[44px] px-4 py-2 rounded-xl font-semibold text-xs inline-flex items-center gap-2"
                  style={{ backgroundColor: palette.accent, color: palette.accentText }}
                >
                  <MessageCircle className="w-4 h-4" /> Chat on WhatsApp
                </button>
              </div>
              <div
                className="p-5 rounded-2xl border border-zinc-500/20 space-y-2"
                style={{ backgroundColor: palette.surface }}
              >
                <p className="text-xs flex items-center gap-1.5" style={{ color: palette.textMuted }}>
                  <Clock className="w-3.5 h-3.5" style={{ color: palette.accent }} />{' '}
                  {copy.contact.hoursLabel}
                </p>
                <p className="text-sm" style={{ color: palette.textPrimary }}>
                  {gym.openingHours}
                </p>
              </div>
              <div
                className="p-5 rounded-2xl border border-zinc-500/20 space-y-2 sm:col-span-2"
                style={{ backgroundColor: palette.surface }}
              >
                <p className="text-xs flex items-center gap-1.5" style={{ color: palette.textMuted }}>
                  <MapPin className="w-3.5 h-3.5" style={{ color: palette.accent }} />{' '}
                  {copy.contact.locationLabel}
                </p>
                <p className="text-sm" style={{ color: palette.textPrimary }}>
                  {gym.address}
                </p>
                <div className="flex flex-wrap gap-3 pt-2">
                  {website?.googleMapsUrl && (
                    <a
                      href={website.googleMapsUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs hover:underline"
                      style={{ color: palette.accent }}
                    >
                      Open in Google Maps
                    </a>
                  )}
                  {website?.instagramUrl && (
                    <a
                      href={website.instagramUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs inline-flex items-center gap-1"
                      style={{ color: palette.textPrimary }}
                    >
                      <Instagram className="w-3.5 h-3.5" /> Instagram
                    </a>
                  )}
                </div>
              </div>
            </div>
          </section>
        )}

        {/* PAGE 8: JOIN NOW ENQUIRY */}
        {activePage === 'join' && (
          <section className="max-w-xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
            <form
              onSubmit={handleEnquire}
              className="p-6 sm:p-8 rounded-2xl border border-zinc-500/20 space-y-4"
              style={{ backgroundColor: palette.surface }}
            >
              <div>
                <h1 className="text-2xl font-bold" style={{ color: palette.textPrimary }}>
                  {copy.join.pageHeading}
                </h1>
                <p className="text-sm mt-1" style={{ color: palette.textMuted }}>
                  {copy.join.pageSubtitle}
                </p>
              </div>

              {joinSuccess && (
                <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-sm text-emerald-300">
                  {joinSuccess}
                </div>
              )}
              {joinError && (
                <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-sm text-red-300">
                  {joinError}
                </div>
              )}

              <div>
                <label
                  htmlFor="join-name"
                  className="block text-xs mb-1"
                  style={{ color: palette.textMuted }}
                >
                  Full Name *
                </label>
                <input
                  id="join-name"
                  type="text"
                  required
                  value={joinName}
                  onChange={(e) => setJoinName(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-zinc-500/25 text-base sm:text-sm"
                  style={{ backgroundColor: palette.background, color: palette.textPrimary }}
                />
              </div>

              <div>
                <label
                  htmlFor="join-mobile"
                  className="block text-xs mb-1"
                  style={{ color: palette.textMuted }}
                >
                  Mobile Number *
                </label>
                <input
                  id="join-mobile"
                  type="tel"
                  required
                  value={joinMobile}
                  onChange={(e) => setJoinMobile(e.target.value)}
                  placeholder="10-digit mobile number"
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-zinc-500/25 text-base sm:text-sm font-mono-nums"
                  style={{ backgroundColor: palette.background, color: palette.textPrimary }}
                />
              </div>

              <div>
                <label
                  htmlFor="join-pkg"
                  className="block text-xs mb-1"
                  style={{ color: palette.textMuted }}
                >
                  Interested Package
                </label>
                <select
                  id="join-pkg"
                  value={joinPackageId}
                  onChange={(e) => setJoinPackageId(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-zinc-500/25 text-base sm:text-sm"
                  style={{ backgroundColor: palette.background, color: palette.textPrimary }}
                >
                  {data.packages.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({formatCurrencyINR(p.price)})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="join-date"
                  className="block text-xs mb-1"
                  style={{ color: palette.textMuted }}
                >
                  Preferred Joining Date
                </label>
                <input
                  id="join-date"
                  type="date"
                  value={joinDate}
                  onChange={(e) => setJoinDate(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-zinc-500/25 text-base sm:text-sm font-mono-nums"
                  style={{ backgroundColor: palette.background, color: palette.textPrimary }}
                />
              </div>

              <div>
                <label
                  htmlFor="join-msg"
                  className="block text-xs mb-1"
                  style={{ color: palette.textMuted }}
                >
                  Message or Goals (optional)
                </label>
                <textarea
                  id="join-msg"
                  rows={3}
                  value={joinMessage}
                  onChange={(e) => setJoinMessage(e.target.value)}
                  placeholder="Preferred batch timing or training goal..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-500/25 text-base sm:text-sm"
                  style={{ backgroundColor: palette.background, color: palette.textPrimary }}
                />
              </div>

              <button
                type="submit"
                disabled={joinSubmitting}
                className="w-full min-h-[48px] rounded-xl font-bold text-sm"
                style={{ backgroundColor: palette.accent, color: palette.accentText }}
              >
                {joinSubmitting ? 'Submitting Enquiry...' : copy.join.submitButtonText}
              </button>
            </form>
          </section>
        )}
      </main>

      <footer
        className="border-t border-zinc-500/20 py-6 px-4 text-xs"
        style={{ backgroundColor: palette.background, color: palette.textMuted }}
      >
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-4">
          <span>
            {gym.name} · {copy.footer.poweredByText}
          </span>
          <div className="flex items-center gap-4">
            <button type="button" onClick={onNavigateHome} className="hover:opacity-80">
              Gym Directory
            </button>
            <button type="button" onClick={onNavigateLogin} className="hover:opacity-80">
              Staff Login
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
