import type {
  ActivityLog,
  CustomKinshipTerms,
  Family,
  FamilyAlbum,
  FamilyBranch,
  FamilyEvent,
  FamilyMember,
  FamilyPhoto,
  FamilyRole,
  Invitation,
  NotificationItem,
  Relationship,
  ShareLink,
  User,
  UserPermission,
} from '../../shared/types.js';

function parseJson<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string') return (raw as T) ?? fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function mapUser(row: Record<string, unknown>): User {
  return {
    id: String(row.id),
    email: String(row.email),
    fullName: String(row.full_name),
    avatarUrl: row.avatar_url ? String(row.avatar_url) : null,
    preferredLang: (row.preferred_lang as 'en' | 'kn') || 'en',
    createdAt: String(row.created_at),
  };
}

export function mapFamily(row: Record<string, unknown>): Family {
  return {
    id: String(row.id),
    name: String(row.name),
    surname: row.surname ? String(row.surname) : null,
    description: row.description ? String(row.description) : null,
    originVillage: row.origin_village ? String(row.origin_village) : null,
    isPublic: Boolean(row.is_public),
    defaultLang: (row.default_lang as 'en' | 'kn') || 'en',
    customKinshipTerms: parseJson<CustomKinshipTerms>(row.custom_kinship_terms, {}),
    createdBy: String(row.created_by),
    createdAt: String(row.created_at),
  };
}

export function mapBranch(row: Record<string, unknown>): FamilyBranch {
  return {
    id: String(row.id),
    familyId: String(row.family_id),
    name: String(row.name),
    nameKn: row.name_kn ? String(row.name_kn) : null,
    description: row.description ? String(row.description) : null,
    color: String(row.color || '#4338ca'),
    rootMemberId: row.root_member_id ? String(row.root_member_id) : null,
    createdAt: String(row.created_at),
  };
}

