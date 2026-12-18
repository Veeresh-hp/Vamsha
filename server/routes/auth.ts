import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { v4 as uuid } from 'uuid';
import { z } from 'zod';
import { getDb } from '../db/database.js';
import { ensureDemoUserAndSeed } from '../db/seedDemo.js';
import { requireAuth, signAuthToken, type AuthedRequest } from '../middleware/auth.js';
import { mapUser } from '../utils/mappers.js';
import {
  getFamiliesForUser,
  isTrustedAutoEmail,
  provisionAndLoadTrustedUser,
} from '../utils/trustedAccounts.js';

const router = Router();

const signupSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  fullName: z.string().min(2, 'Full name is required'),
  preferredLang: z.enum(['en', 'kn']).optional(),
  familyName: z.string().optional(),
  originVillage: z.string().optional(),
});

router.post('/signup', async (req, res, next) => {
  try {
    const parsed = signupSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid input' });
      return;
    }

    const { email, password, fullName, preferredLang = 'en', familyName, originVillage } = parsed.data;
    const db = await getDb();

    const existing = await db.get<{ id: string }>('SELECT id FROM users WHERE LOWER(email) = LOWER(?)', email);
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists' });
      return;
    }

    const userId = uuid();
    const passwordHash = await bcrypt.hash(password, 10);

    await db.run(
      `INSERT INTO users (id, email, password_hash, full_name, preferred_lang)
       VALUES (?, ?, ?, ?, ?)`,
      userId,
      email.toLowerCase(),
      passwordHash,
      fullName.trim(),
      preferredLang
    );

    const fId = uuid();
    const fName = familyName?.trim() || `${fullName.trim().split(' ').slice(-1)[0]} Family`;
    await db.run(
      `INSERT INTO families (id, name, origin_village, default_lang, created_by)
       VALUES (?, ?, ?, ?, ?)`,
      fId,
      fName,
      originVillage?.trim() || null,
      preferredLang,
      userId
    );

    const selfMemberId = uuid();
    await db.run(
      `INSERT INTO family_members (id, family_id, full_name, gender, is_living, generation, linked_user_id, status, created_by)
       VALUES (?, ?, ?, 'unknown', 1, 1, ?, 'approved', ?)`,
      selfMemberId,
      fId,
      fullName.trim(),
      userId,
      userId
    );

    await db.run(
      `INSERT INTO user_permissions (id, family_id, user_id, role, linked_member_id)
       VALUES (?, ?, ?, 'owner', ?)`,
      uuid(),
      fId,
      userId,
      selfMemberId
    );

    const userRow = (await db.get<Record<string, unknown>>('SELECT * FROM users WHERE id = ?', userId))!;
    const [token, families] = await Promise.all([
      signAuthToken(userId),
      getFamiliesForUser(db, userId),
    ]);
    res.status(201).json({ token, user: mapUser(userRow), families, defaultFamilyId: fId });
  } catch (err) {
    next(err);
  }
});

