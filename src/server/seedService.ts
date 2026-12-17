import { eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  gymSettings,
  gymWebsites,
  gyms,
  marketingCampaigns,
  membershipPackages,
  trainers,
  websitePages,
} from '../db/schema.ts';
import { DEFAULT_WEBSITE_PALETTE, buildDefaultWebsiteCopy } from '../utils/websiteConfig.ts';

export async function ensureStarterGymProvisioned(): Promise<number> {
  const existing = await db.select().from(gyms).limit(1);
  if (existing.length > 0) {
    return existing[0].id;
  }

  const [gym] = await db
    .insert(gyms)
    .values({
      gymCode: 'GYM-AGP-001',
      slug: 'aesthetics-gym-purnea',
      name: 'Aesthetics Gym Purnea',
      tagline: 'Engineered Strength, Conditioning & Physique Transformation in Purnea',
      ownerName: 'Aesthetics Management',
      phone: '+91 98350 00101',
      email: 'contact@aestheticsgympurnea.in',
      location: 'Purnea, Bihar',
      address: 'Line Bazar Main Road, Near Station Chowk, Purnea, Bihar 854301',
      openingHours: '5:30 AM - 10:00 PM (Mon-Sat) · 6:30 AM - 12:00 PM (Sun)',
      status: 'active',
      brandAccent: '#B7FF3C',
      renewalPolicy: 'after_expiry',
      monthDaysPolicy: 'calendar_month',
    })
    .returning();

  // Default packages
  await db.insert(membershipPackages).values([
    {
      gymId: gym.id,
      name: 'Monthly Strength Access',
      durationValue: 1,
      durationType: 'months',
      price: '1500.00',
      discountPercent: '0.00',
      description: 'Full gym floor, Olympic racks, cardio deck, and locker access.',
      benefitsJson: JSON.stringify([
        'Full Olympic barbell & dumbbell floor',
        'Cardio & conditioning zone',
        'Locker & shower amenities',
      ]),
      validityNote: 'Valid for 1 calendar month',
      isActive: true,
    },
    {
      gymId: gym.id,
      name: 'Quarterly Transformation',
      durationValue: 3,
      durationType: 'months',
      price: '4000.00',
      discountPercent: '10.00',
      description: '3-month structured strength progression with monthly body-comp tracking.',
      benefitsJson: JSON.stringify([
        'All Monthly Strength benefits',
        'Monthly body measurements & progress review',
        'Workout split onboarding session',
      ]),
      validityNote: 'Valid for 3 calendar months',
      isActive: true,
    },
    {
      gymId: gym.id,
      name: 'Half-Yearly Performance',
      durationValue: 6,
      durationType: 'months',
      price: '7200.00',
      discountPercent: '15.00',
      description: '6 months of uninterrupted strength, turf conditioning, and coaching check-ins.',
      benefitsJson: JSON.stringify([
        'Priority trainer form check-ins',
        'Bi-weekly progress assessments',
        'Turf & sled conditioning track',
      ]),
      validityNote: 'Valid for 6 calendar months',
      isActive: true,
    },
    {
      gymId: gym.id,
      name: 'Annual Elite & PT Starter',
      durationValue: 1,
      durationType: 'years',
      price: '12500.00',
      discountPercent: '20.00',
      description: '12-month all-access membership including 4 guided personal training sessions.',
      benefitsJson: JSON.stringify([
        '4 one-on-one personal training sessions',
        'Custom macro & recovery framework',
        'Zero renewal price lock for 12 months',
      ]),
      validityNote: 'Valid for 12 calendar months',
      isActive: true,
    },
  ]);

  // Initial trainer profiles (without fake login credentials; Agency Admin creates accounts)
  await db.insert(trainers).values([
    {
      gymId: gym.id,
      name: 'Rohan Verma',
      phone: '+91 98350 11220',
      email: 'rohan@aestheticsgympurnea.in',
      qualification: 'CSCS, ACE Certified Strength Specialist',
      experienceYears: 7,
      specialization: 'Powerlifting, Hypertrophy & Body Recomposition',
      photoUrl: '/src/assets/images/trainer_portrait_lead_1797485173075.jpg',
      bio: 'Head strength coach focused on progressive overload, barbell mechanics, and sustainable physique transformations.',
      status: 'active',
    },
    {
      gymId: gym.id,
      name: 'Ananya Singh',
      phone: '+91 98350 11221',
      email: 'ananya@aestheticsgympurnea.in',
      qualification: 'ISSA Certified Fitness & Mobility Coach',
      experienceYears: 5,
      specialization: 'Functional Conditioning, Mobility & Fat Loss',
      photoUrl: '/src/assets/images/trainer_portrait_coach_1797485173270.jpg',
      bio: 'Specializes in sustainable fat loss, athletic conditioning, and injury-resilient movement coaching.',
      status: 'active',
    },
  ]);

  // Website config with real zeroed counters
  await db.insert(gymWebsites).values({
    gymId: gym.id,
    heroTitle: 'Aesthetics Gym Purnea',
    heroSubtitle:
      'Calibrated iron, dedicated coaching, and measurable physique transformations in the heart of Purnea.',
    heroImageUrl: '/src/assets/images/hero_aesthetics_gym_1797485173558.jpg',
    aboutIntro:
      'Founded to bring metropolitan-grade strength equipment and disciplined coaching to Purnea.',
    aboutHistory:
      'Built from the ground up with calibrated Olympic plates, custom power racks, and a dedicated conditioning turf track.',
    aboutFacilities:
      '6 Olympic Squat Racks · Calibrated Dumbbells up to 50kg · Turf Sled Track · Dedicated Mobility & Recovery Studio · Digital Progress Tracking',
    aboutMission:
      'Deliver honest coaching, clean facilities, and long-term strength results for every member.',
    instagramUrl: 'https://instagram.com/aestheticsgympurnea',
    whatsappNumber: '919835000101',
    googleMapsUrl: 'https://maps.google.com/?q=Purnea+Bihar',
    announcementText: 'New Morning Strength Batch Open — 6:00 AM & 7:30 AM Slots Available',
    promoOfferTitle: 'Zero Admission Fee on Quarterly & Annual Plans',
    promoOfferDetails: 'Book a free trial workout this week and lock in discounted quarterly rates.',
    isPublished: true,
    websiteVisitors: 0,
    whatsappClicks: 0,
  });

  // Website pages (Gallery, Transformations with consent, Testimonials)
  await db.insert(websitePages).values([
    {
      gymId: gym.id,
      pageKey: 'gallery',
      title: 'Facility & Equipment Gallery',
      sortOrder: 1,
      isEnabled: true,
      contentJson: JSON.stringify([
        {
          id: 'gal-1',
          title: 'Main Strength Floor & Racks',
          category: 'Interior',
          imageUrl: '/src/assets/images/hero_aesthetics_gym_1797485173558.jpg',
        },
        {
          id: 'gal-2',
          title: 'Calibrated Steel Dumbbells & Plates',
          category: 'Equipment',
          imageUrl: '/src/assets/images/gym_gallery_equipment_1797485174545.jpg',
        },
        {
          id: 'gal-3',
          title: 'Guided Barbell Coaching Session',
          category: 'Training Sessions',
          imageUrl: '/src/assets/images/gym_gallery_training_1797485175258.jpg',
        },
        {
          id: 'gal-4',
          title: 'Turf Conditioning & Sled Lane',
          category: 'Conditioning',
          imageUrl: '/src/assets/images/transformation_showcase_1797485173249.jpg',
        },
      ]),
    },
    {
      gymId: gym.id,
      pageKey: 'transformations',
      title: 'Member Transformations & Stories',
      sortOrder: 2,
      isEnabled: true,
      contentJson: JSON.stringify([
        {
          id: 'tr-1',
          memberName: 'Arjun Kumar (Consent Verified)',
          timeframe: '16 Weeks · Fat Loss & Conditioning',
          summary:
            'Dropped 11.4 kg while increasing barbell squat by 35 kg through consistent 4-day coaching splits.',
          beforeLabel: 'Starting: 88.2 kg · 26% BF',
          afterLabel: 'Current: 76.8 kg · 15.5% BF',
          imageUrl: '/src/assets/images/transformation_showcase_1797485173249.jpg',
          memberConsent: true,
        },
        {
          id: 'tr-2',
          memberName: 'Sneha Jha (Consent Verified)',
          timeframe: '20 Weeks · Strength & Posture',
          summary:
            'Built upper-body strength and eliminated lower-back stiffness via structured progressive strength blocks.',
          beforeLabel: 'Starting: Zero barbell experience',
          afterLabel: 'Current: 75 kg deadlift · Pain-free mobility',
          imageUrl: '/src/assets/images/gym_gallery_training_1797485175258.jpg',
          memberConsent: true,
        },
      ]),
    },
    {
      gymId: gym.id,
      pageKey: 'testimonials',
      title: 'Member Testimonials',
      sortOrder: 3,
      isEnabled: true,
      contentJson: JSON.stringify([
        {
          id: 'test-1',
          author: 'Vikramaditya Roy',
          role: 'Annual Member · Purnea',
          quote:
            'The trainers actually track every lift and keep the floor disciplined. Cleanest iron gym in Purnea.',
        },
        {
          id: 'test-2',
          author: 'Priya Mishra',
          role: 'Quarterly Transformation Member',
          quote:
            'Clear onboarding, structured workouts, and genuine follow-ups when I miss a session.',
        },
      ]),
    },
    {
      gymId: gym.id,
      pageKey: 'theme_and_copy',
      title: 'Theme Palette & Page Copy',
      sortOrder: 4,
      isEnabled: true,
      contentJson: JSON.stringify({
        palette: DEFAULT_WEBSITE_PALETTE,
        copy: buildDefaultWebsiteCopy(gym.name),
      }),
    },
  ]);

  await db.insert(gymSettings).values({
    gymId: gym.id,
    changeRequestsJson: '[]',
    whatsappApiConfigured: Boolean(process.env['WHATSAPP_API_TOKEN']),
    emailNotificationsEnabled: true,
  });

  const today = new Date().toISOString().slice(0, 10);
  const nextMonth = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);
  await db.insert(marketingCampaigns).values({
    gymId: gym.id,
    title: 'New Year Strength Drive — Purnea',
    offerCode: 'AESTHETICS10',
    discountText: '10% off Quarterly & Half-Yearly Memberships',
    bannerImageUrl: '/src/assets/images/hero_aesthetics_gym_1797485173558.jpg',
    channel: 'Website Banner',
    startDate: today,
    endDate: nextMonth,
    status: 'active',
    notes: 'Managed by PR CREATIONS growth desk.',
  });

  return gym.id;
}

