import { relations } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  numeric,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

// 1. Gyms (Multi-tenant core table)
export const gyms = pgTable(
  'gyms',
  {
    id: serial('id').primaryKey(),
    gymCode: text('gym_code').notNull().unique(),
    slug: text('slug').notNull().unique(),
    name: text('name').notNull(),
    tagline: text('tagline').notNull().default('Train with discipline. Build lasting strength.'),
    ownerName: text('owner_name').notNull(),
    phone: text('phone').notNull(),
    email: text('email').notNull().default(''),
    location: text('location').notNull(),
    address: text('address').notNull().default(''),
    openingHours: text('opening_hours').notNull().default('5:30 AM - 10:00 PM'),
    status: text('status').notNull().default('active'), // active | inactive
    brandAccent: text('brand_accent').notNull().default('#B7FF3C'),
    renewalPolicy: text('renewal_policy').notNull().default('after_expiry'), // immediate | after_expiry
    monthDaysPolicy: text('month_days_policy').notNull().default('calendar_month'), // calendar_month | 30_days
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('gyms_slug_idx').on(table.slug), index('gyms_status_idx').on(table.status)],
);

// 2. Users (Platform Super Admin, Gym Owners, Trainers)
export const users = pgTable(
  'users',
  {
    id: serial('id').primaryKey(),
    uid: text('uid').notNull().unique(),
    gymId: integer('gym_id').references(() => gyms.id, { onDelete: 'set null' }),
    role: text('role').notNull().default('TRAINER'), // SUPER_ADMIN | GYM_OWNER | TRAINER
    name: text('name').notNull(),
    email: text('email').notNull().unique(),
    phone: text('phone').notNull().default(''),
    passwordHash: text('password_hash'),
    status: text('status').notNull().default('active'), // active | inactive
    lastLoginAt: timestamp('last_login_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('users_gym_id_idx').on(table.gymId), index('users_role_idx').on(table.role)],
);

// 3. Trainers
export const trainers = pgTable(
  'trainers',
  {
    id: serial('id').primaryKey(),
    gymId: integer('gym_id')
      .references(() => gyms.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
    name: text('name').notNull(),
    phone: text('phone').notNull(),
    email: text('email').notNull().default(''),
    dob: text('dob').notNull().default(''),
    qualification: text('qualification').notNull().default('Certified Strength & Conditioning Coach'),
    experienceYears: integer('experience_years').notNull().default(2),
    specialization: text('specialization').notNull().default('Strength & Hypertrophy'),
    photoUrl: text('photo_url').notNull().default(''),
    bio: text('bio').notNull().default(''),
    status: text('status').notNull().default('active'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('trainers_gym_id_idx').on(table.gymId)],
);

// 4. Membership Packages
export const membershipPackages = pgTable(
  'membership_packages',
  {
    id: serial('id').primaryKey(),
    gymId: integer('gym_id')
      .references(() => gyms.id, { onDelete: 'cascade' })
      .notNull(),
    name: text('name').notNull(),
    durationValue: integer('duration_value').notNull(),
    durationType: text('duration_type').notNull().default('months'), // days | months | years
    price: numeric('price', { precision: 10, scale: 2 }).notNull(),
    discountPercent: numeric('discount_percent', { precision: 5, scale: 2 }).notNull().default('0'),
    description: text('description').notNull().default(''),
    benefitsJson: text('benefits_json').notNull().default('[]'),
    validityNote: text('validity_note').notNull().default('Standard active access'),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('packages_gym_id_idx').on(table.gymId)],
);

// 5. Gym Members
export const gymMembers = pgTable(
  'gym_members',
  {
    id: serial('id').primaryKey(),
    memberCode: text('member_code').notNull().unique(),
    gymId: integer('gym_id')
      .references(() => gyms.id, { onDelete: 'cascade' })
      .notNull(),
    fullName: text('full_name').notNull(),
    mobile: text('mobile').notNull(),
    email: text('email').notNull().default(''),
    dobOrAge: text('dob_or_age').notNull().default(''),
    gender: text('gender').notNull().default(''),
    address: text('address').notNull().default(''),
    emergencyContact: text('emergency_contact').notNull().default(''),
    assignedTrainerId: integer('assigned_trainer_id').references(() => trainers.id, {
      onDelete: 'set null',
    }),
    fitnessGoal: text('fitness_goal').notNull().default('General Fitness'),
    notes: text('notes').notNull().default(''),
    joiningDate: text('joining_date').notNull(), // YYYY-MM-DD
    status: text('status').notNull().default('active'), // active | expired | inactive
    registeredByUserId: integer('registered_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    registeredByName: text('registered_by_name').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('members_gym_id_idx').on(table.gymId),
    uniqueIndex('members_gym_mobile_uidx').on(table.gymId, table.mobile),
  ],
);

// 6. Member Photos (Protected storage in PostgreSQL; never exposed publicly without auth & gym scope)
export const memberPhotos = pgTable(
  'member_photos',
  {
    id: serial('id').primaryKey(),
    gymId: integer('gym_id')
      .references(() => gyms.id, { onDelete: 'cascade' })
      .notNull(),
    memberId: integer('member_id').references(() => gymMembers.id, { onDelete: 'cascade' }),
    photoCategory: text('photo_category').notNull().default('profile'), // profile | fitness_before | fitness_progress
    mimeType: text('mime_type').notNull().default('image/jpeg'),
    dataBase64: text('data_base64').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('member_photos_gym_id_idx').on(table.gymId),
    index('member_photos_member_id_idx').on(table.memberId),
  ],
);

// 7. Memberships (Subscriptions per member — preserved across renewals)
export const memberships = pgTable(
  'memberships',
  {
    id: serial('id').primaryKey(),
    gymId: integer('gym_id')
      .references(() => gyms.id, { onDelete: 'cascade' })
      .notNull(),
    memberId: integer('member_id')
      .references(() => gymMembers.id, { onDelete: 'cascade' })
      .notNull(),
    packageId: integer('package_id').references(() => membershipPackages.id, {
      onDelete: 'set null',
    }),
    packageName: text('package_name').notNull(),
    startDate: text('start_date').notNull(), // YYYY-MM-DD
    expiryDate: text('expiry_date').notNull(), // YYYY-MM-DD
    totalPrice: numeric('total_price', { precision: 10, scale: 2 }).notNull(),
    discountAmount: numeric('discount_amount', { precision: 10, scale: 2 }).notNull().default('0'),
    finalPayable: numeric('final_payable', { precision: 10, scale: 2 }).notNull(),
    paidAmount: numeric('paid_amount', { precision: 10, scale: 2 }).notNull().default('0'),
    pendingAmount: numeric('pending_amount', { precision: 10, scale: 2 }).notNull().default('0'),
    status: text('status').notNull().default('active'), // active | expired | superseded
    createdByUserId: integer('created_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('memberships_gym_id_idx').on(table.gymId),
    index('memberships_member_id_idx').on(table.memberId),
    index('memberships_expiry_idx').on(table.expiryDate),
  ],
);

// 8. Payments (Append-only ledger; corrections use reversal entries)
export const payments = pgTable(
  'payments',
  {
    id: serial('id').primaryKey(),
    receiptNo: text('receipt_no').notNull().unique(),
    gymId: integer('gym_id')
      .references(() => gyms.id, { onDelete: 'cascade' })
      .notNull(),
    memberId: integer('member_id')
      .references(() => gymMembers.id, { onDelete: 'cascade' })
      .notNull(),
    membershipId: integer('membership_id')
      .references(() => memberships.id, { onDelete: 'cascade' })
      .notNull(),
    renewalId: integer('renewal_id'),
    amount: numeric('amount', { precision: 10, scale: 2 }).notNull(),
    paymentMethod: text('payment_method').notNull().default('Cash'), // Cash | UPI | Bank Transfer | Card
    paymentDate: text('payment_date').notNull(), // YYYY-MM-DD
    paymentTime: text('payment_time').notNull(), // HH:mm:ss
    referenceNo: text('reference_no').notNull().default(''),
    entryType: text('entry_type').notNull().default('payment'), // payment | reversal | correction
    reversedPaymentId: integer('reversed_payment_id'),
    notes: text('notes').notNull().default(''),
    recordedByUserId: integer('recorded_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    recordedByName: text('recorded_by_name').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('payments_gym_id_idx').on(table.gymId),
    index('payments_member_id_idx').on(table.memberId),
    index('payments_date_idx').on(table.paymentDate),
  ],
);

// 9. Renewals (History of every membership renewal)
export const renewals = pgTable(
  'renewals',
  {
    id: serial('id').primaryKey(),
    gymId: integer('gym_id')
      .references(() => gyms.id, { onDelete: 'cascade' })
      .notNull(),
    memberId: integer('member_id')
      .references(() => gymMembers.id, { onDelete: 'cascade' })
      .notNull(),
    previousMembershipId: integer('previous_membership_id').references(() => memberships.id, {
      onDelete: 'set null',
    }),
    newMembershipId: integer('new_membership_id')
      .references(() => memberships.id, { onDelete: 'cascade' })
      .notNull(),
    packageId: integer('package_id').references(() => membershipPackages.id, {
      onDelete: 'set null',
    }),
    packageName: text('package_name').notNull(),
    startDate: text('start_date').notNull(),
    expiryDate: text('expiry_date').notNull(),
    totalFee: numeric('total_fee', { precision: 10, scale: 2 }).notNull(),
    amountReceived: numeric('amount_received', { precision: 10, scale: 2 }).notNull(),
    pendingAmount: numeric('pending_amount', { precision: 10, scale: 2 }).notNull(),
    paymentMethod: text('payment_method').notNull().default('Cash'),
    processedByUserId: integer('processed_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    processedByName: text('processed_by_name').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('renewals_gym_id_idx').on(table.gymId),
    index('renewals_member_id_idx').on(table.memberId),
  ],
);

// 10. Attendance (Manual daily check-ins)
export const attendance = pgTable(
  'attendance',
  {
    id: serial('id').primaryKey(),
    gymId: integer('gym_id')
      .references(() => gyms.id, { onDelete: 'cascade' })
      .notNull(),
    memberId: integer('member_id')
      .references(() => gymMembers.id, { onDelete: 'cascade' })
      .notNull(),
    attendanceDate: text('attendance_date').notNull(), // YYYY-MM-DD
    checkInTime: text('check_in_time').notNull(),
    markedByUserId: integer('marked_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    markedByName: text('marked_by_name').notNull(),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('attendance_gym_date_idx').on(table.gymId, table.attendanceDate),
    uniqueIndex('attendance_unique_daily_uidx').on(
      table.gymId,
      table.memberId,
      table.attendanceDate,
    ),
  ],
);

// 11. Activity Logs (Immutable audit trail)
export const activityLogs = pgTable(
  'activity_logs',
  {
    id: serial('id').primaryKey(),
    gymId: integer('gym_id').references(() => gyms.id, { onDelete: 'set null' }),
    gymName: text('gym_name').notNull().default('PR CREATIONS Platform'),
    userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
    userName: text('user_name').notNull(),
    userRole: text('user_role').notNull(),
    activityType: text('activity_type').notNull(),
    memberId: integer('member_id').references(() => gymMembers.id, { onDelete: 'set null' }),
    memberName: text('member_name').notNull().default(''),
    previousValue: text('previous_value').notNull().default(''),
    updatedValue: text('updated_value').notNull().default(''),
    description: text('description').notNull(),
    activityDate: text('activity_date').notNull(),
    activityTime: text('activity_time').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('activity_logs_gym_id_idx').on(table.gymId),
    index('activity_logs_date_idx').on(table.activityDate),
  ],
);

// 12. Notifications (Deduplicated automated expiry alerts)
export const notifications = pgTable(
  'notifications',
  {
    id: serial('id').primaryKey(),
    gymId: integer('gym_id')
      .references(() => gyms.id, { onDelete: 'cascade' })
      .notNull(),
    memberId: integer('member_id')
      .references(() => gymMembers.id, { onDelete: 'cascade' })
      .notNull(),
    membershipId: integer('membership_id')
      .references(() => memberships.id, { onDelete: 'cascade' })
      .notNull(),
    reminderKey: text('reminder_key').notNull().unique(), // e.g. mship_12_7_days_before
    notificationType: text('notification_type').notNull(), // 7_days_before | 3_days_before | 2_days_before | 1_day_before | on_expiry | 3_days_after
    title: text('title').notNull(),
    message: text('message').notNull(),
    deliveryMethod: text('delivery_method').notNull().default('in_app'), // in_app | email | whatsapp_not_configured
    status: text('status').notNull().default('unread'), // unread | read | sent
    scheduledForDate: text('scheduled_for_date').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('notifications_gym_id_idx').on(table.gymId),
    index('notifications_status_idx').on(table.status),
  ],
);

// 13. Gym Websites
export const gymWebsites = pgTable('gym_websites', {
  id: serial('id').primaryKey(),
  gymId: integer('gym_id')
    .references(() => gyms.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  heroTitle: text('hero_title').notNull(),
  heroSubtitle: text('hero_subtitle').notNull(),
  heroImageUrl: text('hero_image_url').notNull(),
  aboutIntro: text('about_intro').notNull(),
  aboutHistory: text('about_history').notNull(),
  aboutFacilities: text('about_facilities').notNull(),
  aboutMission: text('about_mission').notNull(),
  instagramUrl: text('instagram_url').notNull().default(''),
  whatsappNumber: text('whatsapp_number').notNull().default(''),
  googleMapsUrl: text('google_maps_url').notNull().default(''),
  announcementText: text('announcement_text').notNull().default(''),
  promoOfferTitle: text('promo_offer_title').notNull().default(''),
  promoOfferDetails: text('promo_offer_details').notNull().default(''),
  isPublished: boolean('is_published').notNull().default(true),
  enabledSectionsJson: text('enabled_sections_json')
    .notNull()
    .default(
      JSON.stringify({
        about: true,
        membership: true,
        trainers: true,
        gallery: true,
        transformations: true,
        contact: true,
        join: true,
      }),
    ),
  websiteVisitors: integer('website_visitors').notNull().default(0),
  whatsappClicks: integer('whatsapp_clicks').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 14. Website Pages (Gallery, Transformations with consent, Testimonials)
export const websitePages = pgTable(
  'website_pages',
  {
    id: serial('id').primaryKey(),
    gymId: integer('gym_id')
      .references(() => gyms.id, { onDelete: 'cascade' })
      .notNull(),
    pageKey: text('page_key').notNull(), // home | about | membership | trainers | gallery | transformations | contact | join
    title: text('title').notNull(),
    contentJson: text('content_json').notNull().default('{}'),
    isEnabled: boolean('is_enabled').notNull().default(true),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('website_pages_gym_id_idx').on(table.gymId),
    uniqueIndex('website_pages_gym_key_uidx').on(table.gymId, table.pageKey),
  ],
);

// 15. Leads (Website enquiries & walk-in leads)
export const leads = pgTable(
  'leads',
  {
    id: serial('id').primaryKey(),
    gymId: integer('gym_id')
      .references(() => gyms.id, { onDelete: 'cascade' })
      .notNull(),
    name: text('name').notNull(),
    mobile: text('mobile').notNull(),
    interestedPackageId: integer('interested_package_id').references(() => membershipPackages.id, {
      onDelete: 'set null',
    }),
    interestedPackageName: text('interested_package_name').notNull().default(''),
    preferredJoiningDate: text('preferred_joining_date').notNull().default(''),
    message: text('message').notNull().default(''),
    source: text('source').notNull().default('website_join_form'), // website_join_form | trial_booking | whatsapp_enquiry | walk_in
    status: text('status').notNull().default('New'), // New | Contacted | Interested | Trial Booked | Converted | Not Interested | Follow-up Required
    assignedStaffId: integer('assigned_staff_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    assignedStaffName: text('assigned_staff_name').notNull().default('Unassigned'),
    followUpDate: text('follow_up_date').notNull().default(''),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('leads_gym_id_idx').on(table.gymId), index('leads_status_idx').on(table.status)],
);

// 16. Expenses (Gym Owner operating expenses)
export const expenses = pgTable(
  'expenses',
  {
    id: serial('id').primaryKey(),
    gymId: integer('gym_id')
      .references(() => gyms.id, { onDelete: 'cascade' })
      .notNull(),
    category: text('category').notNull(), // Rent | Electricity | Trainer Salaries | Equipment | Maintenance | Marketing | Cleaning | Other
    title: text('title').notNull(),
    amount: numeric('amount', { precision: 10, scale: 2 }).notNull(),
    expenseDate: text('expense_date').notNull(), // YYYY-MM-DD
    paymentMethod: text('payment_method').notNull().default('Bank Transfer'),
    notes: text('notes').notNull().default(''),
    recordedByUserId: integer('recorded_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    recordedByName: text('recorded_by_name').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('expenses_gym_id_idx').on(table.gymId),
    index('expenses_date_idx').on(table.expenseDate),
  ],
);

// 17. Fitness Records (Private member measurements & progress)
export const fitnessRecords = pgTable(
  'fitness_records',
  {
    id: serial('id').primaryKey(),
    gymId: integer('gym_id')
      .references(() => gyms.id, { onDelete: 'cascade' })
      .notNull(),
    memberId: integer('member_id')
      .references(() => gymMembers.id, { onDelete: 'cascade' })
      .notNull(),
    recordDate: text('record_date').notNull(), // YYYY-MM-DD
    weightKg: numeric('weight_kg', { precision: 5, scale: 2 }),
    heightCm: numeric('height_cm', { precision: 5, scale: 2 }),
    chestCm: numeric('chest_cm', { precision: 5, scale: 2 }),
    waistCm: numeric('waist_cm', { precision: 5, scale: 2 }),
    hipCm: numeric('hip_cm', { precision: 5, scale: 2 }),
    armCm: numeric('arm_cm', { precision: 5, scale: 2 }),
    bodyFatPercent: numeric('body_fat_percent', { precision: 5, scale: 2 }),
    fitnessGoal: text('fitness_goal').notNull().default(''),
    progressNotes: text('progress_notes').notNull().default(''),
    beforePhotoId: integer('before_photo_id').references(() => memberPhotos.id, {
      onDelete: 'set null',
    }),
    progressPhotoId: integer('progress_photo_id').references(() => memberPhotos.id, {
      onDelete: 'set null',
    }),
    recordedByUserId: integer('recorded_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('fitness_gym_id_idx').on(table.gymId),
    index('fitness_member_id_idx').on(table.memberId),
  ],
);

// 18. Marketing Campaigns
export const marketingCampaigns = pgTable(
  'marketing_campaigns',
  {
    id: serial('id').primaryKey(),
    gymId: integer('gym_id')
      .references(() => gyms.id, { onDelete: 'cascade' })
      .notNull(),
    title: text('title').notNull(),
    offerCode: text('offer_code').notNull().default(''),
    discountText: text('discount_text').notNull().default(''),
    bannerImageUrl: text('banner_image_url').notNull().default(''),
    channel: text('channel').notNull().default('Website Banner'),
    startDate: text('start_date').notNull(),
    endDate: text('end_date').notNull(),
    status: text('status').notNull().default('active'), // active | paused | ended
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('campaigns_gym_id_idx').on(table.gymId)],
);

// 19. Gym Settings (Owner change requests & notification integration flags)
export const gymSettings = pgTable('gym_settings', {
  id: serial('id').primaryKey(),
  gymId: integer('gym_id')
    .references(() => gyms.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  changeRequestsJson: text('change_requests_json').notNull().default('[]'),
  whatsappApiConfigured: boolean('whatsapp_api_configured').notNull().default(false),
  emailNotificationsEnabled: boolean('email_notifications_enabled').notNull().default(true),
  updatedByUserId: integer('updated_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Relations
export const gymsRelations = relations(gyms, ({ many, one }) => ({
  users: many(users),
  trainers: many(trainers),
  packages: many(membershipPackages),
  members: many(gymMembers),
  website: one(gymWebsites, { fields: [gyms.id], references: [gymWebsites.gymId] }),
  settings: one(gymSettings, { fields: [gyms.id], references: [gymSettings.gymId] }),
}));

export const gymMembersRelations = relations(gymMembers, ({ one, many }) => ({
  gym: one(gyms, { fields: [gymMembers.gymId], references: [gyms.id] }),
  assignedTrainer: one(trainers, {
    fields: [gymMembers.assignedTrainerId],
    references: [trainers.id],
  }),
  memberships: many(memberships),
  payments: many(payments),
  renewals: many(renewals),
  attendance: many(attendance),
  fitnessRecords: many(fitnessRecords),
}));
