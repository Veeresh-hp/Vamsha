import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../db/database.js';
import { requireAuth, requireFamilyRole, type AuthedRequest } from '../middleware/auth.js';
import { logActivity } from '../utils/audit.js';
import { mapBranch, mapEvent, mapFamily, mapMember, mapRelationship } from '../utils/mappers.js';
import { insertRelationshipSafe } from '../utils/relationshipHelpers.js';
import {
  answerFamilyQuestion,
  calculateRelationship,
  findCommonAncestors,
  getAllRelationshipsFrom,
} from '../../shared/relationshipEngine.js';

const router = Router();
router.use(requireAuth);

async function loadFamilyGraphData(familyId: string) {
  const db = await getDb();
  const [familyRow, memberRows, relRows] = await Promise.all([
    db.get<Record<string, unknown>>('SELECT * FROM families WHERE id = ?', familyId),
    db.all<Record<string, unknown>>(
      "SELECT * FROM family_members WHERE family_id = ? AND status != 'rejected'",
      familyId
    ),
    db.all<Record<string, unknown>>(
      "SELECT * FROM relationships WHERE family_id = ? AND status != 'rejected'",
      familyId
    ),
  ]);

  return {
    family: mapFamily(familyRow!),
    members: memberRows.map(mapMember),
    relationships: relRows.map(mapRelationship),
  };
}

router.get('/:familyId/relationships', requireFamilyRole('viewer'), async (req: AuthedRequest, res, next) => {
  try {
    const { relationships } = await loadFamilyGraphData(req.params.familyId);
    res.json({ relationships });
  } catch (err) {
    next(err);
  }
});

router.post('/:familyId/relationships', requireFamilyRole('editor'), async (req: AuthedRequest, res, next) => {
  try {
    const schema = z.object({
      memberAId: z.string().min(1),
      memberBId: z.string().min(1),
      type: z.enum(['parent_child', 'spouse', 'sibling']),
      subtype: z
        .enum(['biological', 'adoptive', 'step', 'guardian', 'married', 'divorced', 'widowed', 'separated', 'partner', 'full', 'half'])
        .optional(),
      startDate: z.string().nullable().optional(),
      endDate: z.string().nullable().optional(),
      notes: z.string().nullable().optional(),
    });

    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid relationship data' });
      return;
    }

    const result = await insertRelationshipSafe({
      familyId: req.params.familyId,
      ...parsed.data,
      createdBy: req.user!.id,
    });

    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    if (result.duplicate) {
      res.status(409).json({ error: 'This relationship already exists.' });
      return;
    }

    await logActivity({
      familyId: req.params.familyId,
      userId: req.user!.id,
      userName: req.user!.fullName,
      action: 'created_relationship',
      entityType: 'relationship',
      entityId: result.id,
      details: parsed.data,
    });

    const db = await getDb();
    const row = (await db.get<Record<string, unknown>>('SELECT * FROM relationships WHERE id = ?', result.id!))!;
    res.status(201).json({ relationship: mapRelationship(row) });
  } catch (err) {
    next(err);
  }
});

router.delete('/:familyId/relationships/:relationshipId', requireFamilyRole('editor'), async (req: AuthedRequest, res, next) => {
  try {
    const db = await getDb();
    const existing = await db.get<Record<string, unknown>>(
      'SELECT * FROM relationships WHERE id = ? AND family_id = ?',
      req.params.relationshipId,
      req.params.familyId
    );

    if (!existing) {
      res.status(404).json({ error: 'Relationship not found' });
      return;
    }

    await db.run(
      'DELETE FROM relationships WHERE id = ? AND family_id = ?',
      req.params.relationshipId,
      req.params.familyId
    );

    await logActivity({
      familyId: req.params.familyId,
      userId: req.user!.id,
      userName: req.user!.fullName,
      action: 'deleted_relationship',
      entityType: 'relationship',
      entityId: req.params.relationshipId,
    });

    res.json({ message: 'Relationship deleted' });
  } catch (err) {
    next(err);
  }
});

// Smart Relationship Finder: From -> To
router.get('/:familyId/relationship-finder', requireFamilyRole('viewer'), async (req: AuthedRequest, res, next) => {
  try {
    const { family, members, relationships } = await loadFamilyGraphData(req.params.familyId);
    const fromId = String(req.query.fromId || req.linkedMemberId || '');
    const toId = String(req.query.toId || '');

    if (!fromId || !toId) {
      res.status(400).json({ error: 'Both fromId (or linked user profile) and toId are required.' });
      return;
    }

    const result = calculateRelationship(fromId, toId, members, relationships, family.customKinshipTerms);
    res.json({ result });
  } catch (err) {
    next(err);
  }
});

// Who Am I Related To?
router.get('/:familyId/related-to/:memberId', requireFamilyRole('viewer'), async (req: AuthedRequest, res, next) => {
  try {
    const { family, members, relationships } = await loadFamilyGraphData(req.params.familyId);
    const grouped = getAllRelationshipsFrom(
      req.params.memberId,
      members,
      relationships,
      family.customKinshipTerms
    );
    res.json({ relatives: grouped });
  } catch (err) {
    next(err);
  }
});

// Common Ancestor Finder
router.get('/:familyId/common-ancestor', requireFamilyRole('viewer'), async (req: AuthedRequest, res, next) => {
  try {
    const { members, relationships } = await loadFamilyGraphData(req.params.familyId);
    const memberAId = String(req.query.memberAId || '');
    const memberBId = String(req.query.memberBId || '');
    if (!memberAId || !memberBId) {
      res.status(400).json({ error: 'Both memberAId and memberBId are required.' });
      return;
    }

    const commonAncestors = findCommonAncestors(memberAId, memberBId, members, relationships);
    res.json({ commonAncestors });
  } catch (err) {
    next(err);
  }
});

// Family History Verified Smart Assistant
router.post('/:familyId/assistant', requireFamilyRole('viewer'), async (req: AuthedRequest, res, next) => {
  try {
    const question = String(req.body?.question || '').trim();
    const perspectiveId = req.body?.perspectiveMemberId ? String(req.body.perspectiveMemberId) : req.linkedMemberId || null;

    const db = await getDb();
    const [{ family, members, relationships }, eventRows, branchRows] = await Promise.all([
      loadFamilyGraphData(req.params.familyId),
      db.all<Record<string, unknown>>('SELECT * FROM family_events WHERE family_id = ?', req.params.familyId),
      db.all<Record<string, unknown>>('SELECT * FROM family_branches WHERE family_id = ?', req.params.familyId),
    ]);

    const answer = answerFamilyQuestion(
      question,
      perspectiveId,
      members,
      relationships,
      eventRows.map(mapEvent),
      branchRows.map(mapBranch),
      family.customKinshipTerms
    );

    res.json({ answer });
  } catch (err) {
    next(err);
  }
});

export default router;