export async function provisionGymDefaults(gymId: number, gymName: string, phone: string) {
  await db.insert(membershipPackages).values([
    {
      gymId,
      name: 'Monthly Standard',
      durationValue: 1,
      durationType: 'months',
      price: '1200.00',
      discountPercent: '0.00',
      description: 'Standard monthly gym access.',
      benefitsJson: JSON.stringify(['Full gym floor access', 'Cardio zone access']),
      validityNote: '1 calendar month',
      isActive: true,
    },
    {
      gymId,
      name: 'Quarterly Pro',
      durationValue: 3,
      durationType: 'months',
      price: '3200.00',
      discountPercent: '10.00',
      description: '3-month training access with progress tracking.',
      benefitsJson: JSON.stringify(['Full gym access', 'Monthly fitness assessment']),
      validityNote: '3 calendar months',
      isActive: true,
    },
  ]);

  await db.insert(gymWebsites).values({
    gymId,
    heroTitle: gymName,
    heroSubtitle: 'Structured strength training, certified coaches, and measurable member progress.',
    heroImageUrl: '/src/assets/images/hero_aesthetics_gym_1797485173558.jpg',
    aboutIntro: `${gymName} delivers modern strength and conditioning programs.`,
    aboutHistory: 'Established as a dedicated training facility on the PR CREATIONS platform.',
    aboutFacilities: 'Free Weights · Strength Machines · Cardio Deck · Personal Coaching',
    aboutMission: 'Empower every member with consistent coaching and structured progression.',
    whatsappNumber: phone.replace(/\D/g, ''),
    announcementText: 'Trial sessions available daily — book your visit online.',
    promoOfferTitle: 'Introductory Membership Offer',
    promoOfferDetails: 'Submit an enquiry below to claim a guided facility tour and trial.',
    isPublished: true,
    websiteVisitors: 0,
    whatsappClicks: 0,
  });

  await db.insert(websitePages).values([
    {
      gymId,
      pageKey: 'gallery',
      title: 'Facility Gallery',
      sortOrder: 1,
      isEnabled: true,
      contentJson: JSON.stringify([
        {
          id: 'gal-1',
          title: 'Training Floor',
          category: 'Interior',
          imageUrl: '/src/assets/images/hero_aesthetics_gym_1797485173558.jpg',
        },
        {
          id: 'gal-2',
          title: 'Strength Equipment',
          category: 'Equipment',
          imageUrl: '/src/assets/images/gym_gallery_equipment_1797485174545.jpg',
        },
      ]),
    },
    {
      gymId,
      pageKey: 'transformations',
      title: 'Transformations',
      sortOrder: 2,
      isEnabled: true,
      contentJson: JSON.stringify([]),
    },
    {
      gymId,
      pageKey: 'testimonials',
      title: 'Testimonials',
      sortOrder: 3,
      isEnabled: true,
      contentJson: JSON.stringify([]),
    },
    {
      gymId,
      pageKey: 'theme_and_copy',
      title: 'Theme Palette & Page Copy',
      sortOrder: 4,
      isEnabled: true,
      contentJson: JSON.stringify({
        palette: DEFAULT_WEBSITE_PALETTE,
        copy: buildDefaultWebsiteCopy(gymName),
      }),
    },
  ]);

  await db.insert(gymSettings).values({
    gymId,
    changeRequestsJson: '[]',
    whatsappApiConfigured: Boolean(process.env['WHATSAPP_API_TOKEN']),
    emailNotificationsEnabled: true,
  });
}

export async function findGymByIdOrNull(gymId: number) {
  const [gym] = await db.select().from(gyms).where(eq(gyms.id, gymId)).limit(1);
  return gym ?? null;
}
