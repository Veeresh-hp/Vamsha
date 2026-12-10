import { Router } from 'express';
import { v4 as uuid } from 'uuid';
import { z } from 'zod';
import { getDb } from '../db/database.js';
import { seedDemoTreeForUser } from '../db/seedDemo.js';
import { requireAuth, requireFamilyRole, type AuthedRequest } from '../middleware/auth.js';
import { logActivity } from '../utils/audit.js';
import {
  mapActivityLog,
  mapBranch,
  mapEvent,
  mapFamily,
  mapMember,
  mapRelationship,
} from '../utils/mappers.js';
import { computeGenerations, detectMissingInformation } from '../../shared/relationshipEngine.js';

const router = Router();
router.use(requireAuth);

router.get('/', async (req: AuthedRequest, res, next) => {
  try {
    const db = await getDb();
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
      req.user!.id
    );

    res.json({
      families: rows.map((r) => ({
        ...mapFamily(r),
        role: r.role,
        linkedMemberId: r.linked_member_id || null,
        linkedMemberPhotoUrl: (r.linked_member_photo_url as string) || null,
        linkedMemberGender: (r.linked_member_gender as string) || 'unknown',
        linkedMemberName: (r.linked_member_name as string) || null,
      })),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req: AuthedRequest, res, next) => {
  try {
    const schema = z.object({
      name: z.string().min(2),
      surname: z.string().optional(),
      description: z.string().optional(),
      originVillage: z.string().optional(),
      defaultLang: z.enum(['en', 'kn']).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid family data' });
      return;
    }

    const db = await getDb();
    const familyId = uuid();
    const { name, surname, description, originVillage, defaultLang = 'en' } = parsed.data;

    await db.run(
      `INSERT INTO families (id, name, surname, description, origin_village, default_lang, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      familyId,
      name.trim(),
      surname?.trim() || null,
      description?.trim() || null,
      originVillage?.trim() || null,
      defaultLang,
      req.user!.id
    );

    const selfId = uuid();
    await db.run(
      `INSERT INTO family_members (id, family_id, full_name, gender, is_living, generation, linked_user_id, status, created_by)
       VALUES (?, ?, ?, 'unknown', 1, 1, ?, 'approved', ?)`,
      selfId,
      familyId,
      req.user!.fullName,
      req.user!.id,
      req.user!.id
    );

    await db.run(
      `INSERT INTO user_permissions (id, family_id, user_id, role, linked_member_id)
       VALUES (?, ?, ?, 'owner', ?)`,
      uuid(),
      familyId,
      req.user!.id,
      selfId
    );

    await logActivity({
      familyId,
      userId: req.user!.id,
      userName: req.user!.fullName,
      action: 'created_family',
      entityType: 'family',
      entityId: familyId,
      details: { name },
    });

    const row = (await db.get<Record<string, unknown>>('SELECT * FROM families WHERE id = ?', familyId))!;
    res.status(201).json({ family: { ...mapFamily(row), role: 'owner', linkedMemberId: selfId } });
  } catch (err) {
    next(err);
  }
});

router.get('/:familyId', requireFamilyRole('viewer'), async (req: AuthedRequest, res, next) => {
  try {
    const db = await getDb();
    const row = await db.get<Record<string, unknown>>('SELECT * FROM families WHERE id = ?', req.params.familyId);
    if (!row) {
      res.status(404).json({ error: 'Family not found' });
      return;
    }
    res.json({
      family: {
        ...mapFamily(row),
        role: req.familyRole,
        linkedMemberId: req.linkedMemberId,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.patch('/:familyId', requireFamilyRole('admin'), async (req: AuthedRequest, res, next) => {
  try {
    const schema = z.object({
      name: z.string().min(2).optional(),
      surname: z.string().nullable().optional(),
      description: z.string().nullable().optional(),
      originVillage: z.string().nullable().optional(),
      isPublic: z.boolean().optional(),
      defaultLang: z.enum(['en', 'kn']).optional(),
      customKinshipTerms: z.record(z.string()).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid family update payload' });
      return;
    }

    const db = await getDb();
    const existingRow = (await db.get<Record<string, unknown>>('SELECT * FROM families WHERE id = ?', req.params.familyId))!;
    const existing = mapFamily(existingRow);

    const nextTerms = parsed.data.customKinshipTerms
      ? { ...existing.customKinshipTerms, ...parsed.data.customKinshipTerms }
      : existing.customKinshipTerms;

    await db.run(
      `UPDATE families
       SET name = ?, surname = ?, description = ?, origin_village = ?, is_public = ?, default_lang = ?, custom_kinship_terms = ?
       WHERE id = ?`,
      parsed.data.name?.trim() || existing.name,
      (parsed.data.surname !== undefined ? parsed.data.surname : existing.surname) ?? null,
      (parsed.data.description !== undefined ? parsed.data.description : existing.description) ?? null,
      (parsed.data.originVillage !== undefined ? parsed.data.originVillage : existing.originVillage) ?? null,
      parsed.data.isPublic !== undefined ? (parsed.data.isPublic ? 1 : 0) : existing.isPublic ? 1 : 0,
      parsed.data.defaultLang || existing.defaultLang,
      JSON.stringify(nextTerms),
      req.params.familyId
    );

    await logActivity({
      familyId: req.params.familyId,
      userId: req.user!.id,
      userName: req.user!.fullName,
      action: 'updated_family_settings',
      entityType: 'family',
      entityId: req.params.familyId,
    });

    const updated = (await db.get<Record<string, unknown>>('SELECT * FROM families WHERE id = ?', req.params.familyId))!;
    res.json({ family: mapFamily(updated) });
  } catch (err) {
    next(err);
  }
});

router.delete('/:familyId', requireFamilyRole('owner'), async (req: AuthedRequest, res, next) => {
  try {
    const db = await getDb();
    await db.run('DELETE FROM families WHERE id = ?', req.params.familyId);
    res.json({ message: 'Family tree deleted' });
  } catch (err) {
    next(err);
  }
});

// Explicit demo-data seeding inside a new demo family (for testing)
router.post('/seed-demo/create', async (req: AuthedRequest, res, next) => {
  try {
    const familyId = await seedDemoTreeForUser(req.user!.id);
    const db = await getDb();
    const row = (await db.get<Record<string, unknown>>('SELECT * FROM families WHERE id = ?', familyId))!;
    const perm = (await db.get<{ role: string; linked_member_id: string | null }>(
      'SELECT role, linked_member_id FROM user_permissions WHERE family_id = ? AND user_id = ?',
      familyId,
      req.user!.id
    ))!;
    res.status(201).json({
      family: { ...mapFamily(row), role: perm.role, linkedMemberId: perm.linked_member_id },
    });
  } catch (err) {
    next(err);
  }
});

// Dashboard Summary
router.get('/:familyId/dashboard', requireFamilyRole('viewer'), async (req: AuthedRequest, res, next) => {
  try {
    const db = await getDb();
    const familyId = req.params.familyId;

    const [memberRows, relRows, activityRows, eventRows, branchCountRow, photoCountRow] = await Promise.all([
      db.all<Record<string, unknown>>(
        "SELECT * FROM family_members WHERE family_id = ? AND status != 'rejected' ORDER BY created_at DESC",
        familyId
      ),
      db.all<Record<string, unknown>>(
        "SELECT * FROM relationships WHERE family_id = ? AND status != 'rejected'",
        familyId
      ),
      db.all<Record<string, unknown>>(
        'SELECT * FROM activity_logs WHERE family_id = ? ORDER BY created_at DESC LIMIT 12',
        familyId
      ),
      db.all<Record<string, unknown>>('SELECT * FROM family_events WHERE family_id = ? ORDER BY event_date DESC', familyId),
      db.get<{ cnt: number | string }>('SELECT count(*) as cnt FROM family_branches WHERE family_id = ?', familyId),
      db.get<{ cnt: number | string }>('SELECT count(*) as cnt FROM family_photos WHERE family_id = ?', familyId),
    ]);

    const members = memberRows.map(mapMember);
    const relationships = relRows.map(mapRelationship);
    const gensMap = computeGenerations(members, relationships);
    const totalGenerations = new Set(gensMap.values()).size;

    const maleCount = members.filter((m) => m.gender === 'male').length;
    const femaleCount = members.filter((m) => m.gender === 'female').length;
    const livingCount = members.filter((m) => m.isLiving).length;
    const deceasedCount = members.filter((m) => !m.isLiving).length;

    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    const daysUntilAnnual = (dateStr?: string | null): { daysUntil: number; nextDate: string; years: number } | null => {
      if (!dateStr) return null;
      const match = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})/);
      if (!match) return null;
      const origYear = Number(match[1]);
      const month = Number(match[2]) - 1;
      const day = Number(match[3]);
      let target = new Date(now.getFullYear(), month, day);
      if (target < startOfToday) {
        target = new Date(now.getFullYear() + 1, month, day);
      }
      const diffDays = Math.round((target.getTime() - startOfToday.getTime()) / (1000 * 60 * 60 * 24));
      return {
        daysUntil: diffDays,
        nextDate: target.toISOString().slice(0, 10),
        years: target.getFullYear() - origYear,
      };
    };

    const upcomingBirthdays = members
      .filter((m) => m.isLiving && m.dateOfBirth)
      .map((m) => {
        const info = daysUntilAnnual(m.dateOfBirth);
        return info ? { memberId: m.id, fullName: m.fullName, photoUrl: m.photoUrl, dateOfBirth: m.dateOfBirth, ...info } : null;
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .filter((x) => x.daysUntil <= 90)
      .sort((a, b) => a.daysUntil - b.daysUntil)
      .slice(0, 8);

    const memberById = new Map(members.map((m) => [m.id, m]));
    const upcomingAnniversaries = relationships
      .filter((r) => r.type === 'spouse' && r.subtype === 'married' && r.startDate)
      .map((r) => {
        const info = daysUntilAnnual(r.startDate);
        const a = memberById.get(r.memberAId);
        const b = memberById.get(r.memberBId);
        if (!info || !a || !b) return null;
        return {
          relationshipId: r.id,
          coupleNames: `${a.fullName} & ${b.fullName}`,
          startDate: r.startDate,
          ...info,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .filter((x) => x.daysUntil <= 90)
      .sort((a, b) => a.daysUntil - b.daysUntil)
      .slice(0, 8);

    const missingInfo = detectMissingInformation(members, relationships);

    res.json({
      stats: {
        totalMembers: members.length,
        totalGenerations,
        maleCount,
        femaleCount,
        livingCount,
        deceasedCount,
        relationshipCount: relationships.length,
        eventCount: eventRows.length,
        branchCount: Number(branchCountRow?.cnt ?? 0),
        photoCount: Number(photoCountRow?.cnt ?? 0),
      },
      members,
      relationships,
      recentlyAdded: members.slice(0, 6),
      upcomingBirthdays,
      upcomingAnniversaries,
      recentActivities: activityRows.map(mapActivityLog),
      upcomingEvents: eventRows.map(mapEvent).slice(0, 5),
      missingInfoCount: missingInfo.length,
      missingInfoSample: missingInfo.slice(0, 5),
    });
  } catch (err) {
    next(err);
  }
});

// Family Branches CRUD
router.get('/:familyId/branches', requireFamilyRole('viewer'), async (req: AuthedRequest, res, next) => {
  try {
    const db = await getDb();
    const rows = await db.all<Record<string, unknown>>(
      'SELECT * FROM family_branches WHERE family_id = ? ORDER BY created_at ASC',
      req.params.familyId
    );
    res.json({ branches: rows.map(mapBranch) });
  } catch (err) {
    next(err);
  }
});

router.post('/:familyId/branches', requireFamilyRole('editor'), async (req: AuthedRequest, res, next) => {
  try {
    const schema = z.object({
      name: z.string().min(2),
      nameKn: z.string().optional(),
      description: z.string().optional(),
      color: z.string().optional(),
      rootMemberId: z.string().nullable().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Branch name is required' });
      return;
    }

    const db = await getDb();
    const id = uuid();
    await db.run(
      `INSERT INTO family_branches (id, family_id, name, name_kn, description, color, root_member_id)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      id,
      req.params.familyId,
      parsed.data.name.trim(),
      parsed.data.nameKn?.trim() || null,
      parsed.data.description?.trim() || null,
      parsed.data.color || '#4338ca',
      parsed.data.rootMemberId || null
    );

    await logActivity({
      familyId: req.params.familyId,
      userId: req.user!.id,
      userName: req.user!.fullName,
      action: 'created_branch',
      entityType: 'branch',
      entityId: id,
      details: { name: parsed.data.name },
    });

    const row = (await db.get<Record<string, unknown>>('SELECT * FROM family_branches WHERE id = ?', id))!;
    res.status(201).json({ branch: mapBranch(row) });
  } catch (err) {
    next(err);
  }
});

router.patch('/:familyId/branches/:branchId', requireFamilyRole('editor'), async (req: AuthedRequest, res, next) => {
  try {
    const db = await getDb();
    const existing = await db.get<Record<string, unknown>>(
      'SELECT * FROM family_branches WHERE id = ? AND family_id = ?',
      req.params.branchId,
      req.params.familyId
    );
    if (!existing) {
      res.status(404).json({ error: 'Branch not found' });
      return;
    }
    const cur = mapBranch(existing);
    await db.run(
      `UPDATE family_branches SET name = ?, name_kn = ?, description = ?, color = ?, root_member_id = ? WHERE id = ?`,
      req.body.name ?? cur.name,
      req.body.nameKn !== undefined ? req.body.nameKn : cur.nameKn,
      req.body.description !== undefined ? req.body.description : cur.description,
      req.body.color ?? cur.color,
      req.body.rootMemberId !== undefined ? req.body.rootMemberId : cur.rootMemberId,
      cur.id
    );
    const updated = (await db.get<Record<string, unknown>>('SELECT * FROM family_branches WHERE id = ?', cur.id))!;
    res.json({ branch: mapBranch(updated) });
  } catch (err) {
    next(err);
  }
});

router.delete('/:familyId/branches/:branchId', requireFamilyRole('admin'), async (req: AuthedRequest, res, next) => {
  try {
    const db = await getDb();
    await db.run('DELETE FROM family_branches WHERE id = ? AND family_id = ?', req.params.branchId, req.params.familyId);
    res.json({ message: 'Branch deleted' });
  } catch (err) {
    next(err);
  }
});

export default router;