router.post('/login', async (req, res, next) => {
  try {
    const schema = z.object({
      email: z.string().email(),
      password: z.string().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Valid email is required' });
      return;
    }

    const db = await getDb();
    const emailClean = parsed.data.email.trim().toLowerCase();

    // Instant automatic sign-in for trusted family emails without requiring a password
    if (isTrustedAutoEmail(emailClean)) {
      const provisioned = await provisionAndLoadTrustedUser(db, emailClean);
      const token = await signAuthToken(provisioned.user.id);
      res.json({
        token,
        user: provisioned.user,
        families: provisioned.families,
        defaultFamilyId: provisioned.defaultFamilyId,
        autoSignedIn: true,
      });
      return;
    }

    if (!parsed.data.password) {
      res.json({ requiresPassword: true });
      return;
    }

    const row = await db.get<Record<string, unknown> & { password_hash: string }>(
      'SELECT * FROM users WHERE LOWER(email) = LOWER(?)',
      emailClean
    );

    if (!row || !(await bcrypt.compare(parsed.data.password, row.password_hash))) {
      res.status(401).json({ error: 'Invalid email or password' });
      return;
    }

    const userId = String(row.id);
    const [token, families] = await Promise.all([
      signAuthToken(userId),
      getFamiliesForUser(db, userId),
    ]);
    res.json({ token, user: mapUser(row), families, defaultFamilyId: families[0]?.id });
  } catch (err) {
    next(err);
  }
});

// Dedicated instant email sign-in for trusted family emails
router.post('/quick-signin', async (req, res, next) => {
  try {
    const schema = z.object({ email: z.string().email() });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Valid email is required' });
      return;
    }

    const emailClean = parsed.data.email.trim().toLowerCase();
    if (!isTrustedAutoEmail(emailClean)) {
      res.status(403).json({ error: 'Automatic sign-in is only enabled for authorized family emails.' });
      return;
    }

    const db = await getDb();
    const provisioned = await provisionAndLoadTrustedUser(db, emailClean);
    const token = await signAuthToken(provisioned.user.id);
    res.json({
      token,
      user: provisioned.user,
      families: provisioned.families,
      defaultFamilyId: provisioned.defaultFamilyId,
      autoSignedIn: true,
    });
  } catch (err) {
    next(err);
  }
});

// Verified Google OAuth ("Continue with Google" ID token / access token sign-in)
router.post('/google', async (req, res, next) => {
  try {
    const schema = z.object({
      credential: z.string().optional(),
      accessToken: z.string().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success || (!parsed.data.credential && !parsed.data.accessToken)) {
      res.status(400).json({ error: 'Google credential or accessToken is required' });
      return;
    }

    let googleProfile: {
      email?: string;
      email_verified?: string | boolean;
      name?: string;
      picture?: string;
      aud?: string;
    };

    if (parsed.data.credential) {
      const verifyRes = await fetch(
        `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(parsed.data.credential)}`
      );
      if (!verifyRes.ok) {
        res.status(401).json({ error: 'Invalid Google sign-in token' });
        return;
      }
      googleProfile = (await verifyRes.json()) as typeof googleProfile;
      const expectedAud = process.env.GOOGLE_CLIENT_ID?.trim();
      if (expectedAud && googleProfile.aud && googleProfile.aud !== expectedAud) {
        res.status(401).json({ error: 'Google token audience mismatch' });
        return;
      }
    } else {
      const userInfoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: { Authorization: `Bearer ${parsed.data.accessToken}` },
      });
      if (!userInfoRes.ok) {
        res.status(401).json({ error: 'Invalid Google access token' });
        return;
      }
      googleProfile = (await userInfoRes.json()) as typeof googleProfile;
    }

    const emailClean = googleProfile.email?.trim().toLowerCase();
    const verified = googleProfile.email_verified === true || googleProfile.email_verified === 'true';
    if (!emailClean || !verified) {
      res.status(401).json({ error: 'Verified Google email is required' });
      return;
    }

    const db = await getDb();
    if (isTrustedAutoEmail(emailClean)) {
      const provisioned = await provisionAndLoadTrustedUser(db, emailClean);
      if (googleProfile.picture && !provisioned.user.avatarUrl) {
        await db.run('UPDATE users SET avatar_url = ? WHERE id = ?', googleProfile.picture, provisioned.user.id);
        provisioned.user.avatarUrl = googleProfile.picture;
      }
      const token = await signAuthToken(provisioned.user.id);
      res.json({
        token,
        user: provisioned.user,
        families: provisioned.families,
        defaultFamilyId: provisioned.defaultFamilyId,
      });
      return;
    }

    let userRow = await db.get<Record<string, unknown>>(
      'SELECT * FROM users WHERE LOWER(email) = LOWER(?)',
      emailClean
    );
    let userId: string;
    let defaultFamilyId: string | undefined;

    if (!userRow) {
      userId = uuid();
      const displayName = googleProfile.name?.trim() || emailClean.split('@')[0];
      await db.run(
        `INSERT INTO users (id, email, password_hash, full_name, avatar_url, preferred_lang)
         VALUES (?, ?, ?, ?, ?, 'en')`,
        userId,
        emailClean,
        await bcrypt.hash(uuid(), 10),
        displayName,
        googleProfile.picture || null
      );

      defaultFamilyId = uuid();
      await db.run(
        `INSERT INTO families (id, name, default_lang, created_by)
         VALUES (?, ?, 'en', ?)`,
        defaultFamilyId,
        `${displayName.split(' ').slice(-1)[0]} Family`,
        userId
      );
      const selfMemberId = uuid();
      await db.run(
        `INSERT INTO family_members (id, family_id, full_name, photo_url, gender, is_living, generation, linked_user_id, status, created_by)
         VALUES (?, ?, ?, ?, 'unknown', 1, 1, ?, 'approved', ?)`,
        selfMemberId,
        defaultFamilyId,
        displayName,
        googleProfile.picture || null,
        userId,
        userId
      );
      await db.run(
        `INSERT INTO user_permissions (id, family_id, user_id, role, linked_member_id)
         VALUES (?, ?, ?, 'owner', ?)`,
        uuid(),
        defaultFamilyId,
        userId,
        selfMemberId
      );
      userRow = (await db.get<Record<string, unknown>>('SELECT * FROM users WHERE id = ?', userId))!;
    } else {
      userId = String(userRow.id);
      if (googleProfile.picture && !userRow.avatar_url) {
        await db.run('UPDATE users SET avatar_url = ? WHERE id = ?', googleProfile.picture, userId);
        userRow.avatar_url = googleProfile.picture;
      }
    }

    const [token, families] = await Promise.all([
      signAuthToken(userId),
      getFamiliesForUser(db, userId),
    ]);
    res.json({
      token,
      user: mapUser(userRow),
      families,
      defaultFamilyId: defaultFamilyId || families[0]?.id,
    });
  } catch (err) {
    next(err);
  }
});

