import React, { useEffect, useState } from 'react';
import { ExternalLink, Plus, Save, Trash2 } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import {
  buildDefaultWebsiteCopy,
  DEFAULT_WEBSITE_PALETTE,
  WEBSITE_THEME_PRESETS,
  type WebsiteCopyConfig,
  type WebsiteThemePalette,
} from '../utils/websiteConfig.ts';
import { formatCurrencyINR, getTodayISO } from '../utils/gymLogic.ts';
import { ImageUploadButton } from './ImageUploadButton.tsx';
import type {
  GalleryItem,
  GymRecord,
  PackageRecord,
  TestimonialItem,
  TrainerRecord,
  TransformationItem,
} from '../types/platform.ts';

type EditorSection =
  | 'palette'
  | 'home_about'
  | 'charges_packages'
  | 'gallery_transformations'
  | 'trainers'
  | 'contact_join';

interface WebsiteFormState {
  heroTitle: string;
  heroSubtitle: string;
  heroImageUrl: string;
  aboutIntro: string;
  aboutHistory: string;
  aboutFacilities: string;
  aboutMission: string;
  announcementText: string;
  promoOfferTitle: string;
  promoOfferDetails: string;
  whatsappNumber: string;
  instagramUrl: string;
  googleMapsUrl: string;
  isPublished: boolean;
}

interface GymDetailsPayload {
  gym: GymRecord;
  website: (WebsiteFormState & { id?: number }) | null;
  palette: WebsiteThemePalette;
  copy: WebsiteCopyConfig;
  packages: PackageRecord[];
  trainers: TrainerRecord[];
  pages: Array<{ pageKey: string; contentJson: string }>;
}

