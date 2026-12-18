import bcrypt from 'bcryptjs';
import { v4 as uuid } from 'uuid';
import type { DbAdapter } from '../db/database.js';
import type { FamilyRole, Gender, User } from '../../shared/types.js';
import { mapFamily, mapUser } from './mappers.js';

export interface TrustedEmailConfig {
  email: string;
  defaultName: string;
  role: FamilyRole;
  matchTerms: string[];
}

const BUILTIN_TRUSTED_ACCOUNTS: TrustedEmailConfig[] = [
  {
    email: 'veereshhp2004@gmail.com',
    defaultName: 'Veeresh H P',
    role: 'owner',
    matchTerms: ['veeresh h p', 'veeresh'],
  },
  {
    email: 'veereshhp04@gmail.com',
    defaultName: 'Veeresh H P',
    role: 'editor',
    matchTerms: ['veeresh h p', 'veeresh'],
  },
  {
    email: 'suprithahp04@gmail.com',
    defaultName: 'Supritha H P',
    role: 'editor',
    matchTerms: ['supritha h p', 'supritha'],
  },
];

function getTrustedAccounts(): TrustedEmailConfig[] {
  const extraRaw = process.env.AUTO_SIGNIN_EMAILS || '';
  const extraEmails = extraRaw
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

  const byEmail = new Map<string, TrustedEmailConfig>();
  for (const cfg of BUILTIN_TRUSTED_ACCOUNTS) {
    byEmail.set(cfg.email.toLowerCase(), cfg);
  }
  for (const email of extraEmails) {
    if (!byEmail.has(email)) {
      const localPart = email.split('@')[0] || 'Family Member';
      byEmail.set(email, {
        email,
        defaultName: localPart,
        role: 'editor',
        matchTerms: [localPart],
      });
    }
  }
  return Array.from(byEmail.values());
}

export function getTrustedConfig(email: string): TrustedEmailConfig | undefined {
  const normalized = email.trim().toLowerCase();
  return getTrustedAccounts().find((a) => a.email === normalized);
}

export function isTrustedAutoEmail(email: string): boolean {
  return Boolean(getTrustedConfig(email));
}

export function isSuperAdminEmail(email: string): boolean {
  return email.trim().toLowerCase() === 'veereshhp2004@gmail.com';
}

export function getTrustedEmailsList(): Array<{ email: string; name: string; role: FamilyRole }> {
  return getTrustedAccounts().map((a) => ({
    email: a.email,
    name: a.defaultName,
    role: a.role,
  }));
}

export async function getFamiliesForUser(db: DbAdapter, userId: string) {
  const rows = await db.all<Record<string, unknown>>(
    `SELECT f.*, up.role, up.linked_member_id,
            lm.photo_url AS linked_member_photo_url,
            lm.gender AS linked_member_gender,
            lm.full_name AS linked_member_name
     FROM families f
     JOIN user_permissions up ON up.family_id = f.id
     LEFT JOIN family_members lm ON lm.id = up.linked_member_id
     WHERE up.user_id = ?
     ORDER BY f.created_at DESC`,
    userId
  );

  return rows.map((r) => ({
    ...mapFamily(r),
    role: r.role as FamilyRole,
    linkedMemberId: (r.linked_member_id as string) || null,
    linkedMemberPhotoUrl: (r.linked_member_photo_url as string) || null,
    linkedMemberGender: ((r.linked_member_gender as string) || 'unknown') as Gender,
    linkedMemberName: (r.linked_member_name as string) || null,
  }));
}

async function findMatchingMemberId(
  db: DbAdapter,
  familyId: string,
  terms: string[]
): Promise<{ id: string; fullName: string; photoUrl: string | null } | null> {
  const members = await db.all<{ id: string; full_name: string; photo_url: string | null }>(
    "SELECT id, full_name, photo_url FROM family_members WHERE family_id = ? AND status != 'rejected'",
    familyId
  );

  for (const term of terms) {
    const t = term.toLowerCase();
    const exact = members.find((m) => m.full_name.trim().toLowerCase() === t);
    if (exact) return { id: exact.id, fullName: exact.full_name, photoUrl: exact.photo_url };
  }
  for (const term of terms) {
    const t = term.toLowerCase();
    const partial = members.find((m) => m.full_name.trim().toLowerCase().includes(t));
    if (partial) return { id: partial.id, fullName: partial.full_name, photoUrl: partial.photo_url };
  }
  return null;
}

