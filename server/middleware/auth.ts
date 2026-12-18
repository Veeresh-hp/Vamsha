import type { NextFunction, Request, Response } from 'express';
import { SignJWT, jwtVerify } from 'jose';
import { v4 as uuid } from 'uuid';
import { getDb } from '../db/database.js';
import type { FamilyRole, User } from '../../shared/types.js';
import { mapUser } from '../utils/mappers.js';
import { isSuperAdminEmail } from '../utils/trustedAccounts.js';

const JWT_SECRET = new TextEncoder().encode(
  process.env.JWT_SECRET || 'vamsha-dev-secret-change-in-production-min-32-chars'
);

export interface AuthedRequest extends Request<Record<string, string>> {
  user?: User;
  familyRole?: FamilyRole;
  linkedMemberId?: string | null;
}

export async function signAuthToken(userId: string): Promise<string> {
  return new SignJWT({ sub: userId })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('7d')
    .sign(JWT_SECRET);
}

export async function verifyAuthToken(token: string): Promise<string | null> {
  try {
    const { payload } = await jwtVerify(token, JWT_SECRET);
    return typeof payload.sub === 'string' ? payload.sub : null;
  } catch {
    return null;
  }
}

export async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
    if (!token) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }

    const userId = await verifyAuthToken(token);
    if (!userId) {
      res.status(401).json({ error: 'Invalid or expired session token' });
      return;
    }

    const db = await getDb();
    const row = await db.get<Record<string, unknown>>('SELECT * FROM users WHERE id = ?', userId);
    if (!row) {
      res.status(401).json({ error: 'User account not found' });
      return;
    }

    req.user = mapUser(row);
    next();
  } catch (err) {
    next(err);
  }
}

const ROLE_WEIGHT: Record<FamilyRole, number> = {
  viewer: 1,
  editor: 2,
  admin: 3,
  owner: 4,
};

export function requireFamilyRole(minRole: FamilyRole) {
  return async (req: AuthedRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      const familyId = req.params.familyId || req.params.id;
      if (!req.user || !familyId) {
        res.status(400).json({ error: 'Missing family context' });
        return;
      }

      const db = await getDb();
      let perm = await db.get<{ role: FamilyRole; linked_member_id: string | null }>(
        'SELECT role, linked_member_id FROM user_permissions WHERE family_id = ? AND user_id = ?',
        familyId,
        req.user.id
      );

      // Ensure primary admin (veereshhp2004@gmail.com) can operate all major edits seamlessly
      if (isSuperAdminEmail(req.user.email)) {
        if (!perm) {
          await db.run(
            `INSERT INTO user_permissions (id, family_id, user_id, role, linked_member_id)
             VALUES (?, ?, ?, 'owner', NULL)`,
            uuid(),
            familyId,
            req.user.id
          );
          perm = { role: 'owner', linked_member_id: null };
        } else if (perm.role !== 'owner') {
          await db.run(
            "UPDATE user_permissions SET role = 'owner' WHERE family_id = ? AND user_id = ?",
            familyId,
            req.user.id
          );
          perm = { ...perm, role: 'owner' };
        }
      }

      if (!perm) {
        res.status(403).json({ error: 'You do not have access to this family tree' });
        return;
      }

      if (ROLE_WEIGHT[perm.role] < ROLE_WEIGHT[minRole]) {
        res.status(403).json({ error: `Requires ${minRole} permission or higher` });
        return;
      }

      req.familyRole = perm.role;
      req.linkedMemberId = perm.linked_member_id;
      next();
    } catch (err) {
      next(err);
    }
  };
}