export function AgencyWebsiteEditor({
  gyms,
  editGymId,
  onSelectGymId,
  onNavigateWebsite,
  onSaved,
  onToast,
}: {
  gyms: GymRecord[];
  editGymId: number | null;
  onSelectGymId: (id: number) => void;
  onNavigateWebsite: (slug: string) => void;
  onSaved: () => Promise<void> | void;
  onToast: (type: 'success' | 'error' | 'info', msg: string) => void;
}) {
  const [section, setSection] = useState<EditorSection>('palette');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [gymProfile, setGymProfile] = useState({
    name: '',
    slug: '',
    tagline: '',
    phone: '',
    email: '',
    location: '',
    address: '',
    openingHours: '',
  });

  const [websiteForm, setWebsiteForm] = useState<WebsiteFormState>({
    heroTitle: '',
    heroSubtitle: '',
    heroImageUrl: '/src/assets/images/hero_aesthetics_gym_1797485173558.jpg',
    aboutIntro: '',
    aboutHistory: '',
    aboutFacilities: '',
    aboutMission: '',
    announcementText: '',
    promoOfferTitle: '',
    promoOfferDetails: '',
    whatsappNumber: '',
    instagramUrl: '',
    googleMapsUrl: '',
    isPublished: true,
  });

  const [palette, setPalette] = useState<WebsiteThemePalette>(DEFAULT_WEBSITE_PALETTE);
  const [copy, setCopy] = useState<WebsiteCopyConfig>(buildDefaultWebsiteCopy());
  const [galleryItems, setGalleryItems] = useState<GalleryItem[]>([]);
  const [transformations, setTransformations] = useState<TransformationItem[]>([]);
  const [testimonials, setTestimonials] = useState<TestimonialItem[]>([]);
  const [packages, setPackages] = useState<PackageRecord[]>([]);
  const [trainers, setTrainers] = useState<TrainerRecord[]>([]);

  const [newPkg, setNewPkg] = useState({
    name: '',
    durationValue: '1',
    durationType: 'months' as 'days' | 'months' | 'years',
    price: '',
    discountPercent: '0',
    description: '',
    benefitsText: '',
  });

  const [newCoach, setNewCoach] = useState({
    name: '',
    qualification: 'Certified Fitness Coach',
    specialization: 'Strength & Conditioning',
    experienceYears: '3',
    dob: '',
    photoUrl: '/src/assets/images/trainer_portrait_lead_1797485173075.jpg',
    bio: '',
  });

  const loadGymSiteDetails = async (gymId: number) => {
    setLoading(true);
    try {
      const res = await apiFetch<GymDetailsPayload>(`/api/agency/gyms/${gymId}/details`);
      setGymProfile({
        name: res.gym.name || '',
        slug: res.gym.slug || '',
        tagline: res.gym.tagline || '',
        phone: res.gym.phone || '',
        email: res.gym.email || '',
        location: res.gym.location || '',
        address: res.gym.address || '',
        openingHours: res.gym.openingHours || '',
      });
      setWebsiteForm({
        heroTitle: res.website?.heroTitle || res.gym.name || '',
        heroSubtitle: res.website?.heroSubtitle || res.gym.tagline || '',
        heroImageUrl:
          res.website?.heroImageUrl || '/src/assets/images/hero_aesthetics_gym_1797485173558.jpg',
        aboutIntro: res.website?.aboutIntro || '',
        aboutHistory: res.website?.aboutHistory || '',
        aboutFacilities: res.website?.aboutFacilities || '',
        aboutMission: res.website?.aboutMission || '',
        announcementText: res.website?.announcementText || '',
        promoOfferTitle: res.website?.promoOfferTitle || '',
        promoOfferDetails: res.website?.promoOfferDetails || '',
        whatsappNumber: res.website?.whatsappNumber || '',
        instagramUrl: res.website?.instagramUrl || '',
        googleMapsUrl: res.website?.googleMapsUrl || '',
        isPublished: res.website?.isPublished ?? true,
      });
      setPalette(res.palette || DEFAULT_WEBSITE_PALETTE);
      setCopy(res.copy || buildDefaultWebsiteCopy(res.gym.name));
      setPackages(res.packages || []);
      setTrainers((res.trainers || []).filter((t) => t.status !== 'inactive'));

      const parseArr = <T,>(key: string): T[] => {
        const page = res.pages?.find((p) => p.pageKey === key);
        if (!page?.contentJson) return [];
        try {
          const parsed = JSON.parse(page.contentJson);
          return Array.isArray(parsed) ? (parsed as T[]) : [];
        } catch {
          return [];
        }
      };

      setGalleryItems(parseArr<GalleryItem>('gallery'));
      setTransformations(parseArr<TransformationItem>('transformations'));
      setTestimonials(parseArr<TestimonialItem>('testimonials'));
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to load website details.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (editGymId) {
      loadGymSiteDetails(editGymId);
    }
  }, [editGymId]);

  const handleSaveAll = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!editGymId) return;
    setSaving(true);
    try {
      await apiFetch(`/api/agency/websites/${editGymId}`, {
        method: 'PUT',
        body: JSON.stringify({
          ...websiteForm,
          palette,
          copy,
          galleryItems,
          transformations,
          testimonials,
          gymProfile: {
            ...gymProfile,
            brandAccent: palette.accent,
          },
        }),
      });
      onToast('success', 'All website colors, charges, texts, images, and pages saved!');
      await onSaved();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to save website changes.');
    } finally {
      setSaving(false);
    }
  };

  const handleCreatePackage = async () => {
    if (!editGymId || !newPkg.name.trim() || !newPkg.price) {
      onToast('error', 'Package name and price are required.');
      return;
    }
    try {
      await apiFetch(`/api/agency/websites/${editGymId}/packages`, {
        method: 'POST',
        body: JSON.stringify({
          name: newPkg.name.trim(),
          durationValue: Number(newPkg.durationValue || 1),
          durationType: newPkg.durationType,
          price: Number(newPkg.price),
          discountPercent: Number(newPkg.discountPercent || 0),
          description: newPkg.description.trim(),
          benefits: newPkg.benefitsText
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean),
        }),
      });
      setNewPkg({
        name: '',
        durationValue: '1',
        durationType: 'months',
        price: '',
        discountPercent: '0',
        description: '',
        benefitsText: '',
      });
      onToast('success', 'Membership package added to website.');
      await loadGymSiteDetails(editGymId);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to add package.');
    }
  };

  const handleUpdatePackage = async (pkg: PackageRecord) => {
    if (!editGymId) return;
    try {
      let benefits: string[] = [];
      try {
        benefits = JSON.parse(pkg.benefitsJson || '[]');
      } catch {
        benefits = [];
      }
      await apiFetch(`/api/agency/websites/${editGymId}/packages/${pkg.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: pkg.name,
          price: Number(pkg.price),
          discountPercent: Number(pkg.discountPercent),
          durationValue: Number(pkg.durationValue),
          durationType: pkg.durationType,
          validityNote: pkg.validityNote,
          description: pkg.description,
          benefits,
          isActive: pkg.isActive,
        }),
      });
      onToast('success', `Saved "${pkg.name}" (${formatCurrencyINR(pkg.price)}).`);
      await loadGymSiteDetails(editGymId);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to update package.');
    }
  };

  const handleCreateCoach = async () => {
    if (!editGymId || !newCoach.name.trim()) {
      onToast('error', 'Coach name is required.');
      return;
    }
    try {
      await apiFetch(`/api/agency/websites/${editGymId}/trainers`, {
        method: 'POST',
        body: JSON.stringify({
          ...newCoach,
          experienceYears: Number(newCoach.experienceYears || 2),
        }),
      });
      setNewCoach({
        name: '',
        qualification: 'Certified Fitness Coach',
        specialization: 'Strength & Conditioning',
        experienceYears: '3',
        dob: '',
        photoUrl: '/src/assets/images/trainer_portrait_lead_1797485173075.jpg',
        bio: '',
      });
      onToast('success', 'Coach profile added to website.');
      await loadGymSiteDetails(editGymId);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to add coach.');
    }
  };

  const handleSaveCoach = async (tr: TrainerRecord) => {
    if (!editGymId) return;
    try {
      await apiFetch(`/api/agency/websites/${editGymId}/trainers/${tr.id}`, {
        method: 'PATCH',
        body: JSON.stringify(tr),
      });
      onToast('success', `Saved coach profile for ${tr.name}.`);
      await loadGymSiteDetails(editGymId);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to update coach.');
    }
  };

  const handleRemoveCoach = async (trainerId: number) => {
    if (!editGymId) return;
    try {
      await apiFetch(`/api/agency/websites/${editGymId}/trainers/${trainerId}`, {
        method: 'DELETE',
      });
      onToast('info', 'Coach hidden from public website.');
      await loadGymSiteDetails(editGymId);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to remove coach.');
    }
  };

  const sections: Array<{ id: EditorSection; label: string }> = [
    { id: 'palette', label: '1. Color Palette & Branding' },
    { id: 'home_about', label: '2. Home & About Pages' },
    { id: 'charges_packages', label: '3. Charges & Packages' },
    { id: 'gallery_transformations', label: '4. Gallery & Transformations' },
    { id: 'trainers', label: '5. Trainers Showcase' },
    { id: 'contact_join', label: '6. Testimonials, Contact & Join' },
  ];

  const activeGym = gyms.find((g) => g.id === editGymId);

  return (
    <div className="space-y-5 max-w-6xl">
      {/* Top Bar: Gym Switcher + Preview + Publish + Save */}
      <div className="p-4 sm:p-5 rounded-2xl bg-[#15151C] border border-white/10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-base sm:text-lg font-bold text-white">
            Full Public Website & Theme Studio
          </h2>
          <p className="text-xs text-[#A1A1AA]">
            Edit every gym's color palette, charges, membership plans, images, transformations, and every text across all 8 pages.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Select gym website to edit"
            value={editGymId ?? ''}
            onChange={(e) => onSelectGymId(Number(e.target.value))}
            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white"
          >
            {gyms.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name} (/gym/{g.slug})
              </option>
            ))}
          </select>

          {activeGym && (
            <button
              type="button"
              onClick={() => onNavigateWebsite(activeGym.slug)}
              className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#1C1C25] border border-white/10 text-xs font-medium text-[#B7FF3C] inline-flex items-center gap-1.5"
            >
              View Live Site <ExternalLink className="w-3.5 h-3.5" />
            </button>
          )}

          <button
            type="button"
            disabled={saving || loading}
            onClick={() => handleSaveAll()}
            className="min-h-[44px] px-5 py-2 rounded-xl bg-[#B7FF3C] text-[#0B0B0F] font-bold text-xs sm:text-sm inline-flex items-center gap-1.5 disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save Website Changes'}
          </button>
        </div>
      </div>

      {/* Section Sub-Nav */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {sections.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setSection(s.id)}
            className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
              section === s.id
                ? 'bg-[#B7FF3C] text-[#0B0B0F]'
                : 'bg-[#15151C] border border-white/10 text-[#A1A1AA] hover:text-white'
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="p-10 text-center rounded-2xl bg-[#15151C] border border-white/10 text-sm text-[#A1A1AA]">
          Loading website configuration...
        </div>
      ) : (
        <form onSubmit={handleSaveAll} className="space-y-6">
          {/* SECTION 1: COLOR PALETTE & BRANDING */}
          {section === 'palette' && (
            <div className="p-5 sm:p-6 rounded-2xl bg-[#15151C] border border-white/10 space-y-6">
              <div className="space-y-2">
                <h3 className="text-sm font-bold text-white">Theme Presets</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                  {WEBSITE_THEME_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setPalette(preset.palette)}
                      className="min-h-[48px] p-3 rounded-xl border border-white/15 bg-[#0B0B0F] hover:border-white/40 text-left flex items-center gap-2.5"
                    >
                      <span
                        className="w-6 h-6 rounded-lg border border-white/20 shrink-0"
                        style={{ backgroundColor: preset.palette.accent }}
                      />
                      <span
                        className="w-6 h-6 rounded-lg border border-white/20 shrink-0"
                        style={{ backgroundColor: preset.palette.background }}
                      />
                      <span className="text-xs font-medium text-white leading-tight">
                        {preset.name}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {(
                  [
                    { key: 'accent', label: 'Primary Accent Color' },
                    { key: 'accentText', label: 'Text on Accent Buttons' },
                    { key: 'background', label: 'Page Background' },
                    { key: 'surface', label: 'Header & Section Surface' },
                    { key: 'cardSurface', label: 'Package / Card Surface' },
                    { key: 'textPrimary', label: 'Main Heading & Body Text' },
                    { key: 'textMuted', label: 'Secondary / Muted Text' },
                  ] as Array<{ key: keyof WebsiteThemePalette; label: string }>
                ).map((item) => (
                  <div key={item.key} className="p-3 rounded-xl bg-[#0B0B0F] border border-white/10 space-y-2">
                    <label className="block text-xs text-[#A1A1AA]">{item.label}</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={palette[item.key]}
                        onChange={(e) => setPalette({ ...palette, [item.key]: e.target.value })}
                        className="w-10 h-10 rounded-lg bg-transparent border-0 cursor-pointer shrink-0"
                      />
                      <input
                        type="text"
                        value={palette[item.key]}
                        onChange={(e) => setPalette({ ...palette, [item.key]: e.target.value })}
                        className="flex-1 min-w-0 min-h-[40px] px-2.5 py-1.5 rounded-lg bg-[#15151C] border border-white/10 text-xs font-mono-nums text-white"
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-white/10">
                <div>
                  <label className="block text-xs text-[#A1A1AA] mb-1">Gym Display Name</label>
                  <input
                    type="text"
                    value={gymProfile.name}
                    onChange={(e) => setGymProfile({ ...gymProfile, name: e.target.value })}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#A1A1AA] mb-1">Footer Tag / Credit Text</label>
                  <input
                    type="text"
                    value={copy.footer.poweredByText}
                    onChange={(e) =>
                      setCopy({ ...copy, footer: { ...copy.footer, poweredByText: e.target.value } })
                    }
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs text-[#A1A1AA] mb-1">Gym Default Tagline</label>
                  <input
                    type="text"
                    value={gymProfile.tagline}
                    onChange={(e) => setGymProfile({ ...gymProfile, tagline: e.target.value })}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white"
                  />
                </div>
              </div>

              <label className="inline-flex items-center gap-2.5 min-h-[44px] text-sm text-white">
                <input
                  type="checkbox"
                  checked={websiteForm.isPublished}
                  onChange={(e) => setWebsiteForm({ ...websiteForm, isPublished: e.target.checked })}
                  className="w-4 h-4 accent-[#B7FF3C]"
                />
                Public Website Published (visible at /gym/{gymProfile.slug})
              </label>
            </div>
          )}

          {/* SECTION 2: HOME & ABOUT PAGES */}
          {section === 'home_about' && (
            <div className="space-y-5">
              <div className="p-5 sm:p-6 rounded-2xl bg-[#15151C] border border-white/10 space-y-4">
                <h3 className="text-sm font-bold text-[#B7FF3C]">Home Page Texts & Hero Image</h3>
                <ImageUploadButton
                  label="Hero Banner Image"
                  value={websiteForm.heroImageUrl}
                  onChange={(val) => setWebsiteForm({ ...websiteForm, heroImageUrl: val })}
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-[#A1A1AA] mb-1">Hero Title</label>
                    <input
                      type="text"
                      value={websiteForm.heroTitle}
                      onChange={(e) => setWebsiteForm({ ...websiteForm, heroTitle: e.target.value })}
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#A1A1AA] mb-1">Announcement Text</label>
                    <input
                      type="text"
                      value={websiteForm.announcementText}
                      onChange={(e) =>
                        setWebsiteForm({ ...websiteForm, announcementText: e.target.value })
                      }
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs text-[#A1A1AA] mb-1">Hero Subtitle</label>
                    <textarea
                      rows={2}
                      value={websiteForm.heroSubtitle}
                      onChange={(e) =>
                        setWebsiteForm({ ...websiteForm, heroSubtitle: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#A1A1AA] mb-1">Primary CTA Button Text</label>
                    <input
                      type="text"
                      value={copy.home.heroCtaText}
                      onChange={(e) =>
                        setCopy({ ...copy, home: { ...copy.home, heroCtaText: e.target.value } })
                      }
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#A1A1AA] mb-1">WhatsApp Button Text</label>
                    <input
                      type="text"
                      value={copy.home.whatsappButtonText}
                      onChange={(e) =>
                        setCopy({
                          ...copy,
                          home: { ...copy.home, whatsappButtonText: e.target.value },
                        })
                      }
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#A1A1AA] mb-1">Promo Badge Label</label>
                    <input
                      type="text"
                      value={copy.home.promoBadgeText}
                      onChange={(e) =>
                        setCopy({ ...copy, home: { ...copy.home, promoBadgeText: e.target.value } })
                      }
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#A1A1AA] mb-1">Promo Offer Title</label>
                    <input
                      type="text"
                      value={websiteForm.promoOfferTitle}
                      onChange={(e) =>
                        setWebsiteForm({ ...websiteForm, promoOfferTitle: e.target.value })
                      }
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs text-[#A1A1AA] mb-1">Promo Offer Details</label>
                    <input
                      type="text"
                      value={websiteForm.promoOfferDetails}
                      onChange={(e) =>
                        setWebsiteForm({ ...websiteForm, promoOfferDetails: e.target.value })
                      }
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#A1A1AA] mb-1">Home Plans Heading</label>
                    <input
                      type="text"
                      value={copy.home.plansHeading}
                      onChange={(e) =>
                        setCopy({ ...copy, home: { ...copy.home, plansHeading: e.target.value } })
                      }
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#A1A1AA] mb-1">Home Plans Link Text</label>
                    <input
                      type="text"
                      value={copy.home.plansLinkText}
                      onChange={(e) =>
                        setCopy({ ...copy, home: { ...copy.home, plansLinkText: e.target.value } })
                      }
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white"
                    />
                  </div>
                </div>
              </div>

              <div className="p-5 sm:p-6 rounded-2xl bg-[#15151C] border border-white/10 space-y-4">
                <h3 className="text-sm font-bold text-[#B7FF3C]">About Us Page Texts & Image</h3>
                <ImageUploadButton
                  label="About Section Image"
                  value={copy.about.aboutImageUrl}
                  onChange={(val) =>
                    setCopy({ ...copy, about: { ...copy.about, aboutImageUrl: val } })
                  }
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-xs text-[#A1A1AA] mb-1">About Page Main Heading</label>
                    <input
                      type="text"
                      value={copy.about.pageHeading}
                      onChange={(e) =>
                        setCopy({ ...copy, about: { ...copy.about, pageHeading: e.target.value } })
                      }
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#A1A1AA] mb-1">Story Section Title</label>
                    <input
                      type="text"
                      value={copy.about.introHeading}
                      onChange={(e) =>
                        setCopy({ ...copy, about: { ...copy.about, introHeading: e.target.value } })
                      }
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#A1A1AA] mb-1">Facilities Section Title</label>
                    <input
                      type="text"
                      value={copy.about.facilitiesHeading}
                      onChange={(e) =>
                        setCopy({
                          ...copy,
                          about: { ...copy.about, facilitiesHeading: e.target.value },
                        })
                      }
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#A1A1AA] mb-1">About Introduction</label>
                    <textarea
                      rows={3}
                      value={websiteForm.aboutIntro}
                      onChange={(e) =>
                        setWebsiteForm({ ...websiteForm, aboutIntro: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#A1A1AA] mb-1">Gym History</label>
                    <textarea
                      rows={3}
                      value={websiteForm.aboutHistory}
                      onChange={(e) =>
                        setWebsiteForm({ ...websiteForm, aboutHistory: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#A1A1AA] mb-1">Facilities List</label>
                    <textarea
                      rows={3}
                      value={websiteForm.aboutFacilities}
                      onChange={(e) =>
                        setWebsiteForm({ ...websiteForm, aboutFacilities: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#A1A1AA] mb-1">Gym Mission</label>
                    <textarea
                      rows={3}
                      value={websiteForm.aboutMission}
                      onChange={(e) =>
                        setWebsiteForm({ ...websiteForm, aboutMission: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* SECTION 3: PAYMENT CHARGES & PACKAGES */}
          {section === 'charges_packages' && (
            <div className="space-y-5">
              <div className="p-5 sm:p-6 rounded-2xl bg-[#15151C] border border-white/10 space-y-4">
                <h3 className="text-sm font-bold text-[#B7FF3C]">
                  Payment Charges, Admission Fee & Membership Copy
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-[#A1A1AA] mb-1">Membership Page Heading</label>
                    <input
                      type="text"
                      value={copy.membership.pageHeading}
                      onChange={(e) =>
                        setCopy({
                          ...copy,
                          membership: { ...copy.membership, pageHeading: e.target.value },
                        })
                      }
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#A1A1AA] mb-1">Membership Page Subtitle</label>
                    <input
                      type="text"
                      value={copy.membership.pageSubtitle}
                      onChange={(e) =>
                        setCopy({
                          ...copy,
                          membership: { ...copy.membership, pageSubtitle: e.target.value },
                        })
                      }
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#A1A1AA] mb-1">Admission / Joining Charge Label</label>
                    <input
                      type="text"
                      value={copy.membership.admissionFeeLabel}
                      onChange={(e) =>
                        setCopy({
                          ...copy,
                          membership: { ...copy.membership, admissionFeeLabel: e.target.value },
                        })
                      }
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#A1A1AA] mb-1">
                      Admission Charge Amount (INR, 0 = Free)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={copy.membership.admissionFeeAmount}
                      onChange={(e) =>
                        setCopy({
                          ...copy,
                          membership: { ...copy.membership, admissionFeeAmount: e.target.value },
                        })
                      }
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white font-mono-nums"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs text-[#A1A1AA] mb-1">
                      Accepted Payment Methods & Terms Note
                    </label>
                    <input
                      type="text"
                      value={copy.membership.paymentTermsNote}
                      onChange={(e) =>
                        setCopy({
                          ...copy,
                          membership: { ...copy.membership, paymentTermsNote: e.target.value },
                        })
                      }
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white"
                    />
                  </div>
                </div>
              </div>

              <div className="p-5 sm:p-6 rounded-2xl bg-[#15151C] border border-white/10 space-y-4">
                <h3 className="text-sm font-bold text-white">Edit Existing Package Pricing & Details</h3>
                <div className="space-y-3">
                  {packages.map((pkg, idx) => (
                    <div
                      key={pkg.id}
                      className="p-4 rounded-xl bg-[#1C1C25] border border-white/10 space-y-3"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                        <input
                          type="text"
                          value={pkg.name}
                          onChange={(e) => {
                            const next = [...packages];
                            next[idx] = { ...pkg, name: e.target.value };
                            setPackages(next);
                          }}
                          placeholder="Package Name"
                          className="sm:col-span-2 min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white"
                        />
                        <input
                          type="number"
                          min={0}
                          value={pkg.price}
                          onChange={(e) => {
                            const next = [...packages];
                            next[idx] = { ...pkg, price: e.target.value };
                            setPackages(next);
                          }}
                          placeholder="Price (INR)"
                          className="min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white font-mono-nums"
                        />
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={pkg.discountPercent}
                          onChange={(e) => {
                            const next = [...packages];
                            next[idx] = { ...pkg, discountPercent: e.target.value };
                            setPackages(next);
                          }}
                          placeholder="Discount %"
                          className="min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white font-mono-nums"
                        />
                        <input
                          type="text"
                          value={pkg.validityNote}
                          onChange={(e) => {
                            const next = [...packages];
                            next[idx] = { ...pkg, validityNote: e.target.value };
                            setPackages(next);
                          }}
                          placeholder="Validity Note"
                          className="sm:col-span-2 min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white"
                        />
                        <label className="inline-flex items-center gap-2 text-xs text-white min-h-[44px]">
                          <input
                            type="checkbox"
                            checked={pkg.isActive}
                            onChange={(e) => {
                              const next = [...packages];
                              next[idx] = { ...pkg, isActive: e.target.checked };
                              setPackages(next);
                            }}
                          />
                          Show on Public Website
                        </label>
                        <button
                          type="button"
                          onClick={() => handleUpdatePackage(pkg)}
                          className="min-h-[44px] px-4 py-2 rounded-xl bg-[#B7FF3C] text-[#0B0B0F] font-semibold text-xs"
                        >
                          Save Package
                        </button>
                      </div>
                      <input
                        type="text"
                        value={pkg.description}
                        onChange={(e) => {
                          const next = [...packages];
                          next[idx] = { ...pkg, description: e.target.value };
                          setPackages(next);
                        }}
                        placeholder="Package Description"
                        className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white"
                      />
                    </div>
                  ))}
                </div>

                <div className="pt-4 border-t border-white/10 space-y-3">
                  <h4 className="text-xs font-semibold text-[#B7FF3C]">Add New Package to Website</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
                    <input
                      type="text"
                      value={newPkg.name}
                      onChange={(e) => setNewPkg({ ...newPkg, name: e.target.value })}
                      placeholder="Package Name"
                      className="sm:col-span-2 min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white"
                    />
                    <input
                      type="number"
                      min={1}
                      value={newPkg.durationValue}
                      onChange={(e) => setNewPkg({ ...newPkg, durationValue: e.target.value })}
                      placeholder="Duration"
                      className="min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white"
                    />
                    <select
                      value={newPkg.durationType}
                      onChange={(e) =>
                        setNewPkg({
                          ...newPkg,
                          durationType: e.target.value as 'days' | 'months' | 'years',
                        })
                      }
                      className="min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white"
                    >
                      <option value="days">Days</option>
                      <option value="months">Months</option>
                      <option value="years">Years</option>
                    </select>
                    <input
                      type="number"
                      min={0}
                      value={newPkg.price}
                      onChange={(e) => setNewPkg({ ...newPkg, price: e.target.value })}
                      placeholder="Price (INR)"
                      className="min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white font-mono-nums"
                    />
                  </div>
                  <input
                    type="text"
                    value={newPkg.description}
                    onChange={(e) => setNewPkg({ ...newPkg, description: e.target.value })}
                    placeholder="Package description..."
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white"
                  />
                  <button
                    type="button"
                    onClick={handleCreatePackage}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-[#1C1C25] border border-[#B7FF3C]/50 text-[#B7FF3C] font-semibold text-xs inline-flex items-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" /> Add Package
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* SECTION 4: GALLERY & TRANSFORMATIONS */}
          {section === 'gallery_transformations' && (
            <div className="space-y-5">
              {/* GALLERY */}
              <div className="p-5 sm:p-6 rounded-2xl bg-[#15151C] border border-white/10 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-[#B7FF3C]">Facility & Equipment Gallery</h3>
                  <button
                    type="button"
                    onClick={() =>
                      setGalleryItems([
                        ...galleryItems,
                        {
                          id: `gal-${Date.now()}`,
                          title: 'New Facility Photo',
                          category: 'Interior',
                          imageUrl: '/src/assets/images/gym_gallery_equipment_1797485174545.jpg',
                        },
                      ])
                    }
                    className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#1C1C25] border border-[#B7FF3C]/40 text-[#B7FF3C] text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" /> Add Gallery Photo
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-[#A1A1AA] mb-1">Gallery Page Heading</label>
                    <input
                      type="text"
                      value={copy.gallery.pageHeading}
                      onChange={(e) =>
                        setCopy({ ...copy, gallery: { ...copy.gallery, pageHeading: e.target.value } })
                      }
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#A1A1AA] mb-1">Gallery Page Subtitle</label>
                    <input
                      type="text"
                      value={copy.gallery.pageSubtitle}
                      onChange={(e) =>
                        setCopy({ ...copy, gallery: { ...copy.gallery, pageSubtitle: e.target.value } })
                      }
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white"
                    />
                  </div>
                </div>

                <div className="space-y-3">
                  {galleryItems.map((item, idx) => (
                    <div
                      key={item.id}
                      className="p-4 rounded-xl bg-[#1C1C25] border border-white/10 space-y-3"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <input
                          type="text"
                          value={item.title}
                          onChange={(e) => {
                            const next = [...galleryItems];
                            next[idx] = { ...item, title: e.target.value };
                            setGalleryItems(next);
                          }}
                          placeholder="Photo Title"
                          className="sm:col-span-2 min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white"
                        />
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={item.category}
                            onChange={(e) => {
                              const next = [...galleryItems];
                              next[idx] = { ...item, category: e.target.value };
                              setGalleryItems(next);
                            }}
                            placeholder="Category"
                            className="flex-1 min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setGalleryItems(galleryItems.filter((g) => g.id !== item.id))
                            }
                            aria-label="Remove gallery item"
                            className="min-h-[44px] min-w-[44px] rounded-xl bg-red-500/15 text-red-300 inline-flex items-center justify-center"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                      <ImageUploadButton
                        label="Gallery Image"
                        value={item.imageUrl}
                        onChange={(val) => {
                          const next = [...galleryItems];
                          next[idx] = { ...item, imageUrl: val };
                          setGalleryItems(next);
                        }}
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* TRANSFORMATIONS */}
              <div className="p-5 sm:p-6 rounded-2xl bg-[#15151C] border border-white/10 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-[#B7FF3C]">
                      Transformations Page (Always Enabled for Every Gym)
                    </h3>
                    <p className="text-xs text-[#A1A1AA]">
                      Upload client transformation stories, timeframes, and metrics across any gym.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setTransformations([
                        ...transformations,
                        {
                          id: `tr-${Date.now()}`,
                          memberName: 'Member Transformation',
                          timeframe: '12 Weeks · Strength & Fat Loss',
                          summary: 'Consistent nutrition and 4-day progressive strength coaching.',
                          beforeLabel: 'Before: 84 kg',
                          afterLabel: 'After: 74 kg',
                          imageUrl: '/src/assets/images/transformation_showcase_1797485173249.jpg',
                          memberConsent: true,
                        },
                      ])
                    }
                    className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#B7FF3C] text-[#0B0B0F] text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" /> Add Transformation
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs text-[#A1A1AA] mb-1">Page Heading</label>
                    <input
                      type="text"
                      value={copy.transformations.pageHeading}
                      onChange={(e) =>
                        setCopy({
                          ...copy,
                          transformations: { ...copy.transformations, pageHeading: e.target.value },
                        })
                      }
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#A1A1AA] mb-1">Page Subtitle</label>
                    <input
                      type="text"
                      value={copy.transformations.pageSubtitle}
                      onChange={(e) =>
                        setCopy({
                          ...copy,
                          transformations: { ...copy.transformations, pageSubtitle: e.target.value },
                        })
                      }
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#A1A1AA] mb-1">Empty State Message</label>
                    <input
                      type="text"
                      value={copy.transformations.emptyMessage}
                      onChange={(e) =>
                        setCopy({
                          ...copy,
                          transformations: { ...copy.transformations, emptyMessage: e.target.value },
                        })
                      }
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white"
                    />
                  </div>
                </div>

                <div className="space-y-3">
                  {transformations.map((tr, idx) => (
                    <div
                      key={tr.id}
                      className="p-4 rounded-xl bg-[#1C1C25] border border-white/10 space-y-3"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <input
                          type="text"
                          value={tr.memberName}
                          onChange={(e) => {
                            const next = [...transformations];
                            next[idx] = { ...tr, memberName: e.target.value };
                            setTransformations(next);
                          }}
                          placeholder="Member Name"
                          className="min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white"
                        />
                        <input
                          type="text"
                          value={tr.timeframe}
                          onChange={(e) => {
                            const next = [...transformations];
                            next[idx] = { ...tr, timeframe: e.target.value };
                            setTransformations(next);
                          }}
                          placeholder="Timeframe (e.g. 16 Weeks)"
                          className="min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white"
                        />
                        <input
                          type="text"
                          value={tr.beforeLabel}
                          onChange={(e) => {
                            const next = [...transformations];
                            next[idx] = { ...tr, beforeLabel: e.target.value };
                            setTransformations(next);
                          }}
                          placeholder="Before Stats"
                          className="min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white"
                        />
                        <input
                          type="text"
                          value={tr.afterLabel}
                          onChange={(e) => {
                            const next = [...transformations];
                            next[idx] = { ...tr, afterLabel: e.target.value };
                            setTransformations(next);
                          }}
                          placeholder="After Stats"
                          className="min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white"
                        />
                        <textarea
                          rows={2}
                          value={tr.summary}
                          onChange={(e) => {
                            const next = [...transformations];
                            next[idx] = { ...tr, summary: e.target.value };
                            setTransformations(next);
                          }}
                          placeholder="Transformation Summary"
                          className="sm:col-span-2 px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white"
                        />
                      </div>
                      <ImageUploadButton
                        label="Transformation Photo"
                        value={tr.imageUrl}
                        onChange={(val) => {
                          const next = [...transformations];
                          next[idx] = { ...tr, imageUrl: val };
                          setTransformations(next);
                        }}
                      />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="inline-flex items-center gap-2 text-xs text-white min-h-[40px]">
                          <input
                            type="checkbox"
                            checked={tr.memberConsent}
                            onChange={(e) => {
                              const next = [...transformations];
                              next[idx] = { ...tr, memberConsent: e.target.checked };
                              setTransformations(next);
                            }}
                          />
                          Publish on Website (Consent Verified)
                        </label>
                        <button
                          type="button"
                          onClick={() =>
                            setTransformations(transformations.filter((item) => item.id !== tr.id))
                          }
                          className="min-h-[40px] px-3 py-1.5 rounded-xl bg-red-500/15 text-red-300 text-xs inline-flex items-center gap-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* SECTION 5: TRAINERS SHOWCASE */}
          {section === 'trainers' && (
            <div className="p-5 sm:p-6 rounded-2xl bg-[#15151C] border border-white/10 space-y-5">
              <h3 className="text-sm font-bold text-[#B7FF3C]">Trainers Page Copy & Coaches Showcase</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#A1A1AA] mb-1">Trainers Page Heading</label>
                  <input
                    type="text"
                    value={copy.trainers.pageHeading}
                    onChange={(e) =>
                      setCopy({ ...copy, trainers: { ...copy.trainers, pageHeading: e.target.value } })
                    }
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#A1A1AA] mb-1">Trainers Page Subtitle</label>
                  <input
                    type="text"
                    value={copy.trainers.pageSubtitle}
                    onChange={(e) =>
                      setCopy({
                        ...copy,
                        trainers: { ...copy.trainers, pageSubtitle: e.target.value },
                      })
                    }
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white"
                  />
                </div>
              </div>

              <div className="space-y-3">
                {trainers.map((tr, idx) => (
                  <div
                    key={tr.id}
                    className="p-4 rounded-xl bg-[#1C1C25] border border-white/10 space-y-3"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                      <input
                        type="text"
                        value={tr.name}
                        onChange={(e) => {
                          const next = [...trainers];
                          next[idx] = { ...tr, name: e.target.value };
                          setTrainers(next);
                        }}
                        placeholder="Coach Name"
                        className="min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white"
                      />
                      <input
                        type="text"
                        value={tr.specialization}
                        onChange={(e) => {
                          const next = [...trainers];
                          next[idx] = { ...tr, specialization: e.target.value };
                          setTrainers(next);
                        }}
                        placeholder="Specialization"
                        className="min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white"
                      />
                      <input
                        type="text"
                        value={tr.qualification}
                        onChange={(e) => {
                          const next = [...trainers];
                          next[idx] = { ...tr, qualification: e.target.value };
                          setTrainers(next);
                        }}
                        placeholder="Certification / Qualification"
                        className="min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white"
                      />
                      <input
                        type="date"
                        max={getTodayISO()}
                        value={tr.dob || ''}
                        onChange={(e) => {
                          const next = [...trainers];
                          next[idx] = { ...tr, dob: e.target.value };
                          setTrainers(next);
                        }}
                        title="Trainer Date of Birth"
                        className="min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white font-mono-nums"
                      />
                    </div>
                    <textarea
                      rows={2}
                      value={tr.bio}
                      onChange={(e) => {
                        const next = [...trainers];
                        next[idx] = { ...tr, bio: e.target.value };
                        setTrainers(next);
                      }}
                      placeholder="Coach bio..."
                      className="w-full px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white"
                    />
                    <ImageUploadButton
                      label="Coach Portrait Image"
                      previewAspect="square"
                      value={tr.photoUrl}
                      onChange={(val) => {
                        const next = [...trainers];
                        next[idx] = { ...tr, photoUrl: val };
                        setTrainers(next);
                      }}
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => handleRemoveCoach(tr.id)}
                        className="min-h-[40px] px-3 py-1.5 rounded-xl bg-red-500/15 text-red-300 text-xs"
                      >
                        Hide Coach
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSaveCoach(tr)}
                        className="min-h-[40px] px-4 py-1.5 rounded-xl bg-[#B7FF3C] text-[#0B0B0F] font-semibold text-xs"
                      >
                        Save Coach
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="pt-4 border-t border-white/10 space-y-3">
                <h4 className="text-xs font-semibold text-[#B7FF3C]">Add Public Coach Showcase Card</h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    type="text"
                    value={newCoach.name}
                    onChange={(e) => setNewCoach({ ...newCoach, name: e.target.value })}
                    placeholder="Coach Full Name"
                    className="min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white"
                  />
                  <input
                    type="text"
                    value={newCoach.specialization}
                    onChange={(e) => setNewCoach({ ...newCoach, specialization: e.target.value })}
                    placeholder="Specialization"
                    className="min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white"
                  />
                  <input
                    type="date"
                    max={getTodayISO()}
                    value={newCoach.dob}
                    onChange={(e) => setNewCoach({ ...newCoach, dob: e.target.value })}
                    className="min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white font-mono-nums"
                  />
                </div>
                <ImageUploadButton
                  label="Coach Portrait"
                  previewAspect="square"
                  value={newCoach.photoUrl}
                  onChange={(val) => setNewCoach({ ...newCoach, photoUrl: val })}
                />
                <button
                  type="button"
                  onClick={handleCreateCoach}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-[#1C1C25] border border-[#B7FF3C]/50 text-[#B7FF3C] font-semibold text-xs inline-flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" /> Add Coach Card
                </button>
              </div>
            </div>
          )}

          {/* SECTION 6: TESTIMONIALS, CONTACT & JOIN PAGE */}
          {section === 'contact_join' && (
            <div className="space-y-5">
              <div className="p-5 sm:p-6 rounded-2xl bg-[#15151C] border border-white/10 space-y-4">
                <h3 className="text-sm font-bold text-[#B7FF3C]">Contact Page, Hours & Links</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-[#A1A1AA] mb-1">Contact Page Heading</label>
                    <input
                      type="text"
                      value={copy.contact.pageHeading}
                      onChange={(e) =>
                        setCopy({
                          ...copy,
                          contact: { ...copy.contact, pageHeading: e.target.value },
                        })
                      }
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#A1A1AA] mb-1">Gym Public Phone</label>
                    <input
                      type="text"
                      value={gymProfile.phone}
                      onChange={(e) => setGymProfile({ ...gymProfile, phone: e.target.value })}
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white font-mono-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#A1A1AA] mb-1">WhatsApp Number (digits)</label>
                    <input
                      type="text"
                      value={websiteForm.whatsappNumber}
                      onChange={(e) =>
                        setWebsiteForm({ ...websiteForm, whatsappNumber: e.target.value })
                      }
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white font-mono-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#A1A1AA] mb-1">Opening Hours</label>
                    <input
                      type="text"
                      value={gymProfile.openingHours}
                      onChange={(e) =>
                        setGymProfile({ ...gymProfile, openingHours: e.target.value })
                      }
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#A1A1AA] mb-1">City / Short Location</label>
                    <input
                      type="text"
                      value={gymProfile.location}
                      onChange={(e) => setGymProfile({ ...gymProfile, location: e.target.value })}
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#A1A1AA] mb-1">Instagram URL</label>
                    <input
                      type="text"
                      value={websiteForm.instagramUrl}
                      onChange={(e) =>
                        setWebsiteForm({ ...websiteForm, instagramUrl: e.target.value })
                      }
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs text-[#A1A1AA] mb-1">Full Street Address</label>
                    <input
                      type="text"
                      value={gymProfile.address}
                      onChange={(e) => setGymProfile({ ...gymProfile, address: e.target.value })}
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs text-[#A1A1AA] mb-1">Google Maps Link</label>
                    <input
                      type="text"
                      value={websiteForm.googleMapsUrl}
                      onChange={(e) =>
                        setWebsiteForm({ ...websiteForm, googleMapsUrl: e.target.value })
                      }
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white"
                    />
                  </div>
                </div>
              </div>

              <div className="p-5 sm:p-6 rounded-2xl bg-[#15151C] border border-white/10 space-y-4">
                <h3 className="text-sm font-bold text-[#B7FF3C]">Join Now Form Page Copy</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-[#A1A1AA] mb-1">Join Page Heading</label>
                    <input
                      type="text"
                      value={copy.join.pageHeading}
                      onChange={(e) =>
                        setCopy({ ...copy, join: { ...copy.join, pageHeading: e.target.value } })
                      }
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#A1A1AA] mb-1">Submit Button Text</label>
                    <input
                      type="text"
                      value={copy.join.submitButtonText}
                      onChange={(e) =>
                        setCopy({
                          ...copy,
                          join: { ...copy.join, submitButtonText: e.target.value },
                        })
                      }
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs text-[#A1A1AA] mb-1">Join Page Subtitle</label>
                    <input
                      type="text"
                      value={copy.join.pageSubtitle}
                      onChange={(e) =>
                        setCopy({ ...copy, join: { ...copy.join, pageSubtitle: e.target.value } })
                      }
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white"
                    />
                  </div>
                </div>
              </div>

              <div className="p-5 sm:p-6 rounded-2xl bg-[#15151C] border border-white/10 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-white">Member Testimonials</h3>
                  <button
                    type="button"
                    onClick={() =>
                      setTestimonials([
                        ...testimonials,
                        {
                          id: `test-${Date.now()}`,
                          author: 'New Member',
                          role: 'Annual Member',
                          quote: 'Consistent coaching and spotless equipment.',
                        },
                      ])
                    }
                    className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#1C1C25] border border-white/15 text-xs text-[#B7FF3C] inline-flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Testimonial
                  </button>
                </div>
                <div className="space-y-3">
                  {testimonials.map((item, idx) => (
                    <div
                      key={item.id}
                      className="p-3.5 rounded-xl bg-[#1C1C25] border border-white/10 grid grid-cols-1 sm:grid-cols-2 gap-2.5"
                    >
                      <input
                        type="text"
                        value={item.author}
                        onChange={(e) => {
                          const next = [...testimonials];
                          next[idx] = { ...item, author: e.target.value };
                          setTestimonials(next);
                        }}
                        placeholder="Author Name"
                        className="min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white"
                      />
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={item.role}
                          onChange={(e) => {
                            const next = [...testimonials];
                            next[idx] = { ...item, role: e.target.value };
                            setTestimonials(next);
                          }}
                          placeholder="Member Role"
                          className="flex-1 min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setTestimonials(testimonials.filter((t) => t.id !== item.id))
                          }
                          aria-label="Delete testimonial"
                          className="min-h-[44px] min-w-[44px] rounded-xl bg-red-500/15 text-red-300 inline-flex items-center justify-center"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                      <textarea
                        rows={2}
                        value={item.quote}
                        onChange={(e) => {
                          const next = [...testimonials];
                          next[idx] = { ...item, quote: e.target.value };
                          setTestimonials(next);
                        }}
                        placeholder="Testimonial Quote"
                        className="sm:col-span-2 px-3 py-2 rounded-xl bg-[#0B0B0F] border border-white/10 text-base sm:text-sm text-white"
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={saving}
              className="min-h-[48px] px-6 py-3 rounded-xl bg-[#B7FF3C] text-[#0B0B0F] font-bold text-sm inline-flex items-center gap-2 disabled:opacity-60"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Saving Website Changes...' : 'Save Website Changes'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
