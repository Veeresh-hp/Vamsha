import { v4 as uuid } from 'uuid';
import { getDb } from '../db/database.js';

export async function logActivity(params: {
  familyId: string;
  userId?: string | null;
  userName: string;
  action: string;
  entityType: string;
  entityId?: string | null;
  details?: Record<string, unknown>;
}): Promise<void> {
  const db = await getDb();
  await db.run(
    `INSERT INTO activity_logs (id, family_id, user_id, user_name, action, entity_type, entity_id, details)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    uuid(),
    params.familyId,
    params.userId ?? null,
    params.userName,
    params.action,
    params.entityType,
    params.entityId ?? null,
    JSON.stringify(params.details || {})
  );
}

export async function createNotification(params: {
  familyId: string;
  userId?: string | null;
  type: string;
  title: string;
  titleKn?: string;
  message: string;
  messageKn?: string;
  link?: string;
}): Promise<void> {
  const db = await getDb();
  await db.run(
    `INSERT INTO notifications (id, family_id, user_id, type, title, title_kn, message, message_kn, link)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    uuid(),
    params.familyId,
    params.userId ?? null,
    params.type,
    params.title,
    params.titleKn ?? null,
    params.message,
    params.messageKn ?? null,
    params.link ?? null
  );
}
