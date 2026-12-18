import { Router } from 'express';
import multer from 'multer';
import path from 'node:path';
import fs from 'node:fs';
import { v4 as uuid } from 'uuid';
import { z } from 'zod';
import { getDb, getUploadDir } from '../db/database.js';
import { requireAuth, requireFamilyRole, type AuthedRequest } from '../middleware/auth.js';
import { logActivity } from '../utils/audit.js';
import { uploadToCloudinary } from '../utils/cloudinary.js';
import {
  mapActivityLog,
  mapAlbum,
  mapBranch,
  mapEvent,
  mapFamily,
  mapInvitation,
  mapMember,
  mapNotification,
  mapPermission,
  mapPhoto,
  mapRelationship,
  mapShareLink,
} from '../utils/mappers.js';
import { computeGenerations } from '../../shared/relationshipEngine.js';

const router = Router();

const ALLOWED_MIME = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
  'audio/ogg',
  'audio/webm',
  'video/webm',
  'audio/mp4',
  'audio/aac',
]);
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 12 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const cleanMime = file.mimetype.split(';')[0].trim().toLowerCase();
    if (ALLOWED_MIME.has(cleanMime) || cleanMime.startsWith('audio/')) {
      cb(null, true);
    } else {
      cb(new Error('Only JPEG, PNG, WEBP, GIF images and MP3/WAV/OGG/WEBM/M4A audio up to 12MB are allowed.'));
    }
  },
});

// Public read-only shared tree endpoint
router.get('/public/share/:token', async (req, res, next) => {
  try {
    const db = await getDb();
    const linkRow = await db.get<Record<string, unknown>>('SELECT * FROM share_links WHERE token = ?', String(req.params.token));

    if (!linkRow) {
      res.status(404).json({ error: 'Shared family link not found or revoked' });
      return;
    }

    const link = mapShareLink(linkRow);
    if (link.expiresAt && new Date(link.expiresAt).getTime() < Date.now()) {
      res.status(410).json({ error: 'This shared family link has expired' });
      return;
    }

    const [familyRow, memberRows, relRows, branchRows] = await Promise.all([
      db.get<Record<string, unknown>>('SELECT * FROM families WHERE id = ?', link.familyId),
      db.all<Record<string, unknown>>("SELECT * FROM family_members WHERE family_id = ? AND status = 'approved'", link.familyId),
      db.all<Record<string, unknown>>("SELECT * FROM relationships WHERE family_id = ? AND status = 'approved'", link.familyId),
      db.all<Record<string, unknown>>('SELECT * FROM family_branches WHERE family_id = ?', link.familyId),
    ]);

    const family = mapFamily(familyRow!);
    const members = memberRows.map(mapMember).map((m) => ({
      ...m,
      phone: null,
      email: null,
    }));

    res.json({
      share: link,
      family,
      members,
      relationships: relRows.map(mapRelationship),
      branches: branchRows.map(mapBranch),
    });
  } catch (err) {
    next(err);
  }
});

// Accept invitation endpoint
router.post('/invitations/accept/:token', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const db = await getDb();
    const invRow = await db.get<Record<string, unknown>>('SELECT * FROM invitations WHERE token = ?', String(req.params.token));
    if (!invRow) {
      res.status(404).json({ error: 'Invitation not found' });
      return;
    }

    const inv = mapInvitation(invRow);
    if (inv.status !== 'pending' || new Date(inv.expiresAt).getTime() < Date.now()) {
      res.status(400).json({ error: 'Invitation is no longer valid' });
      return;
    }

    const existingPerm = await db.get<{ id: string }>(
      'SELECT id FROM user_permissions WHERE family_id = ? AND user_id = ?',
      inv.familyId,
      req.user!.id
    );

    if (!existingPerm) {
      await db.run(
        `INSERT INTO user_permissions (id, family_id, user_id, role, linked_member_id)
         VALUES (?, ?, ?, ?, ?)`,
        uuid(),
        inv.familyId,
        req.user!.id,
        inv.role,
        inv.linkedMemberId || null
      );
    }

    if (inv.linkedMemberId) {
      await db.run(
        'UPDATE family_members SET linked_user_id = ? WHERE id = ? AND family_id = ?',
        req.user!.id,
        inv.linkedMemberId,
        inv.familyId
      );
    }

    await db.run("UPDATE invitations SET status = 'accepted' WHERE id = ?", inv.id);
    await logActivity({
      familyId: inv.familyId,
      userId: req.user!.id,
      userName: req.user!.fullName,
      action: 'accepted_invitation',
      entityType: 'invitation',
      entityId: inv.id,
    });

    res.json({ familyId: inv.familyId, role: inv.role });
  } catch (err) {
    next(err);
  }
});

