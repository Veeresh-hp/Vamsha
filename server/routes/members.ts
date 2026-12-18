import { Router } from 'express';
import { v4 as uuid } from 'uuid';
import { z } from 'zod';
import { getDb } from '../db/database.js';
import { requireAuth, requireFamilyRole, type AuthedRequest } from '../middleware/auth.js';
import { logActivity } from '../utils/audit.js';
import { mapFamily, mapMember, mapRelationship } from '../utils/mappers.js';
import { insertRelationshipSafe } from '../utils/relationshipHelpers.js';
import {
  calculateRelationship,
  computeGenerations,
  detectMissingInformation,
} from '../../shared/relationshipEngine.js';

const router = Router();
router.use(requireAuth);

const memberPayloadSchema = z.object({
  fullName: z.string().min(1, 'Full name is required'),
  nickname: z.string().nullable().optional(),
  gender: z.enum(['male', 'female', 'other', 'unknown']).default('unknown'),
  photoUrl: z.string().nullable().optional(),
  dateOfBirth: z.string().nullable().optional(),
  birthOrder: z.number().int().nullable().optional(),
  dateOfDeath: z.string().nullable().optional(),
  isLiving: z.boolean().default(true),
  bloodGroup: z.string().nullable().optional(),
  phone: z.string().nullable().optional(),
  email: z.string().nullable().optional(),
  currentLocation: z.string().nullable().optional(),
  nativePlace: z.string().nullable().optional(),
  occupation: z.string().nullable().optional(),
  biography: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
  branchId: z.string().nullable().optional(),
  generation: z.number().int().nullable().optional(),
  isAdopted: z.boolean().default(false),
  fatherId: z.string().nullable().optional(),
  fatherSubtype: z.enum(['biological', 'adoptive', 'step', 'guardian']).optional(),
  motherId: z.string().nullable().optional(),
  motherSubtype: z.enum(['biological', 'adoptive', 'step', 'guardian']).optional(),
  spouseId: z.string().nullable().optional(),
  spouseSubtype: z.enum(['married', 'divorced', 'widowed', 'separated', 'partner']).optional(),
  marriageDate: z.string().nullable().optional(),
  siblingIds: z.array(z.string()).optional(),
  childIds: z.array(z.string()).optional(),
  submitForApproval: z.boolean().optional(),
});

router.get('/:familyId/members', requireFamilyRole('viewer'), async (req: AuthedRequest, res, next) => {
  try {
    const db = await getDb();
    const familyId = req.params.familyId;
    const search = String(req.query.q || '').trim().toLowerCase();
    const branchId = String(req.query.branchId || '').trim();

    const [memberRows, relRows] = await Promise.all([
      db.all<Record<string, unknown>>(
        "SELECT * FROM family_members WHERE family_id = ? AND status != 'rejected' ORDER BY full_name ASC",
        familyId
      ),
      db.all<Record<string, unknown>>(
        "SELECT * FROM relationships WHERE family_id = ? AND status != 'rejected'",
        familyId
      ),
    ]);

    const allMembers = memberRows.map(mapMember);
    const relationships = relRows.map(mapRelationship);
    const gens = computeGenerations(allMembers, relationships);

    let members = allMembers.map((m) => ({
      ...m,
      computedGeneration: gens.get(m.id) ?? m.generation ?? 1,
    }));

    if (branchId) {
      members = members.filter((m) => m.branchId === branchId);
    }
    if (search) {
      members = members.filter(
        (m) =>
          m.fullName.toLowerCase().includes(search) ||
          (m.nickname && m.nickname.toLowerCase().includes(search)) ||
          (m.currentLocation && m.currentLocation.toLowerCase().includes(search)) ||
          (m.nativePlace && m.nativePlace.toLowerCase().includes(search))
      );
    }

    res.json({ members, relationships });
  } catch (err) {
    next(err);
  }
});