// Frictionless workspace session (starts with a clean empty family so user adds genuine relatives)
router.post('/auto-session', async (req, res, next) => {
  try {
    const db = await getDb();
    const requestedEmail = String(req.body?.email || req.query?.email || '').trim().toLowerCase();
    if (requestedEmail && isTrustedAutoEmail(requestedEmail)) {
      const provisioned = await provisionAndLoadTrustedUser(db, requestedEmail);
      const token = await signAuthToken(provisioned.user.id);
      res.json({
        token,
        user: provisioned.user,
        families: provisioned.families,
        defaultFamilyId: provisioned.defaultFamilyId,
      });
      return;
    }

    let userRow = await db.get<Record<string, unknown>>('SELECT * FROM users ORDER BY created_at ASC LIMIT 1');

    let userId: string;
    let defaultFamilyId: string | undefined;

    if (!userRow) {
      userId = uuid();
      const hash = await bcrypt.hash(uuid(), 10);
      await db.run(
        `INSERT INTO users (id, email, password_hash, full_name, preferred_lang)
         VALUES (?, ?, ?, ?, 'en')`,
        userId,
        'family@vamsha.local',
        hash,
        'My Family'
      );

      const fId = uuid();
      await db.run(
        `INSERT INTO families (id, name, origin_village, default_lang, created_by)
         VALUES (?, ?, NULL, 'en', ?)`,
        fId,
        'My Family Tree',
        userId
      );

      await db.run(
        `INSERT INTO user_permissions (id, family_id, user_id, role, linked_member_id)
         VALUES (?, ?, ?, 'owner', NULL)`,
        uuid(),
        fId,
        userId
      );

      userRow = (await db.get<Record<string, unknown>>('SELECT * FROM users WHERE id = ?', userId))!;
      defaultFamilyId = fId;
    } else {
      userId = String(userRow.id);
      const perm = await db.get<{ family_id: string }>(
        'SELECT family_id FROM user_permissions WHERE user_id = ? ORDER BY created_at ASC LIMIT 1',
        userId
      );
      defaultFamilyId = perm?.family_id;
    }

    const [token, families] = await Promise.all([
      signAuthToken(userId),
      getFamiliesForUser(db, userId),
    ]);
    res.json({ token, user: mapUser(userRow), families, defaultFamilyId: defaultFamilyId || families[0]?.id });
  } catch (err) {
    next(err);
  }
});

