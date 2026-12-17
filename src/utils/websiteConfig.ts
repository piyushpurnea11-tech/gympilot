export interface WebsiteThemePalette {
  accent: string;
  accentText: string;
  background: string;
  surface: string;
  cardSurface: string;
  textPrimary: string;
  textMuted: string;
}

export interface WebsiteCopyConfig {
  home: {
    heroCtaText: string;
    whatsappButtonText: string;
    promoBadgeText: string;
    plansHeading: string;
    plansLinkText: string;
  };
  about: {
    pageHeading: string;
    introHeading: string;
    facilitiesHeading: string;
    aboutImageUrl: string;
  };
  membership: {
    pageHeading: string;
    pageSubtitle: string;
    admissionFeeLabel: string;
    admissionFeeAmount: string;
    paymentTermsNote: string;
  };
  trainers: {
    pageHeading: string;
    pageSubtitle: string;
  };
  gallery: {
    pageHeading: string;
    pageSubtitle: string;
  };
  transformations: {
    pageHeading: string;
    pageSubtitle: string;
    emptyMessage: string;
  };
  contact: {
    pageHeading: string;
    phoneLabel: string;
    hoursLabel: string;
    locationLabel: string;
  };
  join: {
    pageHeading: string;
    pageSubtitle: string;
    submitButtonText: string;
  };
  footer: {
    poweredByText: string;
  };
}

export interface WebsiteThemePreset {
  id: string;
  name: string;
  palette: WebsiteThemePalette;
}

export const WEBSITE_THEME_PRESETS: WebsiteThemePreset[] = [
  {
    id: 'electric-lime',
    name: 'Electric Lime Dark',
    palette: {
      accent: '#B7FF3C',
      accentText: '#0B0B0F',
      background: '#0B0B0F',
      surface: '#15151C',
      cardSurface: '#1C1C25',
      textPrimary: '#FFFFFF',
      textMuted: '#A1A1AA',
    },
  },
  {
    id: 'crimson-iron',
    name: 'Crimson Iron',
    palette: {
      accent: '#FF4757',
      accentText: '#FFFFFF',
      background: '#0D090B',
      surface: '#171114',
      cardSurface: '#21181C',
      textPrimary: '#FFFFFF',
      textMuted: '#B8A8AE',
    },
  },
  {
    id: 'cobalt-pro',
    name: 'Cobalt Athletic',
    palette: {
      accent: '#38BDF8',
      accentText: '#06131F',
      background: '#070D17',
      surface: '#0F172A',
      cardSurface: '#17223B',
      textPrimary: '#F8FAFC',
      textMuted: '#94A3B8',
    },
  },
  {
    id: 'gold-prestige',
    name: 'Gold Prestige',
    palette: {
      accent: '#F59E0B',
      accentText: '#0C0A09',
      background: '#0C0A09',
      surface: '#181411',
      cardSurface: '#241E19',
      textPrimary: '#FAFAF9',
      textMuted: '#A8A29E',
    },
  },
  {
    id: 'light-studio',
    name: 'Clean Light Studio',
    palette: {
      accent: '#16A34A',
      accentText: '#FFFFFF',
      background: '#F8FAFC',
      surface: '#FFFFFF',
      cardSurface: '#F1F5F9',
      textPrimary: '#0F172A',
      textMuted: '#475569',
    },
  },
];

export const DEFAULT_WEBSITE_PALETTE: WebsiteThemePalette = WEBSITE_THEME_PRESETS[0].palette;

