import { Router } from 'express';
import { and, eq, sql } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  gymWebsites,
  gyms,
  leads,
  membershipPackages,
  trainers,
  websitePages,
} from '../../db/schema.ts';
import { ensureStarterGymProvisioned } from '../seedService.ts';
import { logActivity } from '../helpers.ts';
import { isValidMobile, normalizeMobile } from '../../utils/gymLogic.ts';
import { mergeWebsiteThemeAndCopy } from '../../utils/websiteConfig.ts';

export const publicRouter = Router();

publicRouter.get('/gyms', async (_req, res) => {
  try {
    await ensureStarterGymProvisioned();
    const activeGyms = await db
      .select({
        id: gyms.id,
        slug: gyms.slug,
        name: gyms.name,
        tagline: gyms.tagline,
        location: gyms.location,
        openingHours: gyms.openingHours,
        phone: gyms.phone,
        brandAccent: gyms.brandAccent,
      })
      .from(gyms)
      .where(eq(gyms.status, 'active'));

    const websites = await db.select().from(gymWebsites);
    const siteMap = new Map(websites.map((w) => [w.gymId, w]));

    res.json({
      gyms: activeGyms
        .filter((g) => siteMap.get(g.id)?.isPublished !== false)
        .map((g) => ({
          ...g,
          heroImageUrl:
            siteMap.get(g.id)?.heroImageUrl ||
            '/src/assets/images/hero_aesthetics_gym_1797485173558.jpg',
        })),
    });
  } catch (err) {
    console.error('Public gyms list error:', err);
    res.status(500).json({ error: 'Unable to load gym directory.' });
  }
});

publicRouter.get('/gyms/:slug', async (req, res) => {
  try {
    await ensureStarterGymProvisioned();
    const slug = req.params['slug'];
    const trackVisit = req.query['trackVisit'] === '1';

    const [gym] = await db
      .select({
        id: gyms.id,
        slug: gyms.slug,
        name: gyms.name,
        tagline: gyms.tagline,
        phone: gyms.phone,
        email: gyms.email,
        location: gyms.location,
        address: gyms.address,
        openingHours: gyms.openingHours,
        status: gyms.status,
        brandAccent: gyms.brandAccent,
      })
      .from(gyms)
      .where(eq(gyms.slug, slug))
      .limit(1);

    if (!gym || gym.status !== 'active') {
      res.status(404).json({ error: 'Gym website not found or currently inactive.' });
      return;
    }

    if (trackVisit) {
      await db
        .update(gymWebsites)
        .set({ websiteVisitors: sql`${gymWebsites.websiteVisitors} + 1` })
        .where(eq(gymWebsites.gymId, gym.id));
    }

    const [[website], packages, gymTrainers, pages] = await Promise.all([
      db.select().from(gymWebsites).where(eq(gymWebsites.gymId, gym.id)).limit(1),
      db
        .select()
        .from(membershipPackages)
        .where(and(eq(membershipPackages.gymId, gym.id), eq(membershipPackages.isActive, true))),
      db
        .select({
          id: trainers.id,
          name: trainers.name,
          qualification: trainers.qualification,
          experienceYears: trainers.experienceYears,
          specialization: trainers.specialization,
          photoUrl: trainers.photoUrl,
          bio: trainers.bio,
        })
        .from(trainers)
        .where(and(eq(trainers.gymId, gym.id), eq(trainers.status, 'active'))),
      db.select().from(websitePages).where(eq(websitePages.gymId, gym.id)),
    ]);

    if (website && !website.isPublished) {
      res.status(404).json({ error: 'This gym website is currently unpublished.' });
      return;
    }

    const parsePage = (key: string, ignoreDisabled = false) => {
      const p = pages.find((x) => x.pageKey === key);
      if (!p || (!ignoreDisabled && !p.isEnabled)) return [];
      try {
        return JSON.parse(p.contentJson || '[]');
      } catch {
        return [];
      }
    };

    // Every gym public site always has Transformations enabled; publish entries where memberConsent !== false
    const transformations = (
      parsePage('transformations', true) as Array<{ memberConsent?: boolean }>
    ).filter((t) => t.memberConsent !== false);

    const themePage = pages.find((x) => x.pageKey === 'theme_and_copy');
    const { palette, copy } = mergeWebsiteThemeAndCopy(
      themePage?.contentJson,
      gym.name,
      gym.brandAccent,
    );

    res.json({
      gym,
      website: website ?? null,
      palette,
      copy,
      packages,
      trainers: gymTrainers,
      gallery: parsePage('gallery'),
      transformations,
      testimonials: parsePage('testimonials'),
    });
  } catch (err) {
    console.error('Public gym website error:', err);
    res.status(500).json({ error: 'Failed to load gym website.' });
  }
});