router.use(requireAuth);

// Upload endpoint (streams to Cloudinary CDN when configured, with Postgres/local fallback)
router.post('/:familyId/upload', requireFamilyRole('editor'), upload.single('file'), async (req: AuthedRequest, res, next) => {
  try {
    if (!req.file) {
      res.status(400).json({ error: 'No file uploaded' });
      return;
    }

    const cleanMime = req.file.mimetype.split(';')[0].trim().toLowerCase();
    const fallbackExt = cleanMime.startsWith('audio/') || cleanMime.startsWith('video/') ? '.webm' : '.png';
    const ext = path.extname(req.file.originalname).toLowerCase() || fallbackExt;
    const safeExt = ['.jpg', '.jpeg', '.png', '.webp', '.gif', '.mp3', '.wav', '.ogg', '.webm', '.m4a', '.mp4', '.aac'].includes(ext)
      ? ext
      : fallbackExt;
    const filename = `${uuid()}${safeExt}`;

    const cloudUrl = await uploadToCloudinary({
      buffer: req.file.buffer,
      mimetype: cleanMime,
      filename,
      folder: `vamsha/${req.params.familyId}`,
    });

    if (cloudUrl) {
      res.status(201).json({ url: cloudUrl, storage: 'cloudinary' });
      return;
    }

    const db = await getDb();
    await db.run(
      'INSERT INTO uploaded_files (filename, mime_type, data_base64) VALUES (?, ?, ?)',
      filename,
      cleanMime,
      req.file.buffer.toString('base64')
    );

    if (!db.isPostgres && process.env.VERCEL !== '1') {
      try {
        const dir = getUploadDir();
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, filename), req.file.buffer);
      } catch {
        // DB storage already succeeded
      }
    }

    res.status(201).json({ url: `/uploads/${filename}`, storage: 'db' });
  } catch (err) {
    next(err);
  }
});

// Family Events & Timeline
router.get('/:familyId/events', requireFamilyRole('viewer'), async (req: AuthedRequest, res, next) => {
  try {
    const db = await getDb();
    const rows = await db.all<Record<string, unknown>>(
      'SELECT * FROM family_events WHERE family_id = ? ORDER BY event_date ASC',
      req.params.familyId
    );
    res.json({ events: rows.map(mapEvent) });
  } catch (err) {
    next(err);
  }
});