export function buildDefaultWebsiteCopy(gymName = 'Our Gym'): WebsiteCopyConfig {
  return {
    home: {
      heroCtaText: 'Join Now',
      whatsappButtonText: 'WhatsApp Enquiry',
      promoBadgeText: 'Current Membership Offer',
      plansHeading: 'Membership Plans',
      plansLinkText: 'Compare All Plans',
    },
    about: {
      pageHeading: `About ${gymName}`,
      introHeading: '01. Introduction & Story',
      facilitiesHeading: '02. Facilities & Mission',
      aboutImageUrl: '/src/assets/images/gym_gallery_equipment_1797485174545.jpg',
    },
    membership: {
      pageHeading: 'Membership Packages & Charges',
      pageSubtitle: 'Transparent plans with structured onboarding and progress tracking.',
      admissionFeeLabel: 'One-Time Admission / Registration Charge',
      admissionFeeAmount: '0',
      paymentTermsNote: 'UPI, Cash, Card, and Bank Transfer accepted at the front desk.',
    },
    trainers: {
      pageHeading: 'Coaching Team',
      pageSubtitle: 'Certified strength, conditioning, and transformation specialists.',
    },
    gallery: {
      pageHeading: 'Facility & Equipment Gallery',
      pageSubtitle: 'Explore our training floor, calibrated weights, and turf conditioning areas.',
    },
    transformations: {
      pageHeading: 'Member Transformations',
      pageSubtitle: 'Real strength and physique journeys published with verified member consent.',
      emptyMessage: 'Transformation highlights are curated by PR CREATIONS & coaching staff.',
    },
    contact: {
      pageHeading: 'Contact & Hours',
      phoneLabel: 'Phone',
      hoursLabel: 'Opening Hours',
      locationLabel: 'Location',
    },
    join: {
      pageHeading: `Join ${gymName}`,
      pageSubtitle: 'Submit your enquiry to book a facility tour or start your membership.',
      submitButtonText: 'Submit Join Enquiry',
    },
    footer: {
      poweredByText: 'Powered by PR CREATIONS',
    },
  };
}

export function mergeWebsiteThemeAndCopy(
  rawJson: string | null | undefined,
  gymName: string,
  brandAccent?: string,
): { palette: WebsiteThemePalette; copy: WebsiteCopyConfig } {
  const defaultCopy = buildDefaultWebsiteCopy(gymName);
  const fallbackPalette: WebsiteThemePalette = {
    ...DEFAULT_WEBSITE_PALETTE,
    accent: brandAccent?.trim() || DEFAULT_WEBSITE_PALETTE.accent,
  };

  if (!rawJson) {
    return { palette: fallbackPalette, copy: defaultCopy };
  }

  try {
    const parsed = JSON.parse(rawJson) as {
      palette?: Partial<WebsiteThemePalette>;
      copy?: Partial<WebsiteCopyConfig>;
    };
    const p = parsed.palette ?? {};
    const c = parsed.copy ?? {};
    return {
      palette: {
        accent: p.accent || fallbackPalette.accent,
        accentText: p.accentText || fallbackPalette.accentText,
        background: p.background || fallbackPalette.background,
        surface: p.surface || fallbackPalette.surface,
        cardSurface: p.cardSurface || fallbackPalette.cardSurface,
        textPrimary: p.textPrimary || fallbackPalette.textPrimary,
        textMuted: p.textMuted || fallbackPalette.textMuted,
      },
      copy: {
        home: { ...defaultCopy.home, ...(c.home ?? {}) },
        about: { ...defaultCopy.about, ...(c.about ?? {}) },
        membership: { ...defaultCopy.membership, ...(c.membership ?? {}) },
        trainers: { ...defaultCopy.trainers, ...(c.trainers ?? {}) },
        gallery: { ...defaultCopy.gallery, ...(c.gallery ?? {}) },
        transformations: { ...defaultCopy.transformations, ...(c.transformations ?? {}) },
        contact: { ...defaultCopy.contact, ...(c.contact ?? {}) },
        join: { ...defaultCopy.join, ...(c.join ?? {}) },
        footer: { ...defaultCopy.footer, ...(c.footer ?? {}) },
      },
    };
  } catch {
    return { palette: fallbackPalette, copy: defaultCopy };
  }
}