export function mapMember(row: Record<string, unknown>): FamilyMember {
  return {
    id: String(row.id),
    familyId: String(row.family_id),
    branchId: row.branch_id ? String(row.branch_id) : null,
    fullName: String(row.full_name),
    nickname: row.nickname ? String(row.nickname) : null,
    gender: (row.gender as FamilyMember['gender']) || 'unknown',
    photoUrl: row.photo_url ? String(row.photo_url) : null,
    dateOfBirth: row.date_of_birth ? String(row.date_of_birth) : null,
    birthOrder: row.birth_order !== null && row.birth_order !== undefined ? Number(row.birth_order) : null,
    dateOfDeath: row.date_of_death ? String(row.date_of_death) : null,
    isLiving: Boolean(row.is_living),
    bloodGroup: row.blood_group ? String(row.blood_group) : null,
    phone: row.phone ? String(row.phone) : null,
    email: row.email ? String(row.email) : null,
    currentLocation: row.current_location ? String(row.current_location) : null,
    nativePlace: row.native_place ? String(row.native_place) : null,
    occupation: row.occupation ? String(row.occupation) : null,
    biography: row.biography ? String(row.biography) : null,
    notes: row.notes ? String(row.notes) : null,
    generation: row.generation !== null && row.generation !== undefined ? Number(row.generation) : null,
    isAdopted: Boolean(row.is_adopted),
    linkedUserId: row.linked_user_id ? String(row.linked_user_id) : null,
    status: (row.status as FamilyMember['status']) || 'approved',
    createdBy: row.created_by ? String(row.created_by) : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export function mapRelationship(row: Record<string, unknown>): Relationship {
  return {
    id: String(row.id),
    familyId: String(row.family_id),
    memberAId: String(row.member_a_id),
    memberBId: String(row.member_b_id),
    type: row.type as Relationship['type'],
    subtype: String(row.subtype) as Relationship['subtype'],
    startDate: row.start_date ? String(row.start_date) : null,
    endDate: row.end_date ? String(row.end_date) : null,
    notes: row.notes ? String(row.notes) : null,
    status: (row.status as Relationship['status']) || 'approved',
    createdBy: row.created_by ? String(row.created_by) : null,
    createdAt: String(row.created_at),
  };
}

export function mapEvent(row: Record<string, unknown>): FamilyEvent {
  return {
    id: String(row.id),
    familyId: String(row.family_id),
    title: String(row.title),
    titleKn: row.title_kn ? String(row.title_kn) : null,
    eventType: row.event_type as FamilyEvent['eventType'],
    eventDate: String(row.event_date),
    generation: row.generation !== null && row.generation !== undefined ? Number(row.generation) : null,
    location: row.location ? String(row.location) : null,
    description: row.description ? String(row.description) : null,
    descriptionKn: row.description_kn ? String(row.description_kn) : null,
    photoUrl: row.photo_url ? String(row.photo_url) : null,
    memberIds: parseJson<string[]>(row.member_ids, []),
    reminderEnabled: Boolean(row.reminder_enabled),
    createdBy: row.created_by ? String(row.created_by) : null,
    createdAt: String(row.created_at),
  };
}

export function mapAlbum(row: Record<string, unknown>): FamilyAlbum {
  return {
    id: String(row.id),
    familyId: String(row.family_id),
    title: String(row.title),
    description: row.description ? String(row.description) : null,
    branchId: row.branch_id ? String(row.branch_id) : null,
    generation: row.generation !== null && row.generation !== undefined ? Number(row.generation) : null,
    coverPhotoUrl: row.cover_photo_url ? String(row.cover_photo_url) : null,
    createdBy: row.created_by ? String(row.created_by) : null,
    createdAt: String(row.created_at),
  };
}

export function mapPhoto(row: Record<string, unknown>): FamilyPhoto {
  return {
    id: String(row.id),
    familyId: String(row.family_id),
    albumId: row.album_id ? String(row.album_id) : null,
    title: String(row.title),
    caption: row.caption ? String(row.caption) : null,
    photoUrl: String(row.photo_url),
    takenDate: row.taken_date ? String(row.taken_date) : null,
    location: row.location ? String(row.location) : null,
    branchId: row.branch_id ? String(row.branch_id) : null,
    generation: row.generation !== null && row.generation !== undefined ? Number(row.generation) : null,
    taggedMemberIds: parseJson<string[]>(row.tagged_member_ids, []),
    uploadedBy: row.uploaded_by ? String(row.uploaded_by) : null,
    createdAt: String(row.created_at),
  };
}

export function mapInvitation(row: Record<string, unknown>): Invitation {
  return {
    id: String(row.id),
    familyId: String(row.family_id),
    email: String(row.email),
    token: String(row.token),
    role: row.role as FamilyRole,
    linkedMemberId: row.linked_member_id ? String(row.linked_member_id) : null,
    status: row.status as Invitation['status'],
    invitedBy: String(row.invited_by),
    expiresAt: String(row.expires_at),
    createdAt: String(row.created_at),
  };
}

export function mapPermission(row: Record<string, unknown>): UserPermission {
  return {
    id: String(row.id),
    familyId: String(row.family_id),
    userId: String(row.user_id),
    userEmail: row.email ? String(row.email) : undefined,
    userName: row.full_name ? String(row.full_name) : undefined,
    role: row.role as FamilyRole,
    linkedMemberId: row.linked_member_id ? String(row.linked_member_id) : null,
    createdAt: String(row.created_at),
  };
}

export function mapActivityLog(row: Record<string, unknown>): ActivityLog {
  return {
    id: String(row.id),
    familyId: String(row.family_id),
    userId: row.user_id ? String(row.user_id) : null,
    userName: String(row.user_name),
    action: String(row.action),
    entityType: String(row.entity_type),
    entityId: row.entity_id ? String(row.entity_id) : null,
    details: parseJson<Record<string, unknown>>(row.details, {}),
    createdAt: String(row.created_at),
  };
}

export function mapNotification(row: Record<string, unknown>): NotificationItem {
  return {
    id: String(row.id),
    familyId: String(row.family_id),
    userId: row.user_id ? String(row.user_id) : null,
    type: String(row.type),
    title: String(row.title),
    titleKn: row.title_kn ? String(row.title_kn) : null,
    message: String(row.message),
    messageKn: row.message_kn ? String(row.message_kn) : null,
    isRead: Boolean(row.is_read),
    link: row.link ? String(row.link) : null,
    createdAt: String(row.created_at),
  };
}

export function mapShareLink(row: Record<string, unknown>): ShareLink {
  return {
    id: String(row.id),
    familyId: String(row.family_id),
    token: String(row.token),
    label: String(row.label),
    isPublic: Boolean(row.is_public),
    allowExport: Boolean(row.allow_export),
    expiresAt: row.expires_at ? String(row.expires_at) : null,
    createdBy: String(row.created_by),
    createdAt: String(row.created_at),
  };
}