router.post('/:familyId/events', requireFamilyRole('editor'), async (req: AuthedRequest, res, next) => {
  try {
    const schema = z.object({
      title: z.string().min(2),
      titleKn: z.string().nullable().optional(),
      eventType: z.enum(['birth', 'marriage', 'death', 'migration', 'achievement', 'reunion', 'historical', 'custom']),
      eventDate: z.string().min(4),
      generation: z.number().int().nullable().optional(),
      location: z.string().nullable().optional(),
      description: z.string().nullable().optional(),
      descriptionKn: z.string().nullable().optional(),
      photoUrl: z.string().nullable().optional(),
      memberIds: z.array(z.string()).default([]),
      reminderEnabled: z.boolean().default(true),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid event data' });
      return;
    }

    const db = await getDb();
    const d = parsed.data;

    // Prevent duplicate rows from accidental double-clicks or network retries of the exact same upload
    const dupRow = await db.get<Record<string, unknown>>(
      'SELECT * FROM family_photos WHERE family_id = ? AND photo_url = ? AND LOWER(title) = LOWER(?) LIMIT 1',
      req.params.familyId,
      d.photoUrl,
      d.title.trim()
    );
    if (dupRow) {
      res.status(200).json({ photo: mapPhoto(dupRow), deduplicated: true });
      return;
    }

    const id = uuid();
    await db.run(
      `INSERT INTO family_events (
        id, family_id, title, title_kn, event_type, event_date, generation, location,
        description, description_kn, photo_url, member_ids, reminder_enabled, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      req.params.familyId,
      d.title.trim(),
      d.titleKn || null,
      d.eventType,
      d.eventDate,
      d.generation ?? null,
      d.location || null,
      d.description || null,
      d.descriptionKn || null,
      d.photoUrl || null,
      JSON.stringify(d.memberIds),
      d.reminderEnabled ? 1 : 0,
      req.user!.id
    );

    await logActivity({
      familyId: req.params.familyId,
      userId: req.user!.id,
      userName: req.user!.fullName,
      action: 'added_event',
      entityType: 'event',
      entityId: id,
      details: { title: d.title, eventDate: d.eventDate },
    });

    const row = (await db.get<Record<string, unknown>>('SELECT * FROM family_events WHERE id = ?', id))!;
    res.status(201).json({ event: mapEvent(row) });
  } catch (err) {
    next(err);
  }
});

router.patch('/:familyId/events/:eventId', requireFamilyRole('editor'), async (req: AuthedRequest, res, next) => {
  try {
    const schema = z.object({
      title: z.string().min(2).optional(),
      titleKn: z.string().nullable().optional(),
      eventType: z.enum(['birth', 'marriage', 'death', 'migration', 'achievement', 'reunion', 'historical', 'custom']).optional(),
      eventDate: z.string().min(4).optional(),
      generation: z.number().int().nullable().optional(),
      location: z.string().nullable().optional(),
      description: z.string().nullable().optional(),
      descriptionKn: z.string().nullable().optional(),
      photoUrl: z.string().nullable().optional(),
      memberIds: z.array(z.string()).optional(),
      reminderEnabled: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid event update' });
      return;
    }

    const db = await getDb();
    const existingRow = await db.get<Record<string, unknown>>(
      'SELECT * FROM family_events WHERE id = ? AND family_id = ?',
      req.params.eventId,
      req.params.familyId
    );
    if (!existingRow) {
      res.status(404).json({ error: 'Event not found' });
      return;
    }

    const cur = mapEvent(existingRow);
    const d = parsed.data;
    await db.run(
      `UPDATE family_events SET
        title = ?, title_kn = ?, event_type = ?, event_date = ?, generation = ?,
        location = ?, description = ?, description_kn = ?, photo_url = ?,
        member_ids = ?, reminder_enabled = ?
       WHERE id = ? AND family_id = ?`,
      d.title ? d.title.trim() : cur.title,
      d.titleKn !== undefined ? d.titleKn : cur.titleKn ?? null,
      d.eventType ?? cur.eventType,
      d.eventDate ?? cur.eventDate,
      d.generation !== undefined ? d.generation : cur.generation ?? null,
      d.location !== undefined ? d.location : cur.location ?? null,
      d.description !== undefined ? d.description : cur.description ?? null,
      d.descriptionKn !== undefined ? d.descriptionKn : cur.descriptionKn ?? null,
      d.photoUrl !== undefined ? d.photoUrl : cur.photoUrl ?? null,
      JSON.stringify(d.memberIds !== undefined ? d.memberIds : cur.memberIds),
      (d.reminderEnabled !== undefined ? d.reminderEnabled : cur.reminderEnabled) ? 1 : 0,
      req.params.eventId,
      req.params.familyId
    );

    await logActivity({
      familyId: req.params.familyId,
      userId: req.user!.id,
      userName: req.user!.fullName,
      action: 'updated_event',
      entityType: 'event',
      entityId: req.params.eventId,
      details: { title: d.title || cur.title },
    });

    const updated = (await db.get<Record<string, unknown>>('SELECT * FROM family_events WHERE id = ?', req.params.eventId))!;
    res.json({ event: mapEvent(updated) });
  } catch (err) {
    next(err);
  }
});

router.delete('/:familyId/events/:eventId', requireFamilyRole('editor'), async (req: AuthedRequest, res, next) => {
  try {
    const db = await getDb();
    await db.run('DELETE FROM family_events WHERE id = ? AND family_id = ?', req.params.eventId, req.params.familyId);
    res.json({ message: 'Event removed' });
  } catch (err) {
    next(err);
  }
});

// Photo Albums & Photos
router.get('/:familyId/gallery', requireFamilyRole('viewer'), async (req: AuthedRequest, res, next) => {
  try {
    const db = await getDb();
    const [albums, photos] = await Promise.all([
      db.all<Record<string, unknown>>('SELECT * FROM family_albums WHERE family_id = ? ORDER BY created_at DESC', req.params.familyId),
      db.all<Record<string, unknown>>('SELECT * FROM family_photos WHERE family_id = ? ORDER BY created_at DESC', req.params.familyId),
    ]);
    res.json({ albums: albums.map(mapAlbum), photos: photos.map(mapPhoto) });
  } catch (err) {
    next(err);
  }
});

router.get('/:familyId/photos', requireFamilyRole('viewer'), async (req: AuthedRequest, res, next) => {
  try {
    const db = await getDb();
    const photos = await db.all<Record<string, unknown>>(
      'SELECT * FROM family_photos WHERE family_id = ? ORDER BY created_at DESC',
      req.params.familyId
    );
    res.json({ photos: photos.map(mapPhoto) });
  } catch (err) {
    next(err);
  }
});

router.post('/:familyId/albums', requireFamilyRole('editor'), async (req: AuthedRequest, res, next) => {
  try {
    const schema = z.object({
      title: z.string().min(2),
      description: z.string().nullable().optional(),
      branchId: z.string().nullable().optional(),
      generation: z.number().int().nullable().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Album title is required' });
      return;
    }

    const db = await getDb();
    const id = uuid();
    await db.run(
      `INSERT INTO family_albums (id, family_id, title, description, branch_id, generation, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      id,
      req.params.familyId,
      parsed.data.title.trim(),
      parsed.data.description || null,
      parsed.data.branchId || null,
      parsed.data.generation ?? null,
      req.user!.id
    );
    const row = (await db.get<Record<string, unknown>>('SELECT * FROM family_albums WHERE id = ?', id))!;
    res.status(201).json({ album: mapAlbum(row) });
  } catch (err) {
    next(err);
  }
});

router.post('/:familyId/photos', requireFamilyRole('editor'), async (req: AuthedRequest, res, next) => {
  try {
    const schema = z.object({
      albumId: z.string().nullable().optional(),
      title: z.string().min(1),
      caption: z.string().nullable().optional(),
      photoUrl: z.string().min(1),
      takenDate: z.string().nullable().optional(),
      location: z.string().nullable().optional(),
      branchId: z.string().nullable().optional(),
      generation: z.number().int().nullable().optional(),
      taggedMemberIds: z.array(z.string()).default([]),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Photo title and URL are required' });
      return;
    }

    const db = await getDb();
    const d = parsed.data;

    // Prevent duplicate rows from accidental double-clicks or network retries of the exact same upload
    const dupRow = await db.get<Record<string, unknown>>(
      'SELECT * FROM family_photos WHERE family_id = ? AND photo_url = ? AND LOWER(title) = LOWER(?) LIMIT 1',
      req.params.familyId,
      d.photoUrl,
      d.title.trim()
    );
    if (dupRow) {
      res.status(200).json({ photo: mapPhoto(dupRow), deduplicated: true });
      return;
    }

    const id = uuid();
    await db.run(
      `INSERT INTO family_photos (
        id, family_id, album_id, title, caption, photo_url, taken_date, location, branch_id, generation, tagged_member_ids, uploaded_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      req.params.familyId,
      d.albumId || null,
      d.title.trim(),
      d.caption || null,
      d.photoUrl,
      d.takenDate || null,
      d.location || null,
      d.branchId || null,
      d.generation ?? null,
      JSON.stringify(d.taggedMemberIds),
      req.user!.id
    );

    await logActivity({
      familyId: req.params.familyId,
      userId: req.user!.id,
      userName: req.user!.fullName,
      action: 'uploaded_photo',
      entityType: 'photo',
      entityId: id,
      details: { title: d.title },
    });

    const row = (await db.get<Record<string, unknown>>('SELECT * FROM family_photos WHERE id = ?', id))!;
    res.status(201).json({ photo: mapPhoto(row) });
  } catch (err) {
    next(err);
  }
});

router.patch('/:familyId/photos/:photoId', requireFamilyRole('editor'), async (req: AuthedRequest, res, next) => {
  try {
    const schema = z.object({
      albumId: z.string().nullable().optional(),
      title: z.string().min(1).optional(),
      caption: z.string().nullable().optional(),
      photoUrl: z.string().min(1).optional(),
      takenDate: z.string().nullable().optional(),
      location: z.string().nullable().optional(),
      branchId: z.string().nullable().optional(),
      generation: z.number().int().nullable().optional(),
      taggedMemberIds: z.array(z.string()).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid photo update' });
      return;
    }

    const db = await getDb();
    const existingRow = await db.get<Record<string, unknown>>(
      'SELECT * FROM family_photos WHERE id = ? AND family_id = ?',
      req.params.photoId,
      req.params.familyId
    );
    if (!existingRow) {
      res.status(404).json({ error: 'Photo not found' });
      return;
    }

    const cur = mapPhoto(existingRow);
    const d = parsed.data;
    await db.run(
      `UPDATE family_photos SET
        album_id = ?, title = ?, caption = ?, photo_url = ?, taken_date = ?,
        location = ?, branch_id = ?, generation = ?, tagged_member_ids = ?
       WHERE id = ? AND family_id = ?`,
      d.albumId !== undefined ? d.albumId : cur.albumId ?? null,
      d.title ? d.title.trim() : cur.title,
      d.caption !== undefined ? d.caption : cur.caption ?? null,
      d.photoUrl ?? cur.photoUrl,
      d.takenDate !== undefined ? d.takenDate : cur.takenDate ?? null,
      d.location !== undefined ? d.location : cur.location ?? null,
      d.branchId !== undefined ? d.branchId : cur.branchId ?? null,
      d.generation !== undefined ? d.generation : cur.generation ?? null,
      JSON.stringify(d.taggedMemberIds !== undefined ? d.taggedMemberIds : cur.taggedMemberIds),
      req.params.photoId,
      req.params.familyId
    );

    await logActivity({
      familyId: req.params.familyId,
      userId: req.user!.id,
      userName: req.user!.fullName,
      action: 'updated_photo',
      entityType: 'photo',
      entityId: req.params.photoId,
      details: { title: d.title || cur.title },
    });

    const updated = (await db.get<Record<string, unknown>>('SELECT * FROM family_photos WHERE id = ?', req.params.photoId))!;
    res.json({ photo: mapPhoto(updated) });
  } catch (err) {
    next(err);
  }
});

router.patch('/:familyId/photos/:photoId/tags', requireFamilyRole('editor'), async (req: AuthedRequest, res, next) => {
  try {
    const schema = z.object({ taggedMemberIds: z.array(z.string()) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid tags' });
      return;
    }
    const db = await getDb();
    await db.run(
      'UPDATE family_photos SET tagged_member_ids = ? WHERE id = ? AND family_id = ?',
      JSON.stringify(parsed.data.taggedMemberIds),
      req.params.photoId,
      req.params.familyId
    );
    const row = (await db.get<Record<string, unknown>>('SELECT * FROM family_photos WHERE id = ?', req.params.photoId))!;
    res.json({ photo: mapPhoto(row) });
  } catch (err) {
    next(err);
  }
});

router.delete('/:familyId/photos/:photoId', requireFamilyRole('editor'), async (req: AuthedRequest, res, next) => {
  try {
    const db = await getDb();
    await db.run('DELETE FROM family_photos WHERE id = ? AND family_id = ?', req.params.photoId, req.params.familyId);
    res.json({ message: 'Photo deleted' });
  } catch (err) {
    next(err);
  }
});

// Invitations & User Permissions
router.get('/:familyId/users', requireFamilyRole('viewer'), async (req: AuthedRequest, res, next) => {
  try {
    const db = await getDb();
    const [perms, invitations] = await Promise.all([
      db.all<Record<string, unknown>>(
        `SELECT up.*, u.email, u.full_name
         FROM user_permissions up
         JOIN users u ON u.id = up.user_id
         WHERE up.family_id = ?
         ORDER BY up.created_at ASC`,
        req.params.familyId
      ),
      db.all<Record<string, unknown>>(
        'SELECT * FROM invitations WHERE family_id = ? ORDER BY created_at DESC',
        req.params.familyId
      ),
    ]);

    res.json({
      permissions: perms.map(mapPermission),
      invitations: invitations.map(mapInvitation),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/:familyId/invitations', requireFamilyRole('admin'), async (req: AuthedRequest, res, next) => {
  try {
    const schema = z.object({
      email: z.string().email(),
      role: z.enum(['admin', 'editor', 'viewer']),
      linkedMemberId: z.string().nullable().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Valid email and role are required' });
      return;
    }

    const db = await getDb();
    const id = uuid();
    const token = uuid();
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

    await db.run(
      `INSERT INTO invitations (id, family_id, email, token, role, linked_member_id, status, invited_by, expires_at)
       VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?)`,
      id,
      req.params.familyId,
      parsed.data.email.toLowerCase(),
      token,
      parsed.data.role,
      parsed.data.linkedMemberId || null,
      req.user!.id,
      expiresAt
    );

    await logActivity({
      familyId: req.params.familyId,
      userId: req.user!.id,
      userName: req.user!.fullName,
      action: 'sent_invitation',
      entityType: 'invitation',
      entityId: id,
      details: { email: parsed.data.email, role: parsed.data.role },
    });

    const row = (await db.get<Record<string, unknown>>('SELECT * FROM invitations WHERE id = ?', id))!;
    res.status(201).json({ invitation: mapInvitation(row) });
  } catch (err) {
    next(err);
  }
});

router.patch('/:familyId/permissions/:permId', requireFamilyRole('admin'), async (req: AuthedRequest, res, next) => {
  try {
    const schema = z.object({
      role: z.enum(['owner', 'admin', 'editor', 'viewer']).optional(),
      linkedMemberId: z.string().nullable().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid permission update' });
      return;
    }

    const db = await getDb();
    const cur = await db.get<Record<string, unknown>>(
      'SELECT * FROM user_permissions WHERE id = ? AND family_id = ?',
      req.params.permId,
      req.params.familyId
    );
    if (!cur) {
      res.status(404).json({ error: 'Permission record not found' });
      return;
    }

    if (parsed.data.role === 'owner' && req.familyRole !== 'owner') {
      res.status(403).json({ error: 'Only the Family Owner can assign owner role' });
      return;
    }

    const nextRole = parsed.data.role ?? String(cur.role);
    const nextMember: string | null =
      parsed.data.linkedMemberId !== undefined
        ? parsed.data.linkedMemberId
        : cur.linked_member_id
          ? String(cur.linked_member_id)
          : null;

    await db.run(
      'UPDATE user_permissions SET role = ?, linked_member_id = ? WHERE id = ?',
      nextRole,
      nextMember ?? null,
      req.params.permId
    );

    if (nextMember) {
      await db.run(
        'UPDATE family_members SET linked_user_id = ? WHERE id = ? AND family_id = ?',
        String(cur.user_id),
        nextMember,
        req.params.familyId
      );
    }

    await logActivity({
      familyId: req.params.familyId,
      userId: req.user!.id,
      userName: req.user!.fullName,
      action: 'updated_user_permission',
      entityType: 'permission',
      entityId: req.params.permId,
      details: { role: nextRole, linkedMemberId: nextMember },
    });

    res.json({ message: 'Permission updated' });
  } catch (err) {
    next(err);
  }
});

router.delete('/:familyId/permissions/:permId', requireFamilyRole('admin'), async (req: AuthedRequest, res, next) => {
  try {
    const db = await getDb();
    const cur = await db.get<{ role: string }>(
      'SELECT role FROM user_permissions WHERE id = ? AND family_id = ?',
      req.params.permId,
      req.params.familyId
    );
    if (!cur) {
      res.status(404).json({ error: 'Permission not found' });
      return;
    }
    if (cur.role === 'owner') {
      res.status(400).json({ error: 'Cannot remove the Family Owner' });
      return;
    }
    await db.run('DELETE FROM user_permissions WHERE id = ? AND family_id = ?', req.params.permId, req.params.familyId);
    res.json({ message: 'User access removed' });
  } catch (err) {
    next(err);
  }
});

// Admin Overview
router.get('/:familyId/admin', requireFamilyRole('admin'), async (req: AuthedRequest, res, next) => {
  try {
    const db = await getDb();
    const familyId = req.params.familyId;

    const [logs, memberRows, relRows] = await Promise.all([
      db.all<Record<string, unknown>>('SELECT * FROM activity_logs WHERE family_id = ? ORDER BY created_at DESC LIMIT 100', familyId),
      db.all<Record<string, unknown>>('SELECT * FROM family_members WHERE family_id = ?', familyId),
      db.all<Record<string, unknown>>('SELECT * FROM relationships WHERE family_id = ?', familyId),
    ]);

    const members = memberRows.map(mapMember);
    const rels = relRows.map(mapRelationship);

    const nameGroups = new Map<string, typeof members>();
    for (const m of members) {
      if (m.status === 'rejected') continue;
      const key = m.fullName.trim().toLowerCase();
      const list = nameGroups.get(key) || [];
      list.push(m);
      nameGroups.set(key, list);
    }
    const duplicateCandidates = Array.from(nameGroups.values())
      .filter((group) => group.length > 1)
      .map((group) => ({
        name: group[0].fullName,
        members: group,
      }));

    res.json({
      logs: logs.map(mapActivityLog),
      duplicateCandidates,
      pendingMembers: members.filter((m) => m.status === 'pending'),
      pendingRelationships: rels.filter((r) => r.status === 'pending'),
    });
  } catch (err) {
    next(err);
  }
});

router.patch('/:familyId/admin/moderate', requireFamilyRole('admin'), async (req: AuthedRequest, res, next) => {
  try {
    const schema = z.object({
      entityType: z.enum(['member', 'relationship']),
      entityId: z.string().min(1),
      status: z.enum(['approved', 'rejected']),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid moderation request' });
      return;
    }

    const db = await getDb();
    const table = parsed.data.entityType === 'member' ? 'family_members' : 'relationships';
    await db.run(
      `UPDATE ${table} SET status = ? WHERE id = ? AND family_id = ?`,
      parsed.data.status,
      parsed.data.entityId,
      req.params.familyId
    );

    await logActivity({
      familyId: req.params.familyId,
      userId: req.user!.id,
      userName: req.user!.fullName,
      action: `moderated_${parsed.data.entityType}_${parsed.data.status}`,
      entityType: parsed.data.entityType,
      entityId: parsed.data.entityId,
    });

    res.json({ message: 'Moderation status updated' });
  } catch (err) {
    next(err);
  }
});

// Share Links
router.get('/:familyId/shares', requireFamilyRole('admin'), async (req: AuthedRequest, res, next) => {
  try {
    const db = await getDb();
    const rows = await db.all<Record<string, unknown>>(
      'SELECT * FROM share_links WHERE family_id = ? ORDER BY created_at DESC',
      req.params.familyId
    );
    res.json({ shares: rows.map(mapShareLink) });
  } catch (err) {
    next(err);
  }
});

router.post('/:familyId/shares', requireFamilyRole('admin'), async (req: AuthedRequest, res, next) => {
  try {
    const schema = z.object({
      label: z.string().default('Read-Only Tree Share'),
      allowExport: z.boolean().default(false),
      expiresDays: z.number().int().positive().nullable().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid share link config' });
      return;
    }

    const db = await getDb();
    const id = uuid();
    const token = uuid().replace(/-/g, '');
    const expiresAt = parsed.data.expiresDays
      ? new Date(Date.now() + parsed.data.expiresDays * 86400000).toISOString()
      : null;

    await db.run(
      `INSERT INTO share_links (id, family_id, token, label, is_public, allow_export, expires_at, created_by)
       VALUES (?, ?, ?, ?, 1, ?, ?, ?)`,
      id,
      req.params.familyId,
      token,
      parsed.data.label,
      parsed.data.allowExport ? 1 : 0,
      expiresAt,
      req.user!.id
    );

    await logActivity({
      familyId: req.params.familyId,
      userId: req.user!.id,
      userName: req.user!.fullName,
      action: 'created_share_link',
      entityType: 'share_link',
      entityId: id,
    });

    const row = (await db.get<Record<string, unknown>>('SELECT * FROM share_links WHERE id = ?', id))!;
    res.status(201).json({ share: mapShareLink(row) });
  } catch (err) {
    next(err);
  }
});

router.delete('/:familyId/shares/:shareId', requireFamilyRole('admin'), async (req: AuthedRequest, res, next) => {
  try {
    const db = await getDb();
    await db.run('DELETE FROM share_links WHERE id = ? AND family_id = ?', req.params.shareId, req.params.familyId);
    res.json({ message: 'Share link revoked' });
  } catch (err) {
    next(err);
  }
});

// Notifications
router.get('/:familyId/notifications', requireFamilyRole('viewer'), async (req: AuthedRequest, res, next) => {
  try {
    const db = await getDb();
    const rows = await db.all<Record<string, unknown>>(
      `SELECT * FROM notifications
       WHERE family_id = ? AND (user_id IS NULL OR user_id = ?)
       ORDER BY created_at DESC LIMIT 30`,
      req.params.familyId,
      req.user!.id
    );
    res.json({ notifications: rows.map(mapNotification) });
  } catch (err) {
    next(err);
  }
});

router.post('/:familyId/notifications/read-all', requireFamilyRole('viewer'), async (req: AuthedRequest, res, next) => {
  try {
    const db = await getDb();
    await db.run(
      'UPDATE notifications SET is_read = 1 WHERE family_id = ? AND (user_id IS NULL OR user_id = ?)',
      req.params.familyId,
      req.user!.id
    );
    res.json({ message: 'All notifications marked read' });
  } catch (err) {
    next(err);
  }
});

// Member Voice Stories (Oral History)
router.get('/:familyId/members/:memberId/voice-stories', requireFamilyRole('viewer'), async (req: AuthedRequest, res, next) => {
  try {
    const db = await getDb();
    const rows = await db.all<Record<string, unknown>>(
      'SELECT * FROM voice_stories WHERE family_id = ? AND member_id = ? ORDER BY created_at DESC',
      req.params.familyId,
      req.params.memberId
    );
    res.json({
      stories: rows.map((r) => ({
        id: String(r.id),
        familyId: String(r.family_id),
        memberId: String(r.member_id),
        title: String(r.title),
        language: (r.language === 'kn' ? 'kn' : 'en') as 'en' | 'kn',
        audioUrl: String(r.audio_url),
        durationSeconds: r.duration_seconds !== null && r.duration_seconds !== undefined ? Number(r.duration_seconds) : null,
        recordedBy: r.recorded_by ? String(r.recorded_by) : null,
        createdAt: String(r.created_at),
      })),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/:familyId/members/:memberId/voice-stories', requireFamilyRole('editor'), async (req: AuthedRequest, res, next) => {
  try {
    const schema = z.object({
      title: z.string().min(1),
      language: z.enum(['en', 'kn']).default('en'),
      audioUrl: z.string().min(1),
      durationSeconds: z.number().int().nonnegative().nullable().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid voice story data' });
      return;
    }

    const db = await getDb();
    const id = uuid();
    const d = parsed.data;
    await db.run(
      `INSERT INTO voice_stories (id, family_id, member_id, title, language, audio_url, duration_seconds, recorded_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      req.params.familyId,
      req.params.memberId,
      d.title.trim(),
      d.language,
      d.audioUrl,
      d.durationSeconds ?? null,
      req.user!.id
    );

    await logActivity({
      familyId: req.params.familyId,
      userId: req.user!.id,
      userName: req.user!.fullName,
      action: 'added_voice_story',
      entityType: 'voice_story',
      entityId: id,
      details: { title: d.title, memberId: req.params.memberId },
    });

    const row = (await db.get<Record<string, unknown>>('SELECT * FROM voice_stories WHERE id = ?', id))!;
    res.status(201).json({
      story: {
        id: String(row.id),
        familyId: String(row.family_id),
        memberId: String(row.member_id),
        title: String(row.title),
        language: (row.language === 'kn' ? 'kn' : 'en') as 'en' | 'kn',
        audioUrl: String(row.audio_url),
        durationSeconds: row.duration_seconds !== null && row.duration_seconds !== undefined ? Number(row.duration_seconds) : null,
        recordedBy: row.recorded_by ? String(row.recorded_by) : null,
        createdAt: String(row.created_at),
      },
    });
  } catch (err) {
    next(err);
  }
});

router.delete('/:familyId/voice-stories/:storyId', requireFamilyRole('editor'), async (req: AuthedRequest, res, next) => {
  try {
    const db = await getDb();
    await db.run('DELETE FROM voice_stories WHERE id = ? AND family_id = ?', req.params.storyId, req.params.familyId);
    res.json({ message: 'Voice story deleted' });
  } catch (err) {
    next(err);
  }
});

// Export CSV
router.get('/:familyId/export/csv', requireFamilyRole('viewer'), async (req: AuthedRequest, res, next) => {
  try {
    const db = await getDb();
    const [memberRows, relRows] = await Promise.all([
      db.all<Record<string, unknown>>("SELECT * FROM family_members WHERE family_id = ? AND status != 'rejected'", req.params.familyId),
      db.all<Record<string, unknown>>("SELECT * FROM relationships WHERE family_id = ? AND status != 'rejected'", req.params.familyId),
    ]);

    const members = memberRows.map(mapMember);
    const rels = relRows.map(mapRelationship);
    const gens = computeGenerations(members, rels);
    const escape = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;

    const headers = [
      'ID',
      'Full Name',
      'Nickname',
      'Gender',
      'Generation',
      'Date of Birth',
      'Date of Death',
      'Living',
      'Current Location',
      'Native Place',
      'Occupation',
      'Blood Group',
    ];

    const lines = [headers.join(',')];
    for (const m of members) {
      lines.push(
        [
          escape(m.id),
          escape(m.fullName),
          escape(m.nickname || ''),
          escape(m.gender),
          escape(gens.get(m.id) ?? m.generation ?? 1),
          escape(m.dateOfBirth || ''),
          escape(m.dateOfDeath || ''),
          escape(m.isLiving ? 'Yes' : 'No'),
          escape(m.currentLocation || ''),
          escape(m.nativePlace || ''),
          escape(m.occupation || ''),
          escape(m.bloodGroup || ''),
        ].join(',')
      );
    }

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="vamsha-family-export.csv"');
    res.send(lines.join('\n'));
  } catch (err) {
    next(err);
  }
});

export default router;
