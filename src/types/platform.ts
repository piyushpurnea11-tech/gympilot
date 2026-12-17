export type UserRole = 'SUPER_ADMIN' | 'GYM_OWNER' | 'TRAINER';

export interface AuthUser {
  id: number;
  uid: string;
  name: string;
  email: string;
  role: UserRole;
  gymId: number | null;
}

export interface GymRecord {
  id: number;
  gymCode: string;
  slug: string;
  name: string;
  tagline: string;
  ownerName: string;
  phone: string;
  email: string;
  location: string;
  address: string;
  openingHours: string;
  status: 'active' | 'inactive';
  brandAccent: string;
  renewalPolicy: 'immediate' | 'after_expiry';
  monthDaysPolicy: 'calendar_month' | '30_days';
  memberCount?: number;
  activeMemberCount?: number;
  totalCollected?: number;
  isPublished?: boolean;
  websiteVisitors?: number;
  pendingRequests?: number;
}

export interface PackageRecord {
  id: number;
  gymId: number;
  name: string;
  durationValue: number;
  durationType: 'days' | 'months' | 'years';
  price: string;
  discountPercent: string;
  description: string;
  benefitsJson: string;
  validityNote: string;
  isActive: boolean;
}

export interface TrainerRecord {
  id: number;
  gymId: number;
  userId?: number | null;
  name: string;
  phone: string;
  email: string;
  dob?: string;
  qualification: string;
  experienceYears: number;
  specialization: string;
  photoUrl: string;
  bio: string;
  status: string;
  assignedMembers?: number;
  registeredCount?: number;
  renewalsCount?: number;
  paymentsRecorded?: number;
}

export interface GalleryItem {
  id: string;
  title: string;
  category: string;
  imageUrl: string;
}

export interface TransformationItem {
  id: string;
  memberName: string;
  timeframe: string;
  summary: string;
  beforeLabel: string;
  afterLabel: string;
  imageUrl: string;
  memberConsent: boolean;
}

export interface TestimonialItem {
  id: string;
  author: string;
  role: string;
  quote: string;
}

export interface UrgencyInfo {
  remainingDays: number;
  statusKey: 'green' | 'yellow' | 'orange' | 'red' | 'grey';
  label: string;
  isExpired: boolean;
}

export interface MemberRow {
  id: number;
  memberCode: string;
  gymId: number;
  gymName?: string;
  fullName: string;
  mobile: string;
  email: string;
  dobOrAge: string;
  gender: string;
  address: string;
  emergencyContact: string;
  assignedTrainerId: number | null;
  assignedTrainerName?: string;
  fitnessGoal: string;
  notes: string;
  joiningDate: string;
  status: string;
  registeredByName: string;
  photoId: number | null;
  activeMembershipId?: number | null;
  packageName?: string;
  packagePrice?: number;
  startDate?: string;
  expiryDate?: string;
  totalFees?: number;
  paidFees?: number;
  paidAmount?: number;
  pendingFees?: number;
  pendingAmount?: number;
  computedStatus?: string;
  urgency?: UrgencyInfo | null;
}

export interface GymExportData {
  generatedAt: string;
  today: string;
  gym: {
    id: number;
    name: string;
    slug: string;
    gymCode: string;
    location: string;
    phone: string;
    ownerName: string;
  };
  allMembers: Array<MemberRow & {
    packageName: string;
    packagePrice: number;
    startDate: string;
    expiryDate: string;
    totalFees: number;
    paidFees: number;
    pendingFees: number;
    assignedTrainerName: string;
    computedStatus: string;
    remainingDays: number | null;
  }>;
  todayPayments: PaymentRecord[];
  allPayments: PaymentRecord[];
}

export interface PaymentRecord {
  id: number;
  receiptNo: string;
  gymId: number;
  gymName?: string;
  memberId: number;
  memberName?: string;
  memberCode?: string;
  memberMobile?: string;
  membershipId: number;
  renewalId: number | null;
  amount: string;
  paymentMethod: string;
  paymentDate: string;
  paymentTime: string;
  referenceNo: string;
  entryType: string;
  reversedPaymentId: number | null;
  notes: string;
  recordedByName: string;
}

export interface LeadRecord {
  id: number;
  gymId: number;
  name: string;
  mobile: string;
  interestedPackageId: number | null;
  interestedPackageName: string;
  preferredJoiningDate: string;
  message: string;
  source: string;
  status: string;
  assignedStaffName: string;
  followUpDate: string;
  notes: string;
  createdAt: string;
}

export interface ActivityLogRecord {
  id: number;
  gymId: number | null;
  gymName: string;
  userName: string;
  userRole: string;
  activityType: string;
  memberId: number | null;
  memberName: string;
  previousValue: string;
  updatedValue: string;
  description: string;
  activityDate: string;
  activityTime: string;
}

export interface NotificationRecord {
  id: number;
  gymId: number;
  memberId: number;
  memberName?: string;
  membershipId: number;
  notificationType: string;
  title: string;
  message: string;
  deliveryMethod: string;
  status: string;
  scheduledForDate: string;
}

export interface ExpenseRecord {
  id: number;
  gymId: number;
  category: string;
  title: string;
  amount: string;
  expenseDate: string;
  paymentMethod: string;
  notes: string;
  recordedByName: string;
}
