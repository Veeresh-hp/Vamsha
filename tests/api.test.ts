import { beforeAll, describe, expect, it } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import http from 'node:http';
import { resetDbForTests, runMigrations } from '../server/db/database';
import { createApp } from '../server/index';

let baseUrl = '';
let server: http.Server;

async function req(path: string, options: RequestInit = {}, token?: string) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${path}`, { ...options, headers });
  const data = await res.json();
  return { status: res.status, data };
}

describe('Vamsha Backend API Integration', () => {
  beforeAll(async () => {
    const db = new DatabaseSync(':memory:');
    db.exec('PRAGMA foreign_keys = ON;');
    runMigrations(db);
    resetDbForTests(db);

    const app = createApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, () => {
        const addr = server.address() as { port: number };
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  it('registers a user with a clean empty family, creates members, prevents cycles, and computes relationships', async () => {
    const signup = await req('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify({
        email: 'ananya@test.com',
        password: 'Password123',
        fullName: 'Ananya Hegde',
        familyName: 'Hegde Family',
      }),
    });
    expect(signup.status).toBe(201);
    const token = signup.data.token as string;
    const famId = signup.data.defaultFamilyId as string;

    // Verify clean tree starts with only the user's own profile (no hardcoded demo members!)
    const initialMembers = await req(`/api/families/${famId}/members`, {}, token);
    expect(initialMembers.status).toBe(200);
    expect(initialMembers.data.members.length).toBe(1);
    const selfId = initialMembers.data.members[0].id;

    // Add Father and Father's Elder Brother
    const fatherRes = await req(
      `/api/families/${famId}/members`,
      {
        method: 'POST',
        body: JSON.stringify({
          fullName: 'Ganesh Hegde',
          gender: 'male',
          dateOfBirth: '1970-03-10',
          childIds: [selfId],
        }),
      },
      token
    );
    expect(fatherRes.status).toBe(201);
    const fatherId = fatherRes.data.member.id;

    const gfRes = await req(
      `/api/families/${famId}/members`,
      {
        method: 'POST',
        body: JSON.stringify({
          fullName: 'Subraya Hegde',
          gender: 'male',
          dateOfBirth: '1940-01-01',
          childIds: [fatherId],
        }),
      },
      token
    );
    const gfId = gfRes.data.member.id;

    const uncleRes = await req(
      `/api/families/${famId}/members`,
      {
        method: 'POST',
        body: JSON.stringify({
          fullName: 'Ramesh Hegde',
          gender: 'male',
          dateOfBirth: '1965-02-01',
          fatherId: gfId,
        }),
      },
      token
    );
    const uncleId = uncleRes.data.member.id;

    // Prevent impossible ancestor cycle (self as parent of grandfather)
    const cycleRes = await req(
      `/api/families/${famId}/relationships`,
      {
        method: 'POST',
        body: JSON.stringify({
          memberAId: selfId,
          memberBId: gfId,
          type: 'parent_child',
        }),
      },
      token
    );
    expect(cycleRes.status).toBe(400);

    // Relationship finder API
    const relRes = await req(
      `/api/families/${famId}/relationship-finder?fromId=${selfId}&toId=${uncleId}`,
      {},
      token
    );
    expect(relRes.status).toBe(200);
    expect(relRes.data.result.labelKn).toBe('ತಂದೆಯ ಅಣ್ಣ');

    // Create read-only share link & verify private fields are redacted
    const shareCreate = await req(
      `/api/families/${famId}/shares`,
      { method: 'POST', body: JSON.stringify({ label: 'Public Test' }) },
      token
    );
    expect(shareCreate.status).toBe(201);
    const publicRes = await req(`/api/public/share/${shareCreate.data.share.token}`);
    expect(publicRes.status).toBe(200);
    expect(publicRes.data.members.every((m: any) => m.email === null && m.phone === null)).toBe(true);
  });

  it('supports demo-login and frictionless auto-session endpoints', async () => {
    const auto = await req('/api/auth/auto-session', { method: 'POST' });
    expect(auto.status).toBe(200);
    expect(auto.data.token).toBeTruthy();

    const demo = await req('/api/auth/demo-login', { method: 'POST' });
    expect(demo.status).toBe(200);
    expect(demo.data.token).toBeTruthy();

    const dash = await req(`/api/families/${demo.data.defaultFamilyId}/dashboard`, {}, demo.data.token);
    expect(dash.status).toBe(200);
    expect(dash.data.stats.totalGenerations).toBe(5);
    expect(dash.data.stats.totalMembers).toBeGreaterThan(20);
  });

  it('supports instant passwordless auto-signin for trusted family emails and grants veereshhp2004 admin role', async () => {
    const adminLogin = await req('/api/auth/quick-signin', {
      method: 'POST',
      body: JSON.stringify({ email: 'veereshhp2004@gmail.com' }),
    });
    expect(adminLogin.status).toBe(200);
    expect(adminLogin.data.token).toBeTruthy();
    expect(adminLogin.data.families.length).toBeGreaterThan(0);
    expect(adminLogin.data.families[0].role).toBe('owner');

    const supLogin = await req('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'suprithahp04@gmail.com' }),
    });
    expect(supLogin.status).toBe(200);
    expect(supLogin.data.autoSignedIn).toBe(true);

    const blocked = await req('/api/auth/quick-signin', {
      method: 'POST',
      body: JSON.stringify({ email: 'random-stranger@example.com' }),
    });
    expect(blocked.status).toBe(403);

    const standardStep1 = await req('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'random-stranger@example.com' }),
    });
    expect(standardStep1.status).toBe(200);
    expect(standardStep1.data.requiresPassword).toBe(true);

    // Verify Voice Stories, Bulk CSV Import, and Pending Approval workflow
    const famId = adminLogin.data.defaultFamilyId as string;
    const bulkRes = await req(
      `/api/families/${famId}/members/bulk-import`,
      {
        method: 'POST',
        body: JSON.stringify({
          rows: [
            { fullName: 'Rudrappa H P', gender: 'male', currentLocation: 'Davangere', generation: 1 },
            { fullName: 'Shankarappa H P', gender: 'male', currentLocation: 'Davangere', fatherName: 'Rudrappa H P' },
          ],
        }),
      },
      adminLogin.data.token
    );
    expect(bulkRes.status).toBe(201);
    expect(bulkRes.data.importedCount).toBe(2);
    expect(bulkRes.data.linkedCount).toBe(1);

    const famMembers = await req(`/api/families/${famId}/members`, {}, adminLogin.data.token);
    const rudrappa = famMembers.data.members.find((m: any) => m.fullName === 'Rudrappa H P');
    expect(rudrappa).toBeTruthy();

    const voiceRes = await req(
      `/api/families/${famId}/members/${rudrappa.id}/voice-stories`,
      {
        method: 'POST',
        body: JSON.stringify({
          title: 'Davangere Story',
          language: 'kn',
          audioUrl: '/uploads/sample.webm',
          durationSeconds: 18,
        }),
      },
      adminLogin.data.token
    );
    expect(voiceRes.status).toBe(201);
    const voiceList = await req(
      `/api/families/${famId}/members/${rudrappa.id}/voice-stories`,
      {},
      adminLogin.data.token
    );
    expect(voiceList.data.stories.length).toBe(1);

    // Editor proposes a pending member and notifies Admin
    const propRes = await req(
      `/api/families/${famId}/members`,
      {
        method: 'POST',
        body: JSON.stringify({
          fullName: 'Pending Cousin',
          gender: 'female',
          submitForApproval: true,
        }),
      },
      supLogin.data.token
    );
    expect(propRes.status).toBe(201);
    expect(propRes.data.pendingApproval).toBe(true);

    const adminOverview = await req(`/api/families/${famId}/admin`, {}, adminLogin.data.token);
    expect(adminOverview.data.pendingMembers.some((m: any) => m.fullName === 'Pending Cousin')).toBe(true);
  });
});