export async function provisionAndLoadTrustedUser(
  db: DbAdapter,
  emailRaw: string
): Promise<{ user: User; defaultFamilyId?: string; families: Awaited<ReturnType<typeof getFamiliesForUser>> }> {
  const cfg = getTrustedConfig(emailRaw);
  if (!cfg) {
    throw new Error('This email is not configured for automatic sign-in.');
  }

  let userRow = await db.get<Record<string, unknown>>(
    'SELECT * FROM users WHERE LOWER(email) = LOWER(?)',
    cfg.email
  );

  if (!userRow) {
    const userId = uuid();
    const passwordHash = await bcrypt.hash(uuid(), 10);
    await db.run(
      `INSERT INTO users (id, email, password_hash, full_name, preferred_lang)
       VALUES (?, ?, ?, ?, 'en')`,
      userId,
      cfg.email,
      passwordHash,
      cfg.defaultName
    );
    userRow = (await db.get<Record<string, unknown>>('SELECT * FROM users WHERE id = ?', userId))!;
  }

  const user = mapUser(userRow);

  // Locate primary non-demo families ordered by member count (most populated genuine family tree first)
  const candidateFamilies = await db.all<{ id: string; name: string; member_count: number | string }>(
    `SELECT f.id, f.name, COUNT(fm.id) AS member_count
     FROM families f
     LEFT JOIN family_members fm ON fm.family_id = f.id
     WHERE LOWER(f.name) NOT LIKE '%sample demo%'
     GROUP BY f.id, f.name, f.created_at
     ORDER BY COUNT(fm.id) DESC, f.created_at ASC`
  );

  let targetFamilyId: string | undefined = candidateFamilies[0]?.id;

  if (!targetFamilyId) {
    targetFamilyId = uuid();
    await db.run(
      `INSERT INTO families (id, name, origin_village, default_lang, created_by)
       VALUES (?, ?, NULL, 'en', ?)`,
      targetFamilyId,
      'Vamsha Family Tree',
      user.id
    );
    await db.run(
      `INSERT INTO user_permissions (id, family_id, user_id, role, linked_member_id)
       VALUES (?, ?, ?, ?, NULL)`,
      uuid(),
      targetFamilyId,
      user.id,
      cfg.role
    );
  } else {
    // Ensure primary admin (veereshhp2004@gmail.com) has owner/admin role across all genuine trees;
    // other trusted emails get access to the primary family tree
    const familiesToGrant = isSuperAdminEmail(cfg.email)
      ? candidateFamilies.map((f) => f.id)
      : [targetFamilyId];

    for (const famId of familiesToGrant) {
      const existingPerm = await db.get<{ id: string; role: string; linked_member_id: string | null }>(
        'SELECT id, role, linked_member_id FROM user_permissions WHERE family_id = ? AND user_id = ?',
        famId,
        user.id
      );

      let linkedMemberId = existingPerm?.linked_member_id || null;
      let matchedPhotoUrl: string | null = null;
      if (!linkedMemberId) {
        const match = await findMatchingMemberId(db, famId, cfg.matchTerms);
        if (match) {
          linkedMemberId = match.id;
          matchedPhotoUrl = match.photoUrl;
        }
      }

      if (!existingPerm) {
        await db.run(
          `INSERT INTO user_permissions (id, family_id, user_id, role, linked_member_id)
           VALUES (?, ?, ?, ?, ?)`,
          uuid(),
          famId,
          user.id,
          cfg.role,
          linkedMemberId
        );
      } else {
        if (isSuperAdminEmail(cfg.email) && existingPerm.role !== 'owner') {
          await db.run("UPDATE user_permissions SET role = 'owner' WHERE id = ?", existingPerm.id);
        }
        if (!existingPerm.linked_member_id && linkedMemberId) {
          await db.run('UPDATE user_permissions SET linked_member_id = ? WHERE id = ?', linkedMemberId, existingPerm.id);
        }
      }

      if (matchedPhotoUrl && !user.avatarUrl) {
        await db.run('UPDATE users SET avatar_url = ? WHERE id = ?', matchedPhotoUrl, user.id);
        user.avatarUrl = matchedPhotoUrl;
      }
    }
  }

  const families = await getFamiliesForUser(db, user.id);
  const resolvedDefault = families.find((f) => f.id === targetFamilyId)?.id || families[0]?.id;
  return { user, defaultFamilyId: resolvedDefault, families };
}