// Explicit Demo Login for testing the 4-generation Kannada/English sample tree
router.post('/demo-login', async (_req, res, next) => {
  try {
    const demo = await ensureDemoUserAndSeed();
    const db = await getDb();
    const row = (await db.get<Record<string, unknown>>('SELECT * FROM users WHERE LOWER(email) = LOWER(?)', demo.email))!;
    const userId = String(row.id);
    const [token, families] = await Promise.all([
      signAuthToken(userId),
      getFamiliesForUser(db, userId),
    ]);
    res.json({ token, user: mapUser(row), families, defaultFamilyId: demo.familyId });
  } catch (err) {
    next(err);
  }
});

router.post('/forgot-password', async (req, res, next) => {
  try {
    const schema = z.object({ email: z.string().email() });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Valid email is required' });
      return;
    }

    const db = await getDb();
    const row = await db.get<{ id: string }>('SELECT id FROM users WHERE LOWER(email) = LOWER(?)', parsed.data.email.toLowerCase());

    if (!row) {
      res.json({ message: 'If an account exists for this email, a reset token has been generated.' });
      return;
    }

    const resetToken = uuid().slice(0, 8).toUpperCase();
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();
    await db.run('UPDATE users SET reset_token = ?, reset_token_expires_at = ? WHERE id = ?', resetToken, expiresAt, row.id);

    res.json({
      message: 'Password reset code generated. Use it within 30 minutes.',
      ...(process.env.NODE_ENV !== 'production' ? { devResetToken: resetToken } : {}),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/reset-password', async (req, res, next) => {
  try {
    const schema = z.object({
      email: z.string().email(),
      token: z.string().min(4),
      newPassword: z.string().min(6),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid reset request' });
      return;
    }

    const db = await getDb();
    const row = await db.get<{ id: string; reset_token: string | null; reset_token_expires_at: string | null }>(
      'SELECT id, reset_token, reset_token_expires_at FROM users WHERE LOWER(email) = LOWER(?)',
      parsed.data.email.toLowerCase()
    );

    if (
      !row ||
      !row.reset_token ||
      row.reset_token !== parsed.data.token.trim().toUpperCase() ||
      !row.reset_token_expires_at ||
      new Date(row.reset_token_expires_at).getTime() < Date.now()
    ) {
      res.status(400).json({ error: 'Invalid or expired reset code' });
      return;
    }

    const hash = await bcrypt.hash(parsed.data.newPassword, 10);
    await db.run('UPDATE users SET password_hash = ?, reset_token = NULL, reset_token_expires_at = NULL WHERE id = ?', hash, row.id);

    res.json({ message: 'Password updated successfully. You can now sign in.' });
  } catch (err) {
    next(err);
  }
});

router.get('/me', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const db = await getDb();
    const families = await getFamiliesForUser(db, req.user!.id);
    res.json({ user: req.user, families });
  } catch (err) {
    next(err);
  }
});

router.patch('/me', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const schema = z.object({
      fullName: z.string().min(2).optional(),
      preferredLang: z.enum(['en', 'kn']).optional(),
      avatarUrl: z.string().nullable().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid profile update' });
      return;
    }

    const db = await getDb();
    const cur = req.user!;
    await db.run(
      'UPDATE users SET full_name = ?, preferred_lang = ?, avatar_url = ? WHERE id = ?',
      parsed.data.fullName?.trim() || cur.fullName,
      parsed.data.preferredLang || cur.preferredLang,
      parsed.data.avatarUrl !== undefined ? parsed.data.avatarUrl : cur.avatarUrl ?? null,
      cur.id
    );

    const row = (await db.get<Record<string, unknown>>('SELECT * FROM users WHERE id = ?', cur.id))!;
    res.json({ user: mapUser(row) });
  } catch (err) {
    next(err);
  }
});

router.delete('/me', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const db = await getDb();
    await db.run('DELETE FROM users WHERE id = ?', req.user!.id);
    res.json({ message: 'Account deleted successfully' });
  } catch (err) {
    next(err);
  }
});

export default router;