router.get('/:familyId/members/missing-info', requireFamilyRole('viewer'), async (req: AuthedRequest, res, next) => {
  try {
    const db = await getDb();
    const [memberRows, relRows] = await Promise.all([
      db.all<Record<string, unknown>>(
        "SELECT * FROM family_members WHERE family_id = ? AND status != 'rejected'",
        req.params.familyId
      ),
      db.all<Record<string, unknown>>(
        "SELECT * FROM relationships WHERE family_id = ? AND status != 'rejected'",
        req.params.familyId
      ),
    ]);

    const issues = detectMissingInformation(memberRows.map(mapMember), relRows.map(mapRelationship));
    res.json({ issues });
  } catch (err) {
    next(err);
  }
});

router.get('/:familyId/members/:memberId', requireFamilyRole('viewer'), async (req: AuthedRequest, res, next) => {
  try {
    const db = await getDb();
    const { familyId, memberId } = req.params;

    const [memberRows, relRows, familyRow] = await Promise.all([
      db.all<Record<string, unknown>>(
        "SELECT * FROM family_members WHERE family_id = ? AND status != 'rejected'",
        familyId
      ),
      db.all<Record<string, unknown>>(
        "SELECT * FROM relationships WHERE family_id = ? AND status != 'rejected'",
        familyId
      ),
      db.get<Record<string, unknown>>('SELECT * FROM families WHERE id = ?', familyId),
    ]);

    const members = memberRows.map(mapMember);
    const relationships = relRows.map(mapRelationship);
    const target = members.find((m) => m.id === memberId);

    if (!target || !familyRow) {
      res.status(404).json({ error: 'Family member not found' });
      return;
    }

    const family = mapFamily(familyRow);
    const gens = computeGenerations(members, relationships);
    const byId = new Map(members.map((m) => [m.id, m]));

    const parents: Array<{ member: typeof target; relationshipId: string; subtype: string }> = [];
    const children: Array<{ member: typeof target; relationshipId: string; subtype: string }> = [];
    const spouses: Array<{ member: typeof target; relationshipId: string; subtype: string; startDate?: string | null }> = [];
    const siblingMap = new Map<string, { member: typeof target; relationshipId?: string; subtype: string }>();

    for (const r of relationships) {
      if (r.type === 'parent_child') {
        if (r.memberBId === memberId && byId.has(r.memberAId)) {
          parents.push({ member: byId.get(r.memberAId)!, relationshipId: r.id, subtype: r.subtype });
        } else if (r.memberAId === memberId && byId.has(r.memberBId)) {
          children.push({ member: byId.get(r.memberBId)!, relationshipId: r.id, subtype: r.subtype });
        }
      } else if (r.type === 'spouse') {
        if (r.memberAId === memberId && byId.has(r.memberBId)) {
          spouses.push({ member: byId.get(r.memberBId)!, relationshipId: r.id, subtype: r.subtype, startDate: r.startDate });
        } else if (r.memberBId === memberId && byId.has(r.memberAId)) {
          spouses.push({ member: byId.get(r.memberAId)!, relationshipId: r.id, subtype: r.subtype, startDate: r.startDate });
        }
      } else if (r.type === 'sibling') {
        const otherId = r.memberAId === memberId ? r.memberBId : r.memberBId === memberId ? r.memberAId : null;
        if (otherId && byId.has(otherId)) {
          siblingMap.set(otherId, { member: byId.get(otherId)!, relationshipId: r.id, subtype: r.subtype });
        }
      }
    }

    for (const p of parents) {
      for (const r of relationships) {
        if (r.type === 'parent_child' && r.memberAId === p.member.id && r.memberBId !== memberId && byId.has(r.memberBId)) {
          if (!siblingMap.has(r.memberBId)) {
            siblingMap.set(r.memberBId, { member: byId.get(r.memberBId)!, subtype: 'full' });
          }
        }
      }
    }

    let relationshipToViewer = null;
    if (req.linkedMemberId && byId.has(req.linkedMemberId)) {
      relationshipToViewer = calculateRelationship(
        req.linkedMemberId,
        memberId,
        members,
        relationships,
        family.customKinshipTerms
      );
    }

    res.json({
      member: { ...target, computedGeneration: gens.get(target.id) ?? target.generation ?? 1 },
      parents,
      children,
      spouses,
      siblings: Array.from(siblingMap.values()),
      relationshipToViewer,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/:familyId/members', requireFamilyRole('editor'), async (req: AuthedRequest, res, next) => {
  try {
    const parsed = memberPayloadSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid member data' });
      return;
    }

    const db = await getDb();
    const familyId = req.params.familyId;
    const data = parsed.data;
    const memberId = uuid();
    const isLiving = data.dateOfDeath ? false : data.isLiving;

    let requireApproval = false;
    if (req.familyRole === 'editor') {
      const famRow = await db.get<Record<string, unknown>>('SELECT * FROM families WHERE id = ?', familyId);
      const fam = famRow ? mapFamily(famRow) : null;
      requireApproval = Boolean(data.submitForApproval || fam?.customKinshipTerms?.requireApproval === 'true');
    }
    const status = requireApproval ? 'pending' : 'approved';

    await db.run(
      `INSERT INTO family_members (
        id, family_id, branch_id, full_name, nickname, gender, photo_url, date_of_birth, birth_order,
        date_of_death, is_living, blood_group, phone, email, current_location, native_place,
        occupation, biography, notes, generation, is_adopted, status, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      memberId,
      familyId,
      data.branchId || null,
      data.fullName.trim(),
      data.nickname?.trim() || null,
      data.gender,
      data.photoUrl || null,
      data.dateOfBirth || null,
      data.birthOrder ?? null,
      data.dateOfDeath || null,
      isLiving ? 1 : 0,
      data.bloodGroup || null,
      data.phone || null,
      data.email || null,
      data.currentLocation || null,
      data.nativePlace || null,
      data.occupation || null,
      data.biography || null,
      data.notes || null,
      data.generation ?? null,
      data.isAdopted ? 1 : 0,
      status,
      req.user!.id
    );

    const userPerm = await db.get<{ id: string; linked_member_id: string | null }>(
      'SELECT id, linked_member_id FROM user_permissions WHERE family_id = ? AND user_id = ?',
      familyId,
      req.user!.id
    );
    if (userPerm && !userPerm.linked_member_id) {
      await db.run('UPDATE user_permissions SET linked_member_id = ? WHERE id = ?', memberId, userPerm.id);
      await db.run('UPDATE family_members SET linked_user_id = ? WHERE id = ?', req.user!.id, memberId);
      await db.run(
        "UPDATE users SET full_name = ?, avatar_url = COALESCE(?, avatar_url) WHERE id = ? AND email = 'family@vamsha.local' AND full_name = 'My Family'",
        data.fullName.trim(),
        data.photoUrl || null,
        req.user!.id
      );
      if (data.photoUrl) {
        await db.run('UPDATE users SET avatar_url = ? WHERE id = ?', data.photoUrl, req.user!.id);
      }
    }

    const createdLinks: string[] = [];
    if (data.fatherId) {
      const r = await insertRelationshipSafe({
        familyId,
        memberAId: data.fatherId,
        memberBId: memberId,
        type: 'parent_child',
        subtype: data.fatherSubtype || (data.isAdopted ? 'adoptive' : 'biological'),
        createdBy: req.user!.id,
      });
      if (r.ok) createdLinks.push('father');
    }
    if (data.motherId) {
      const r = await insertRelationshipSafe({
        familyId,
        memberAId: data.motherId,
        memberBId: memberId,
        type: 'parent_child',
        subtype: data.motherSubtype || (data.isAdopted ? 'adoptive' : 'biological'),
        createdBy: req.user!.id,
      });
      if (r.ok) createdLinks.push('mother');
    }
    if (data.spouseId) {
      const r = await insertRelationshipSafe({
        familyId,
        memberAId: memberId,
        memberBId: data.spouseId,
        type: 'spouse',
        subtype: data.spouseSubtype || 'married',
        startDate: data.marriageDate || null,
        createdBy: req.user!.id,
      });
      if (r.ok) createdLinks.push('spouse');
    }
    for (const sibId of data.siblingIds || []) {
      await insertRelationshipSafe({
        familyId,
        memberAId: memberId,
        memberBId: sibId,
        type: 'sibling',
        subtype: 'full',
        createdBy: req.user!.id,
      });
    }
    for (const childId of data.childIds || []) {
      await insertRelationshipSafe({
        familyId,
        memberAId: memberId,
        memberBId: childId,
        type: 'parent_child',
        subtype: 'biological',
        createdBy: req.user!.id,
      });
    }

    await logActivity({
      familyId,
      userId: req.user!.id,
      userName: req.user!.fullName,
      action: status === 'pending' ? 'proposed_member' : 'added_member',
      entityType: 'member',
      entityId: memberId,
      details: { fullName: data.fullName, links: createdLinks, status },
    });

    if (status === 'pending') {
      await db.run(
        `INSERT INTO notifications (id, family_id, user_id, type, title, title_kn, message, message_kn, link)
         VALUES (?, ?, NULL, 'pending_approval', ?, ?, ?, ?, '/admin')`,
        uuid(),
        familyId,
        'Pending Member Approval',
        'ಸದಸ್ಯರ ಅನುಮೋದನೆ ಬಾಕಿ ಇದೆ',
        `${req.user!.fullName} proposed adding ${data.fullName.trim()} to the family tree.`,
        `${req.user!.fullName} ಅವರು ${data.fullName.trim()} ಅವರನ್ನು ಸೇರಿಸಲು ವಿನಂತಿಸಿದ್ದಾರೆ.`
      );
    }

    const row = (await db.get<Record<string, unknown>>('SELECT * FROM family_members WHERE id = ?', memberId))!;
    res.status(201).json({ member: mapMember(row), pendingApproval: status === 'pending' });
  } catch (err) {
    next(err);
  }
});

router.patch('/:familyId/members/:memberId', requireFamilyRole('editor'), async (req: AuthedRequest, res, next) => {
  try {
    const parsed = memberPayloadSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid member update' });
      return;
    }

    const db = await getDb();
    const { familyId, memberId } = req.params;
    const row = await db.get<Record<string, unknown>>(
      'SELECT * FROM family_members WHERE id = ? AND family_id = ?',
      memberId,
      familyId
    );

    if (!row) {
      res.status(404).json({ error: 'Family member not found' });
      return;
    }

    const cur = mapMember(row);
    const d = parsed.data;
    const nextDeath = d.dateOfDeath !== undefined ? d.dateOfDeath : cur.dateOfDeath;
    const nextLiving = nextDeath ? false : d.isLiving !== undefined ? d.isLiving : cur.isLiving;

    await db.run(
      `UPDATE family_members SET
        branch_id = ?, full_name = ?, nickname = ?, gender = ?, photo_url = ?,
        date_of_birth = ?, birth_order = ?, date_of_death = ?, is_living = ?,
        blood_group = ?, phone = ?, email = ?, current_location = ?, native_place = ?,
        occupation = ?, biography = ?, notes = ?, generation = ?, is_adopted = ?,
        updated_at = ?
       WHERE id = ? AND family_id = ?`,
      d.branchId !== undefined ? d.branchId : cur.branchId ?? null,
      d.fullName ? d.fullName.trim() : cur.fullName,
      d.nickname !== undefined ? d.nickname : cur.nickname ?? null,
      d.gender ?? cur.gender,
      d.photoUrl !== undefined ? d.photoUrl : cur.photoUrl ?? null,
      d.dateOfBirth !== undefined ? d.dateOfBirth : cur.dateOfBirth ?? null,
      d.birthOrder !== undefined ? d.birthOrder : cur.birthOrder ?? null,
      nextDeath ?? null,
      nextLiving ? 1 : 0,
      d.bloodGroup !== undefined ? d.bloodGroup : cur.bloodGroup ?? null,
      d.phone !== undefined ? d.phone : cur.phone ?? null,
      d.email !== undefined ? d.email : cur.email ?? null,
      d.currentLocation !== undefined ? d.currentLocation : cur.currentLocation ?? null,
      d.nativePlace !== undefined ? d.nativePlace : cur.nativePlace ?? null,
      d.occupation !== undefined ? d.occupation : cur.occupation ?? null,
      d.biography !== undefined ? d.biography : cur.biography ?? null,
      d.notes !== undefined ? d.notes : cur.notes ?? null,
      d.generation !== undefined ? d.generation : cur.generation ?? null,
      d.isAdopted !== undefined ? (d.isAdopted ? 1 : 0) : cur.isAdopted ? 1 : 0,
      new Date().toISOString(),
      memberId,
      familyId
    );

    if (d.fatherId) {
      await insertRelationshipSafe({
        familyId,
        memberAId: d.fatherId,
        memberBId: memberId,
        type: 'parent_child',
        subtype: d.fatherSubtype || 'biological',
        createdBy: req.user!.id,
      });
    }
    if (d.motherId) {
      await insertRelationshipSafe({
        familyId,
        memberAId: d.motherId,
        memberBId: memberId,
        type: 'parent_child',
        subtype: d.motherSubtype || 'biological',
        createdBy: req.user!.id,
      });
    }
    if (d.spouseId) {
      const spouseRes = await insertRelationshipSafe({
        familyId,
        memberAId: memberId,
        memberBId: d.spouseId,
        type: 'spouse',
        subtype: d.spouseSubtype || 'married',
        startDate: d.marriageDate || null,
        createdBy: req.user!.id,
      });
      if (spouseRes.duplicate && spouseRes.id && d.marriageDate !== undefined) {
        await db.run(
          'UPDATE relationships SET start_date = ? WHERE id = ?',
          d.marriageDate || null,
          spouseRes.id
        );
      }
    }

    // Keep linked user's avatar_url in sync when updating their linked profile portrait
    if (d.photoUrl !== undefined) {
      const linkedPerm = await db.get<{ user_id: string }>(
        'SELECT user_id FROM user_permissions WHERE family_id = ? AND linked_member_id = ?',
        familyId,
        memberId
      );
      const targetUserId = linkedPerm?.user_id || cur.linkedUserId;
      if (targetUserId) {
        await db.run('UPDATE users SET avatar_url = ? WHERE id = ?', d.photoUrl || null, targetUserId);
      }
    }

    await logActivity({
      familyId,
      userId: req.user!.id,
      userName: req.user!.fullName,
      action: 'updated_member',
      entityType: 'member',
      entityId: memberId,
      details: { fullName: d.fullName || cur.fullName },
    });

    const updated = (await db.get<Record<string, unknown>>('SELECT * FROM family_members WHERE id = ?', memberId))!;
    res.json({ member: mapMember(updated) });
  } catch (err) {
    next(err);
  }
});

router.get('/:familyId/members/:memberId/impact', requireFamilyRole('viewer'), async (req: AuthedRequest, res, next) => {
  try {
    const db = await getDb();
    const { familyId, memberId } = req.params;
    const relCount = await db.get<{ cnt: number | string }>(
      'SELECT count(*) as cnt FROM relationships WHERE family_id = ? AND (member_a_id = ? OR member_b_id = ?)',
      familyId,
      memberId,
      memberId
    );
    res.json({ relationshipCount: Number(relCount?.cnt ?? 0) });
  } catch (err) {
    next(err);
  }
});

router.delete('/:familyId/members/:memberId', requireFamilyRole('editor'), async (req: AuthedRequest, res, next) => {
  try {
    const db = await getDb();
    const { familyId, memberId } = req.params;
    const row = await db.get<{ full_name: string }>(
      'SELECT full_name FROM family_members WHERE id = ? AND family_id = ?',
      memberId,
      familyId
    );
    if (!row) {
      res.status(404).json({ error: 'Member not found' });
      return;
    }

    await db.run('DELETE FROM family_members WHERE id = ? AND family_id = ?', memberId, familyId);

    await logActivity({
      familyId,
      userId: req.user!.id,
      userName: req.user!.fullName,
      action: 'deleted_member',
      entityType: 'member',
      entityId: memberId,
      details: { fullName: row.full_name },
    });

    res.json({ message: 'Member deleted' });
  } catch (err) {
    next(err);
  }
});

router.post('/:familyId/members/bulk-import', requireFamilyRole('editor'), async (req: AuthedRequest, res, next) => {
  try {
    const rowSchema = z.object({
      fullName: z.string().min(1),
      gender: z.enum(['male', 'female', 'other', 'unknown']).optional().default('unknown'),
      dateOfBirth: z.string().nullable().optional(),
      dateOfDeath: z.string().nullable().optional(),
      currentLocation: z.string().nullable().optional(),
      nativePlace: z.string().nullable().optional(),
      occupation: z.string().nullable().optional(),
      bloodGroup: z.string().nullable().optional(),
      phone: z.string().nullable().optional(),
      email: z.string().nullable().optional(),
      generation: z.number().int().nullable().optional(),
      fatherName: z.string().nullable().optional(),
      motherName: z.string().nullable().optional(),
      spouseName: z.string().nullable().optional(),
    });
    const parsed = z.object({ rows: z.array(rowSchema).min(1).max(300) }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid CSV rows payload' });
      return;
    }

    const db = await getDb();
    const familyId = req.params.familyId;
    const existingRows = await db.all<Record<string, unknown>>(
      "SELECT * FROM family_members WHERE family_id = ? AND status != 'rejected'",
      familyId
    );
    const idByName = new Map<string, string>();
    for (const r of existingRows) {
      idByName.set(String(r.full_name).trim().toLowerCase(), String(r.id));
    }

    let importedCount = 0;
    const pendingRelations: Array<{ memberId: string; fatherName?: string | null; motherName?: string | null; spouseName?: string | null }> = [];

    for (const item of parsed.data.rows) {
      const cleanName = item.fullName.trim();
      const key = cleanName.toLowerCase();
      let memberId = idByName.get(key);
      if (!memberId) {
        memberId = uuid();
        const isLiving = item.dateOfDeath ? 0 : 1;
        await db.run(
          `INSERT INTO family_members (
            id, family_id, full_name, gender, date_of_birth, date_of_death, is_living,
            blood_group, phone, email, current_location, native_place, occupation, generation, status, created_by
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'approved', ?)`,
          memberId,
          familyId,
          cleanName,
          item.gender || 'unknown',
          item.dateOfBirth || null,
          item.dateOfDeath || null,
          isLiving,
          item.bloodGroup || null,
          item.phone || null,
          item.email || null,
          item.currentLocation || null,
          item.nativePlace || null,
          item.occupation || null,
          item.generation ?? null,
          req.user!.id
        );
        idByName.set(key, memberId);
        importedCount += 1;
      }
      pendingRelations.push({
        memberId,
        fatherName: item.fatherName,
        motherName: item.motherName,
        spouseName: item.spouseName,
      });
    }

    let linkedCount = 0;
    for (const pr of pendingRelations) {
      const fId = pr.fatherName ? idByName.get(pr.fatherName.trim().toLowerCase()) : undefined;
      if (fId && fId !== pr.memberId) {
        const resLink = await insertRelationshipSafe({
          familyId,
          memberAId: fId,
          memberBId: pr.memberId,
          type: 'parent_child',
          subtype: 'biological',
          createdBy: req.user!.id,
        });
        if (resLink.ok && !resLink.duplicate) linkedCount += 1;
      }
      const mId = pr.motherName ? idByName.get(pr.motherName.trim().toLowerCase()) : undefined;
      if (mId && mId !== pr.memberId) {
        const resLink = await insertRelationshipSafe({
          familyId,
          memberAId: mId,
          memberBId: pr.memberId,
          type: 'parent_child',
          subtype: 'biological',
          createdBy: req.user!.id,
        });
        if (resLink.ok && !resLink.duplicate) linkedCount += 1;
      }
      const sId = pr.spouseName ? idByName.get(pr.spouseName.trim().toLowerCase()) : undefined;
      if (sId && sId !== pr.memberId) {
        const resLink = await insertRelationshipSafe({
          familyId,
          memberAId: pr.memberId,
          memberBId: sId,
          type: 'spouse',
          subtype: 'married',
          createdBy: req.user!.id,
        });
        if (resLink.ok && !resLink.duplicate) linkedCount += 1;
      }
    }

    await logActivity({
      familyId,
      userId: req.user!.id,
      userName: req.user!.fullName,
      action: 'bulk_imported_members',
      entityType: 'member',
      details: { importedCount, linkedCount },
    });

    res.status(201).json({ importedCount, linkedCount });
  } catch (err) {
    next(err);
  }
});

export default router;