publicRouter.post('/gyms/:slug/whatsapp-click', async (req, res) => {
  try {
    const [gym] = await db.select().from(gyms).where(eq(gyms.slug, req.params['slug'])).limit(1);
    if (!gym) {
      res.status(404).json({ error: 'Gym not found.' });
      return;
    }
    await db
      .update(gymWebsites)
      .set({ whatsappClicks: sql`${gymWebsites.whatsappClicks} + 1` })
      .where(eq(gymWebsites.gymId, gym.id));
    res.json({ ok: true });
  } catch (err) {
    console.error('WhatsApp click error:', err);
    res.status(500).json({ error: 'Failed to track click.' });
  }
});

publicRouter.post('/gyms/:slug/enquire', async (req, res) => {
  try {
    const [gym] = await db.select().from(gyms).where(eq(gyms.slug, req.params['slug'])).limit(1);
    if (!gym || gym.status !== 'active') {
      res.status(404).json({ error: 'Gym not found.' });
      return;
    }

    const { name, mobile, interestedPackageId, preferredJoiningDate, message, source } =
      req.body as {
        name?: string;
        mobile?: string;
        interestedPackageId?: number;
        preferredJoiningDate?: string;
        message?: string;
        source?: string;
      };

    if (!name?.trim()) {
      res.status(400).json({ error: 'Your name is required.' });
      return;
    }
    if (!mobile?.trim() || !isValidMobile(mobile)) {
      res.status(400).json({ error: 'Please enter a valid 10+ digit mobile number.' });
      return;
    }

    let pkgName = 'General Enquiry';
    let pkgId: number | null = null;
    if (interestedPackageId) {
      const [pkg] = await db
        .select()
        .from(membershipPackages)
        .where(
          and(
            eq(membershipPackages.id, Number(interestedPackageId)),
            eq(membershipPackages.gymId, gym.id),
          ),
        )
        .limit(1);
      if (pkg) {
        pkgName = pkg.name;
        pkgId = pkg.id;
      }
    }

    const [created] = await db
      .insert(leads)
      .values({
        gymId: gym.id,
        name: name.trim(),
        mobile: normalizeMobile(mobile),
        interestedPackageId: pkgId,
        interestedPackageName: pkgName,
        preferredJoiningDate: preferredJoiningDate?.trim() || '',
        message: message?.trim() || '',
        source: source || 'website_join_form',
        status: 'New',
      })
      .returning();

    await logActivity({
      gymId: gym.id,
      gymName: gym.name,
      userName: created.name,
      userRole: 'WEBSITE_VISITOR',
      activityType: 'WEBSITE_ENQUIRY_SUBMITTED',
      updatedValue: `${created.name} (${created.mobile}) — ${pkgName}`,
      description: `New public website enquiry from ${created.name} for ${pkgName}`,
    });

    res.status(201).json({ lead: created });
  } catch (err) {
    console.error('Public enquiry error:', err);
    res.status(500).json({ error: 'Failed to submit enquiry.' });
  }
});
