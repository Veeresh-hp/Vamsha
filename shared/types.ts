export type Language = 'en' | 'kn';

export type Gender = 'male' | 'female' | 'other' | 'unknown';

export type FamilyRole = 'owner' | 'admin' | 'editor' | 'viewer';

export type RelationshipType = 'parent_child' | 'spouse' | 'sibling';

export type ParentChildSubtype = 'biological' | 'adoptive' | 'step' | 'guardian';
export type SpouseSubtype = 'married' | 'divorced' | 'widowed' | 'separated' | 'partner';
export type SiblingSubtype = 'full' | 'half' | 'step' | 'adoptive';
export type RelationshipSubtype = ParentChildSubtype | SpouseSubtype | SiblingSubtype;

export interface CustomKinshipTerms {
  father?: string;
  mother?: string;
  elderBrother?: string;
  youngerBrother?: string;
  elderSister?: string;
  youngerSister?: string;
  paternalUncleElder?: string;
  paternalUncleYounger?: string;
  maternalUncle?: string;
  paternalAunt?: string;
  maternalAuntElder?: string;
  maternalAuntYounger?: string;
  grandfatherPaternal?: string;
  grandmotherPaternal?: string;
  grandfatherMaternal?: string;
  grandmotherMaternal?: string;
  son?: string;
  daughter?: string;
  husband?: string;
  wife?: string;
  fatherInLaw?: string;
  motherInLaw?: string;
  sonInLaw?: string;
  daughterInLaw?: string;
  requireApproval?: string;
}

export interface User {
  id: string;
  email: string;
  fullName: string;
  avatarUrl?: string | null;
  preferredLang: Language;
  createdAt: string;
}

export interface Family {
  id: string;
  name: string;
  surname?: string | null;
  description?: string | null;
  originVillage?: string | null;
  isPublic: boolean;
  defaultLang: Language;
  customKinshipTerms: CustomKinshipTerms;
  createdBy: string;
  createdAt: string;
}

export interface FamilyBranch {
  id: string;
  familyId: string;
  name: string;
  nameKn?: string | null;
  description?: string | null;
  color: string;
  rootMemberId?: string | null;
  createdAt: string;
}

export interface FamilyMember {
  id: string;
  familyId: string;
  branchId?: string | null;
  fullName: string;
  nickname?: string | null;
  gender: Gender;
  photoUrl?: string | null;
  dateOfBirth?: string | null;
  birthOrder?: number | null;
  dateOfDeath?: string | null;
  isLiving: boolean;
  bloodGroup?: string | null;
  phone?: string | null;
  email?: string | null;
  currentLocation?: string | null;
  nativePlace?: string | null;
  occupation?: string | null;
  biography?: string | null;
  notes?: string | null;
  generation?: number | null;
  isAdopted: boolean;
  linkedUserId?: string | null;
  status: 'approved' | 'pending' | 'rejected';
  createdBy?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Relationship {
  id: string;
  familyId: string;
  memberAId: string;
  memberBId: string;
  type: RelationshipType;
  subtype: RelationshipSubtype;
  startDate?: string | null;
  endDate?: string | null;
  notes?: string | null;
  status: 'approved' | 'pending' | 'rejected';
  createdBy?: string | null;
  createdAt: string;
}

export type EventType =
  | 'birth'
  | 'marriage'
  | 'death'
  | 'migration'
  | 'achievement'
  | 'reunion'
  | 'historical'
  | 'custom';

export interface FamilyEvent {
  id: string;
  familyId: string;
  title: string;
  titleKn?: string | null;
  eventType: EventType;
  eventDate: string;
  generation?: number | null;
  location?: string | null;
  description?: string | null;
  descriptionKn?: string | null;
  photoUrl?: string | null;
  memberIds: string[];
  reminderEnabled: boolean;
  createdBy?: string | null;
  createdAt: string;
}

export interface FamilyAlbum {
  id: string;
  familyId: string;
  title: string;
  description?: string | null;
  branchId?: string | null;
  generation?: number | null;
  coverPhotoUrl?: string | null;
  createdBy?: string | null;
  createdAt: string;
}

export interface FamilyPhoto {
  id: string;
  familyId: string;
  albumId?: string | null;
  title: string;
  caption?: string | null;
  photoUrl: string;
  takenDate?: string | null;
  location?: string | null;
  branchId?: string | null;
  generation?: number | null;
  taggedMemberIds: string[];
  uploadedBy?: string | null;
  createdAt: string;
}

export interface VoiceStory {
  id: string;
  familyId: string;
  memberId: string;
  title: string;
  language: Language;
  audioUrl: string;
  durationSeconds?: number | null;
  recordedBy?: string | null;
  createdAt: string;
}

export interface Invitation {
  id: string;
  familyId: string;
  email: string;
  token: string;
  role: FamilyRole;
  linkedMemberId?: string | null;
  status: 'pending' | 'accepted' | 'revoked' | 'expired';
  invitedBy: string;
  expiresAt: string;
  createdAt: string;
}

export interface UserPermission {
  id: string;
  familyId: string;
  userId: string;
  userEmail?: string;
  userName?: string;
  role: FamilyRole;
  linkedMemberId?: string | null;
  createdAt: string;
}

export interface ActivityLog {
  id: string;
  familyId: string;
  userId?: string | null;
  userName: string;
  action: string;
  entityType: string;
  entityId?: string | null;
  details: Record<string, unknown>;
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  familyId: string;
  userId?: string | null;
  type: string;
  title: string;
  titleKn?: string | null;
  message: string;
  messageKn?: string | null;
  isRead: boolean;
  link?: string | null;
  createdAt: string;
}

export interface ShareLink {
  id: string;
  familyId: string;
  token: string;
  label: string;
  isPublic: boolean;
  allowExport: boolean;
  expiresAt?: string | null;
  createdBy: string;
  createdAt: string;
}

export interface PathStep {
  memberId: string;
  memberName: string;
  edgeLabelEn: string;
  edgeLabelKn: string;
  edgeType: 'self' | 'parent' | 'child' | 'spouse' | 'sibling';
}

export interface RelationshipResult {
  found: boolean;
  determined: boolean;
  fromMemberId: string;
  toMemberId: string;
  relationKey: string;
  labelEn: string;
  labelKn: string;
  explanationEn: string;
  explanationKn: string;
  generationDiff: number; // positive = target is older generation, negative = younger, 0 = same
  commonAncestors: Array<{ id: string; fullName: string; photoUrl?: string | null }>;
  path: PathStep[];
  pathMemberIds: string[];
  isDirectBlood: boolean;
  isInLaw: boolean;
  isAdoptiveOrStep: boolean;
  notes?: string;
}

export interface MissingInfoIssue {
  memberId: string;
  memberName: string;
  issueType: 'missing_father' | 'missing_mother' | 'missing_parents' | 'missing_dob' | 'missing_location' | 'unknown_gender';
  severity: 'high' | 'medium' | 'low';
  messageEn: string;
  messageKn: string;
}
