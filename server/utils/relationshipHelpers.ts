import { v4 as uuid } from 'uuid';
import { getDb } from '../db/database.js';
import type { RelationshipSubtype, RelationshipType } from '../../shared/types.js';

export async function wouldCreateParentCycle(familyId: string, parentId: string, childId: string): Promise<boolean> {
  if (parentId === childId) return true;
  const db = await getDb();
  const rows = await db.all<{ member_a_id: string; member_b_id: string }>(
    "SELECT member_a_id, member_b_id FROM relationships WHERE family_id = ? AND type = 'parent_child' AND status != 'rejected'",
    familyId
  );

  // Walk upward from parentId; if we reach childId, adding parentId -> childId creates a cycle
  const parentsMap = new Map<string, string[]>();
  for (const r of rows) {
    const arr = parentsMap.get(r.member_b_id) || [];
    arr.push(r.member_a_id);
    parentsMap.set(r.member_b_id, arr);
  }

  const visited = new Set<string>();
  const queue = [parentId];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (cur === childId) return true;
    for (const p of parentsMap.get(cur) || []) {
      if (!visited.has(p)) {
        visited.add(p);
        queue.push(p);
      }
    }
  }
  return false;
}

export async function insertRelationshipSafe(params: {
  familyId: string;
  memberAId: string;
  memberBId: string;
  type: RelationshipType;
  subtype?: RelationshipSubtype;
  startDate?: string | null;
  endDate?: string | null;
  notes?: string | null;
  status?: 'approved' | 'pending';
  createdBy?: string | null;
}): Promise<{ ok: boolean; id?: string; error?: string; duplicate?: boolean }> {
  const db = await getDb();
  const { familyId, type } = params;
  let { memberAId, memberBId } = params;

  if (memberAId === memberBId) {
    return { ok: false, error: 'A member cannot have a relationship with themselves.' };
  }

  // Verify both members exist in the same family
  const countRow = await db.get<{ cnt: number | string }>(
    'SELECT count(*) as cnt FROM family_members WHERE family_id = ? AND id IN (?, ?)',
    familyId,
    memberAId,
    memberBId
  );
  if (Number(countRow?.cnt ?? 0) !== 2) {
    return { ok: false, error: 'Both members must belong to the same family.' };
  }

  // Canonical ordering for undirected types (spouse, sibling) to prevent duplicates
  if (type === 'spouse' || type === 'sibling') {
    if (memberAId > memberBId) {
      [memberAId, memberBId] = [memberBId, memberAId];
    }
  }

  if (type === 'parent_child' && (await wouldCreateParentCycle(familyId, memberAId, memberBId))) {
    return { ok: false, error: 'This parent-child link would create an impossible ancestor cycle.' };
  }

  const existing = await db.get<{ id: string }>(
    'SELECT id FROM relationships WHERE family_id = ? AND member_a_id = ? AND member_b_id = ? AND type = ?',
    familyId,
    memberAId,
    memberBId,
    type
  );

  if (existing) {
    return { ok: true, id: existing.id, duplicate: true };
  }

  const defaultSubtype: RelationshipSubtype =
    type === 'parent_child' ? 'biological' : type === 'spouse' ? 'married' : 'full';
  const id = uuid();
  await db.run(
    `INSERT INTO relationships (id, family_id, member_a_id, member_b_id, type, subtype, start_date, end_date, notes, status, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    familyId,
    memberAId,
    memberBId,
    type,
    params.subtype || defaultSubtype,
    params.startDate ?? null,
    params.endDate ?? null,
    params.notes ?? null,
    params.status || 'approved',
    params.createdBy ?? null
  );

  return { ok: true, id };
}
