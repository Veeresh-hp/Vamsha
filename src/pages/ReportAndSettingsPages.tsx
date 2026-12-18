import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { jsPDF } from 'jspdf';
import {
  Activity,
  AlertTriangle,
  Bell,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  FileSpreadsheet,
  FileText,
  Languages,
  Lock,
  Mail,
  Plus,
  Printer,
  Settings,
  Share2,
  Shield,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type {
  ActivityLog,
  CustomKinshipTerms,
  FamilyBranch,
  FamilyEvent,
  FamilyMember,
  FamilyRole,
  Invitation,
  MissingInfoIssue,
  NotificationItem,
  Relationship,
  ShareLink,
  UserPermission,
} from '../../shared/types';
import { computeGenerations } from '../../shared/relationshipEngine';
import { useApp } from '../context/AppContext';
import { getT } from '../i18n/translations';
import { apiRequest, cachedGet, getCachedResponse, getStoredToken } from '../lib/api';
import { toStorageIso } from '../lib/dateFormat';
import {
  Avatar,
  Badge,
  Button,
  Card,
  Input,
  LocationSuggestInput,
  Modal,
  Select,
  Skeleton,
  Textarea,
} from '../components/ui';

function parseCsvLines(text: string): string[][] {
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  return lines.map((line) => {
    const cells: string[] = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === ',' && !inQuotes) {
        cells.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    cells.push(cur.trim());
    return cells;
  });
}

export const HeritageReportPage: React.FC = () => {
  const { activeFamily, lang, notify } = useApp();
  const isKn = lang === 'kn';
  const [members, setMembers] = useState<FamilyMember[]>([]);
  const [relationships, setRelationships] = useState<Relationship[]>([]);
  const [branches, setBranches] = useState<FamilyBranch[]>([]);
  const [events, setEvents] = useState<FamilyEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [importOpen, setImportOpen] = useState(false);
  const [csvText, setCsvText] = useState('');
  const [importingCsv, setImportingCsv] = useState(false);

  useEffect(() => {
    if (!activeFamily) return;
    const mPath = `/api/families/${activeFamily.id}/members`;
    const bPath = `/api/families/${activeFamily.id}/branches`;
    const ePath = `/api/families/${activeFamily.id}/events`;
    const cM = getCachedResponse<{ members: FamilyMember[]; relationships: Relationship[] }>(mPath);
    const cB = getCachedResponse<{ branches: FamilyBranch[] }>(bPath);
    const cE = getCachedResponse<{ events: FamilyEvent[] }>(ePath);
    if (cM && cB && cE) {
      setMembers(cM.members);
      setRelationships(cM.relationships);
      setBranches(cB.branches);
      setEvents(cE.events);
      setLoading(false);
    } else {
      setLoading(true);
    }
    Promise.all([
      cachedGet<{ members: FamilyMember[]; relationships: Relationship[] }>(mPath),
      cachedGet<{ branches: FamilyBranch[] }>(bPath),
      cachedGet<{ events: FamilyEvent[] }>(ePath),
    ])
      .then(([mRes, bRes, eRes]) => {
        setMembers(mRes.members);
        setRelationships(mRes.relationships);
        setBranches(bRes.branches);
        setEvents(eRes.events);
      })
      .finally(() => setLoading(false));
  }, [activeFamily]);

  const gens = computeGenerations(members, relationships);
  const byGen = new Map<number, FamilyMember[]>();
  for (const m of members) {
    const g = gens.get(m.id) ?? m.generation ?? 1;
    const arr = byGen.get(g) || [];
    arr.push(m);
    byGen.set(g, arr);
  }
  const genNumbers = Array.from(byGen.keys()).sort((a, b) => a - b);

  const exportCsv = async () => {
    if (!activeFamily) return;
    const res = await fetch(`/api/families/${activeFamily.id}/export/csv`, {
      headers: { Authorization: `Bearer ${getStoredToken()}` },
    });
    const text = await res.text();
    const blob = new Blob([text], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeFamily.name}-members.csv`;
    a.click();
    notify('CSV exported');
  };

  const exportPdfReport = () => {
    const pdf = new jsPDF({ unit: 'pt', format: 'a4' });
    let y = 48;
    pdf.setFontSize(18);
    pdf.text(`${activeFamily?.name || 'Vamsha'} – Family Heritage Report`, 40, y);
    y += 22;
    pdf.setFontSize(10);
    pdf.text(`Origin: ${activeFamily?.originVillage || 'N/A'} | Members: ${members.length} | Generations: ${genNumbers.length}`, 40, y);
    y += 24;

    for (const g of genNumbers) {
      if (y > 760) {
        pdf.addPage();
        y = 48;
      }
      pdf.setFontSize(13);
      pdf.text(`Generation ${g}`, 40, y);
      y += 16;
      pdf.setFontSize(10);
      for (const m of byGen.get(g) || []) {
        if (y > 780) {
          pdf.addPage();
          y = 48;
        }
        const line = `• ${m.fullName} (${m.gender}) ${m.dateOfBirth ? `b. ${m.dateOfBirth}` : ''} ${m.currentLocation ? `- ${m.currentLocation}` : ''}`;
        pdf.text(line, 52, y);
        y += 14;
      }
      y += 10;
    }

    pdf.save(`${activeFamily?.name || 'vamsha'}-heritage-report.pdf`);
    notify('Heritage report PDF generated');
  };

  const exportPosterPdf = () => {
    const pdf = new jsPDF({ unit: 'pt', format: 'a3', orientation: 'landscape' });
    const pageW = pdf.internal.pageSize.getWidth();
    const pageH = pdf.internal.pageSize.getHeight();

    pdf.setFillColor(248, 247, 242);
    pdf.rect(0, 0, pageW, pageH, 'F');
    pdf.setFillColor(25, 61, 50);
    pdf.rect(0, 0, pageW, 74, 'F');
    pdf.setDrawColor(196, 164, 106);
    pdf.setLineWidth(2);
    pdf.line(0, 74, pageW, 74);

    pdf.setTextColor(255, 255, 255);
    pdf.setFontSize(22);
    pdf.text(`${activeFamily?.name || 'Vamsha'} — Family Constellation Poster`, 40, 36);
    pdf.setFontSize(11);
    pdf.text(
      `${activeFamily?.originVillage ? `${activeFamily.originVillage} • ` : ''}${members.length} Family Members • ${genNumbers.length} Generations`,
      40,
      58
    );

    let y = 104;
    for (const g of genNumbers) {
      const list = byGen.get(g) || [];
      if (y > pageH - 110) {
        pdf.addPage('a3', 'landscape');
        pdf.setFillColor(248, 247, 242);
        pdf.rect(0, 0, pageW, pageH, 'F');
        y = 48;
      }

      pdf.setTextColor(25, 61, 50);
      pdf.setFontSize(13);
      pdf.text(`GENERATION ${g}`, 40, y);
      y += 12;

      const cardW = 160;
      const cardH = 54;
      const gap = 14;
      const cols = Math.max(1, Math.floor((pageW - 80 + gap) / (cardW + gap)));

      list.forEach((m, idx) => {
        const col = idx % cols;
        if (idx > 0 && col === 0) {
          y += cardH + 12;
          if (y > pageH - 80) {
            pdf.addPage('a3', 'landscape');
            pdf.setFillColor(248, 247, 242);
            pdf.rect(0, 0, pageW, pageH, 'F');
            y = 48;
          }
        }
        const x = 40 + col * (cardW + gap);
        pdf.setFillColor(255, 255, 255);
        pdf.setDrawColor(193, 200, 195);
        pdf.setLineWidth(1);
        pdf.roundedRect(x, y, cardW, cardH, 8, 8, 'FD');

        pdf.setTextColor(37, 41, 35);
        pdf.setFontSize(10);
        pdf.text(m.fullName.slice(0, 24), x + 10, y + 19);

        pdf.setTextColor(65, 72, 69);
        pdf.setFontSize(8);
        const year = m.dateOfBirth ? m.dateOfBirth.slice(0, 4) : '';
        const meta = [year, m.currentLocation || m.nativePlace].filter(Boolean).join(' • ');
        pdf.text(meta.slice(0, 28) || (m.isLiving ? 'Living' : 'Deceased'), x + 10, y + 34);
        if (m.occupation) {
          pdf.text(m.occupation.slice(0, 28), x + 10, y + 45);
        }
      });

      y += cardH + 26;
    }

    pdf.save(`${activeFamily?.name || 'vamsha'}-A3-poster.pdf`);
    notify('A3 Wall-Poster PDF exported');
  };

  const downloadCsvTemplate = () => {
    const sample = [
      'Full Name,Gender,Date of Birth,Current Location,Native Place,Occupation,Blood Group,Phone,Generation,Father Name,Mother Name,Spouse Name',
      'Veerappa H P,male,10/05/1942,Davangere,Davangere,Agriculturist,O+,,1,,,Nirmala H P',
      'Nirmala H P,female,15/08/1947,Davangere,Davangere,Homemaker,A+,,1,,,Veerappa H P',
      'Rajashekharappa H P,male,03/10/1967,Davangere,Davangere,Teacher,B+,,2,Veerappa H P,Nirmala H P,Vidya H P',
    ].join('\n');
    const blob = new Blob([sample], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'vamsha-import-template.csv';
    a.click();
  };

  const handleBulkCsvImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeFamily || !csvText.trim()) return;
    const grid = parseCsvLines(csvText);
    if (grid.length < 2) {
      notify('Include a header row and at least 1 family member row.', 'error');
      return;
    }
    const headers = grid[0].map((h) => h.toLowerCase());
    const colIdx = (needle: string) => headers.findIndex((h) => h.includes(needle));
    const iName = colIdx('full name') >= 0 ? colIdx('full name') : colIdx('name');
    if (iName < 0) {
      notify('CSV must include a "Full Name" column.', 'error');
      return;
    }

    const rows = grid
      .slice(1)
      .map((cols) => {
        const val = (idx: number) => (idx >= 0 ? (cols[idx] || '').trim() : '');
        const fullName = val(iName);
        if (!fullName) return null;
        const rawGender = val(colIdx('gender')).toLowerCase();
        const gender =
          rawGender === 'male' || rawGender === 'm'
            ? 'male'
            : rawGender === 'female' || rawGender === 'f'
              ? 'female'
              : rawGender === 'other'
                ? 'other'
                : 'unknown';
        const genRaw = val(colIdx('generation'));
        const genNum = genRaw && /^\d+$/.test(genRaw) ? Number(genRaw) : null;
        return {
          fullName,
          gender,
          dateOfBirth: toStorageIso(val(colIdx('birth'))),
          currentLocation: val(colIdx('current')) || val(colIdx('city')) || null,
          nativePlace: val(colIdx('native')) || val(colIdx('village')) || null,
          occupation: val(colIdx('occupation')) || null,
          bloodGroup: val(colIdx('blood')) || null,
          phone: val(colIdx('phone')) || null,
          generation: genNum,
          fatherName: val(colIdx('father')) || null,
          motherName: val(colIdx('mother')) || null,
          spouseName: val(colIdx('spouse')) || null,
        };
      })
      .filter((r): r is NonNullable<typeof r> => Boolean(r));

    if (rows.length === 0) {
      notify('No valid member rows found in CSV.', 'error');
      return;
    }

    setImportingCsv(true);
    try {
      const res = await apiRequest<{ importedCount: number; linkedCount: number }>(
        `/api/families/${activeFamily.id}/members/bulk-import`,
        { method: 'POST', body: JSON.stringify({ rows }) }
      );
      notify(`Imported ${res.importedCount} member(s) and linked ${res.linkedCount} connection(s)!`);
      setImportOpen(false);
      setCsvText('');
      const [mRes, bRes, eRes] = await Promise.all([
        apiRequest<{ members: FamilyMember[]; relationships: Relationship[] }>(`/api/families/${activeFamily.id}/members`),
        apiRequest<{ branches: FamilyBranch[] }>(`/api/families/${activeFamily.id}/branches`),
        apiRequest<{ events: FamilyEvent[] }>(`/api/families/${activeFamily.id}/events`),
      ]);
      setMembers(mRes.members);
      setRelationships(mRes.relationships);
      setBranches(bRes.branches);
      setEvents(eRes.events);
    } catch (err: any) {
      notify(err.message, 'error');
    } finally {
      setImportingCsv(false);
    }
  };

  if (loading) return <Skeleton className="mx-auto max-w-5xl h-96 rounded-2xl" />;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="no-print flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FFEFD7] px-3 py-0.5 text-xs font-medium text-[#412D00]">
            <FileText className="h-3.5 w-3.5 text-[#9A7A3E]" /> Archive Export
          </span>
          <h1 className="font-editorial mt-2 text-3xl font-semibold text-[#252923] sm:text-4xl dark:text-white">
            {isKn ? 'ಕುಟುಂಬ ಇತಿಹಾಸ ವರದಿ' : 'Family Heritage Report'}
          </h1>
          <p className="mt-1 text-sm text-[#414845] dark:text-[#C1C8C3]">
            Complete chronological &amp; generational family heritage archive.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {activeFamily?.role !== 'viewer' && (
            <Button variant="outline" size="sm" onClick={() => setImportOpen(true)}>
              <Upload className="h-4 w-4" /> Import CSV
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={exportCsv}>
            <FileSpreadsheet className="h-4 w-4" /> Export CSV
          </Button>
          <Button variant="outline" size="sm" onClick={exportPosterPdf}>
            <Download className="h-4 w-4" /> A3 Poster PDF
          </Button>
          <Button variant="outline" size="sm" onClick={exportPdfReport}>
            <Download className="h-4 w-4" /> Report PDF
          </Button>
          <Button size="sm" onClick={() => window.print()}>
            <Printer className="h-4 w-4" /> Print Report
          </Button>
        </div>
      </div>

      <Modal open={importOpen} onClose={() => setImportOpen(false)} title="Bulk Import Relatives via CSV" maxWidth="max-w-xl">
        <form onSubmit={handleBulkCsvImport} className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#F5F4EF] p-3 text-xs dark:bg-[#1E2722]">
            <span className="text-[#414845] dark:text-[#C1C8C3]">
              Upload a CSV or paste rows below. Father, Mother &amp; Spouse names are auto-linked.
            </span>
            <button
              type="button"
              onClick={downloadCsvTemplate}
              className="font-semibold text-[#193D32] hover:underline cursor-pointer dark:text-[#A5B9A5]"
            >
              Download Sample CSV
            </button>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#C1C8C3] px-4 py-2 text-xs font-semibold hover:border-[#193D32]">
            <Upload className="h-3.5 w-3.5 text-[#193D32]" /> Choose .csv file
            <input
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={async (ev) => {
                const f = ev.target.files?.[0];
                if (f) setCsvText(await f.text());
              }}
            />
          </label>
          <Textarea
            label="CSV Content"
            rows={7}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            placeholder="Full Name,Gender,Date of Birth,Current Location,Native Place,Generation,Father Name,Mother Name,Spouse Name"
            required
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setImportOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={importingCsv}>
              Import Family Members
            </Button>
          </div>
        </form>
      </Modal>

      <Card className="p-8 space-y-8">
        <div className="border-b border-[#C1C8C3]/50 pb-6 dark:border-[#2A352E]">
          <span className="inline-block rounded-full bg-[#FFEFD7] px-3 py-0.5 text-xs font-medium text-[#412D00]">
            Vamsha Family Heritage Document
          </span>
          <h2 className="font-editorial mt-2 text-3xl font-semibold">{activeFamily?.name}</h2>
          <p className="font-mono-heritage mt-1 text-xs text-[#414845] dark:text-[#A5B9A5]">
            Origin: {activeFamily?.originVillage || '—'} • {members.length} Members • {genNumbers.length} Generations •{' '}
            {branches.length} Branches
          </p>
          {activeFamily?.description && (
            <p className="mt-3 text-sm text-[#414845] dark:text-[#C1C8C3]">{activeFamily.description}</p>
          )}
        </div>

        {genNumbers.map((g) => (
          <div key={g} className="space-y-3">
            <h3 className="font-editorial text-2xl font-semibold text-[#193D32] dark:text-[#E2F6E1]">
              Generation {g}
            </h3>
            <div className="grid gap-3 sm:grid-cols-2">
              {(byGen.get(g) || []).map((m) => (
                <div
                  key={m.id}
                  className="flex items-start gap-3 rounded-2xl border border-[#C1C8C3]/60 bg-[#F5F4EF] p-3.5 dark:border-[#2E3A33] dark:bg-[#1E2722]"
                >
                  <Avatar name={m.fullName} src={m.photoUrl} gender={m.gender} size="md" />
                  <div className="text-xs space-y-0.5">
                    <div className="font-bold text-sm">{m.fullName}</div>
                    <div className="font-mono-heritage text-[#414845] dark:text-[#A5B9A5]">
                      {[m.dateOfBirth ? `Born ${m.dateOfBirth}` : null, m.dateOfDeath ? `Died ${m.dateOfDeath}` : null]
                        .filter(Boolean)
                        .join(' • ')}
                    </div>
                    <div className="text-[#414845] dark:text-[#C1C8C3]">
                      {[m.occupation, m.currentLocation || m.nativePlace].filter(Boolean).join(' • ')}
                    </div>
                    {m.biography && <p className="pt-1 text-[#414845] dark:text-[#C1C8C3]">{m.biography}</p>}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}

        {events.length > 0 && (
          <div className="space-y-3 border-t border-[#C1C8C3]/50 pt-6 dark:border-[#2A352E]">
            <h3 className="font-editorial text-2xl font-semibold">Recorded Historical Milestones</h3>
            <ul className="space-y-2 text-sm">
              {events.map((ev) => (
                <li key={ev.id}>
                  <span className="font-mono-heritage font-semibold text-[#193D32] dark:text-[#A5B9A5]">
                    {ev.eventDate}
                  </span>{' '}
                  — {ev.title} {ev.location ? `(${ev.location})` : ''}
                </li>
              ))}
            </ul>
          </div>
        )}
      </Card>
    </div>
  );
};

/**
 * Reusable Member Permissions & Invitations Panel used inside both FamilySettingsPage and UserManagementPage
 */
const PermissionsPanel: React.FC = () => {
  const { activeFamily, refreshFamilies, lang, notify } = useApp();
  const isKn = lang === 'kn';
  const [permissions, setPermissions] = useState<UserPermission[]>([]);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [members, setMembers] = useState<FamilyMember[]>([]);
  const [loading, setLoading] = useState(true);

  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<FamilyRole>('editor');
  const [inviteMemberId, setInviteMemberId] = useState('');

  const load = async () => {
    if (!activeFamily) return;
    setLoading(true);
    try {
      const [uRes, mRes] = await Promise.all([
        apiRequest<{ permissions: UserPermission[]; invitations: Invitation[] }>(`/api/families/${activeFamily.id}/users`),
        apiRequest<{ members: FamilyMember[] }>(`/api/families/${activeFamily.id}/members`),
      ]);
      setPermissions(uRes.permissions);
      setInvitations(uRes.invitations);
      setMembers(mRes.members);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeFamily?.id]);

  const sendInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeFamily) return;
    try {
      await apiRequest(`/api/families/${activeFamily.id}/invitations`, {
        method: 'POST',
        body: JSON.stringify({ email: inviteEmail, role: inviteRole, linkedMemberId: inviteMemberId || null }),
      });
      setInviteEmail('');
      notify('Invitation link generated!');
      load();
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  const updatePerm = async (permId: string, role: FamilyRole, linkedMemberId: string | null) => {
    if (!activeFamily) return;
    await apiRequest(`/api/families/${activeFamily.id}/permissions/${permId}`, {
      method: 'PATCH',
      body: JSON.stringify({ role, linkedMemberId }),
    });
    await refreshFamilies(activeFamily.id);
    notify('Member permission updated');
    load();
  };

  if (loading) return <Skeleton className="h-64 w-full rounded-2xl" />;
  const isAdmin = activeFamily?.role === 'owner' || activeFamily?.role === 'admin';

  return (
    <div className="space-y-6">
      {isAdmin && (
        <div className="rounded-3xl border border-[#C1C8C3]/60 bg-white p-6 space-y-4 dark:border-[#2A352E] dark:bg-[#171E1A]">
          <h2 className="font-editorial text-2xl font-semibold flex items-center gap-2 text-[#252923] dark:text-white">
            <UserPlus className="h-5 w-5 text-[#193D32] dark:text-[#A5B9A5]" />
            {isKn ? 'ಕುಟುಂಬ ಸದಸ್ಯರನ್ನು ಆಹ್ವಾನಿಸಿ' : 'Invite Family Member'}
          </h2>
          <form onSubmit={sendInvite} className="grid gap-3 sm:grid-cols-4 items-end">
            <Input
              label="Relative's Email *"
              type="email"
              required
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="relative@family.com"
            />
            <Select label="Permission Role" value={inviteRole} onChange={(e) => setInviteRole(e.target.value as FamilyRole)}>
              <option value="admin">Family Admin</option>
              <option value="editor">Editor</option>
              <option value="viewer">Viewer (Read-Only)</option>
            </Select>
            <Select label="Link to Member Profile" value={inviteMemberId} onChange={(e) => setInviteMemberId(e.target.value)}>
              <option value="">— Optional —</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.fullName}
                </option>
              ))}
            </Select>
            <Button type="submit">Generate Invite Link</Button>
          </form>
        </div>
      )}

      <div className="rounded-3xl border border-[#C1C8C3]/60 bg-white p-6 space-y-4 dark:border-[#2A352E] dark:bg-[#171E1A]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-editorial text-2xl font-semibold text-[#252923] dark:text-white">
              {isKn ? 'ಸದಸ್ಯರ ಅನುಮತಿಗಳು ಮತ್ತು ಪ್ರೊಫೈಲ್ ಲಿಂಕ್' : 'Member Permissions & Linked Profiles'}
            </h2>
            <p className="text-xs text-[#414845] dark:text-[#A5B9A5]">
              Assign Owner, Admin, Editor, or Viewer roles and link each user to their tree node for “You” kinship perspective.
            </p>
          </div>
          <span className="rounded-full bg-[#E2F6E1] px-3 py-1 text-xs font-medium text-[#12362C]">
            {permissions.length} Collaborator(s)
          </span>
        </div>

        <div className="space-y-2.5">
          {permissions.map((p) => (
            <div
              key={p.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#C1C8C3]/50 bg-[#F5F4EF] p-4 dark:border-[#2E3A33] dark:bg-[#1E2722]"
            >
              <div className="flex items-center gap-3">
                <Avatar name={p.userName || 'User'} size="md" />
                <div>
                  <div className="font-semibold text-sm text-[#252923] dark:text-white">{p.userName}</div>
                  <div className="font-mono-heritage text-xs text-[#414845] dark:text-[#A5B9A5]">{p.userEmail}</div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {isAdmin ? (
                  <>
                    <select
                      value={p.role}
                      disabled={p.role === 'owner'}
                      onChange={(e) => updatePerm(p.id, e.target.value as FamilyRole, p.linkedMemberId || null)}
                      className="rounded-full border border-[#C1C8C3] bg-white px-3.5 py-1.5 text-xs font-semibold dark:border-[#2E3A33] dark:bg-[#171E1A]"
                    >
                      <option value="owner">Family Owner</option>
                      <option value="admin">Family Admin</option>
                      <option value="editor">Editor</option>
                      <option value="viewer">Viewer</option>
                    </select>
                    <select
                      value={p.linkedMemberId || ''}
                      onChange={(e) => updatePerm(p.id, p.role, e.target.value || null)}
                      className="rounded-full border border-[#C1C8C3] bg-white px-3.5 py-1.5 text-xs font-medium dark:border-[#2E3A33] dark:bg-[#171E1A]"
                    >
                      <option value="">No Linked Tree Profile</option>
                      {members.map((m) => (
                        <option key={m.id} value={m.id}>
                          Linked: {m.fullName}
                        </option>
                      ))}
                    </select>
                  </>
                ) : (
                  <span className="rounded-full bg-[#E2F6E1] px-3 py-1 text-xs font-semibold capitalize text-[#12362C]">
                    {p.role}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {invitations.length > 0 && (
        <div className="rounded-3xl border border-[#C1C8C3]/60 bg-white p-6 space-y-3 dark:border-[#2A352E] dark:bg-[#171E1A]">
          <h2 className="font-editorial text-xl font-semibold text-[#252923] dark:text-white">
            Pending &amp; Sent Invitations
          </h2>
          {invitations.map((inv) => {
            const link = `${window.location.origin}/invite/${inv.token}`;
            return (
              <div
                key={inv.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#F5F4EF] p-3.5 text-xs dark:bg-[#1E2722]"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-[#252923] dark:text-white">{inv.email}</span>
                  <span className="rounded-full bg-[#E2F6E1] px-2.5 py-0.5 font-medium text-[#12362C]">{inv.role}</span>
                  <span className="rounded-full bg-[#FFEFD7] px-2.5 py-0.5 font-medium text-[#412D00]">{inv.status}</span>
                </div>
                {inv.status === 'pending' && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      navigator.clipboard?.writeText(link);
                      notify('Invitation link copied!');
                    }}
                  >
                    <Copy className="h-3 w-3" /> Copy Invite Link
                  </Button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export const FamilySettingsPage: React.FC = () => {
  const { user, activeFamily, refreshFamilies, lang, notify } = useApp();
  const isKn = lang === 'kn';
  const [searchParams] = useSearchParams();

  const [permissions, setPermissions] = useState<UserPermission[]>([]);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [members, setMembers] = useState<FamilyMember[]>([]);
  const [shares, setShares] = useState<ShareLink[]>([]);
  const [loading, setLoading] = useState(true);

  const [name, setName] = useState('');
  const [surname, setSurname] = useState('');
  const [originVillage, setOriginVillage] = useState('');
  const [description, setDescription] = useState('');
  const [isPublic, setIsPublic] = useState(false);
  const [kinshipTerms, setKinshipTerms] = useState<CustomKinshipTerms>({});

  // Language & Privacy Preference Toggles (persisted in customKinshipTerms JSON)
  const [bilingualKinship, setBilingualKinship] = useState(true);
  const [requireAdminApproval, setRequireAdminApproval] = useState(true);
  const [protectLivingBirthDates, setProtectLivingBirthDates] = useState(false);

  // Modals & Expandable Advanced Vault Config
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<FamilyRole>('editor');
  const [inviteMemberId, setInviteMemberId] = useState('');
  const [sendingInvite, setSendingInvite] = useState(false);

  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deletingVault, setDeletingVault] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(() => Boolean(searchParams.get('new')));

  const [newFamilyName, setNewFamilyName] = useState('');
  const [newOrigin, setNewOrigin] = useState('');

  const loadSettingsData = async () => {
    if (!activeFamily) return;
    setLoading(true);
    try {
      const [uRes, mRes] = await Promise.all([
        apiRequest<{ permissions: UserPermission[]; invitations: Invitation[] }>(`/api/families/${activeFamily.id}/users`),
        apiRequest<{ members: FamilyMember[] }>(`/api/families/${activeFamily.id}/members`),
      ]);
      setPermissions(uRes.permissions);
      setInvitations(uRes.invitations);
      setMembers(mRes.members);
      if (activeFamily.role === 'owner' || activeFamily.role === 'admin') {
        apiRequest<{ shares: ShareLink[] }>(`/api/families/${activeFamily.id}/shares`)
          .then((res) => setShares(res.shares))
          .catch(() => {});
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!activeFamily) return;
    setName(activeFamily.name);
    setSurname(activeFamily.surname || '');
    setOriginVillage(activeFamily.originVillage || '');
    setDescription(activeFamily.description || '');
    setIsPublic(activeFamily.isPublic);
    const terms = (activeFamily.customKinshipTerms || {}) as Record<string, string | undefined>;
    setKinshipTerms(activeFamily.customKinshipTerms || {});
    setBilingualKinship(terms.pref_bilingual_kinship !== 'false');
    setRequireAdminApproval(terms.pref_require_approval !== 'false');
    setProtectLivingBirthDates(terms.pref_protect_dob === 'true');
    loadSettingsData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeFamily?.id]);

  const togglePreference = async (
    key: 'pref_bilingual_kinship' | 'pref_require_approval' | 'pref_protect_dob',
    nextVal: boolean,
    setter: React.Dispatch<React.SetStateAction<boolean>>
  ) => {
    if (!activeFamily) return;
    setter(nextVal);
    try {
      const nextTerms = {
        ...(activeFamily.customKinshipTerms as Record<string, string>),
        [key]: String(nextVal),
      };
      await apiRequest(`/api/families/${activeFamily.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ customKinshipTerms: nextTerms }),
      });
      await refreshFamilies(activeFamily.id);
      notify(isKn ? 'ಆದ್ಯತೆಯನ್ನು ನವೀಕರಿಸಲಾಗಿದೆ' : 'Preference updated');
    } catch (err: any) {
      setter(!nextVal);
      notify(err.message, 'error');
    }
  };

  const updatePerm = async (permId: string, role: FamilyRole, linkedMemberId: string | null) => {
    if (!activeFamily) return;
    try {
      await apiRequest(`/api/families/${activeFamily.id}/permissions/${permId}`, {
        method: 'PATCH',
        body: JSON.stringify({ role, linkedMemberId }),
      });
      await refreshFamilies(activeFamily.id);
      notify(isKn ? 'ಸದಸ್ಯರ ಅನುಮತಿ ನವೀಕರಿಸಲಾಗಿದೆ' : 'Member permission updated');
      loadSettingsData();
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  const sendInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeFamily) return;
    setSendingInvite(true);
    try {
      await apiRequest(`/api/families/${activeFamily.id}/invitations`, {
        method: 'POST',
        body: JSON.stringify({ email: inviteEmail, role: inviteRole, linkedMemberId: inviteMemberId || null }),
      });
      setInviteEmail('');
      setInviteMemberId('');
      notify('Invitation link generated!');
      await loadSettingsData();
    } catch (err: any) {
      notify(err.message, 'error');
    } finally {
      setSendingInvite(false);
    }
  };

  const handleDeleteVault = async () => {
    if (!activeFamily) return;
    setDeletingVault(true);
    try {
      await apiRequest(`/api/families/${activeFamily.id}`, { method: 'DELETE' });
      setDeleteModalOpen(false);
      notify('Family vault removed');
      await refreshFamilies();
    } catch (err: any) {
      notify(err.message, 'error');
    } finally {
      setDeletingVault(false);
    }
  };

  const saveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeFamily) return;
    try {
      await apiRequest(`/api/families/${activeFamily.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name,
          surname: surname || null,
          originVillage: originVillage || null,
          description: description || null,
          isPublic,
          customKinshipTerms: {
            ...(kinshipTerms as Record<string, string>),
            pref_bilingual_kinship: String(bilingualKinship),
            pref_require_approval: String(requireAdminApproval),
            pref_protect_dob: String(protectLivingBirthDates),
          },
        }),
      });
      await refreshFamilies(activeFamily.id);
      notify('Family settings & Kannada kinship terms saved');
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  const createNewFamily = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{ family: { id: string } }>('/api/families', {
        method: 'POST',
        body: JSON.stringify({ name: newFamilyName, originVillage: newOrigin || undefined }),
      });
      setNewFamilyName('');
      setNewOrigin('');
      await refreshFamilies(res.family.id);
      notify('Created new family tree!');
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  const createShareLink = async () => {
    if (!activeFamily) return;
    const res = await apiRequest<{ share: ShareLink }>(`/api/families/${activeFamily.id}/shares`, {
      method: 'POST',
      body: JSON.stringify({ label: 'Read-Only Family Tree Link', allowExport: false }),
    });
    setShares((prev) => [res.share, ...prev]);
    notify('Read-only share link created');
  };

  const revokeShare = async (id: string) => {
    if (!activeFamily) return;
    await apiRequest(`/api/families/${activeFamily.id}/shares/${id}`, { method: 'DELETE' });
    setShares((prev) => prev.filter((s) => s.id !== id));
    notify('Share link revoked');
  };

  const loadSampleTree = async () => {
    const res = await apiRequest<{ family: { id: string } }>('/api/families/seed-demo/create', { method: 'POST' });
    await refreshFamilies(res.family.id);
    notify('Sample demo family tree created for testing!');
  };

  if (loading && permissions.length === 0) {
    return <Skeleton className="mx-auto max-w-3xl h-[620px] rounded-3xl" />;
  }

  const isAdmin = activeFamily?.role === 'owner' || activeFamily?.role === 'admin';
  const memberById = new Map(members.map((m) => [m.id, m]));

  return (
    <div className="mx-auto max-w-3xl space-y-5 pb-8">
      {/* Page Header */}
      <h1 className="font-editorial text-2xl sm:text-3xl font-semibold tracking-tight text-[#252923] dark:text-white">
        {isKn ? 'ಕುಟುಂಬದ ಸೆಟ್ಟಿಂಗ್‌ಗಳು ಮತ್ತು ಸದಸ್ಯರ ಅನುಮತಿಗಳು' : 'Family Settings & Member Permissions'}
      </h1>

      {/* Card 1: Family Vault Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-[#C1C8C3]/60 bg-white px-6 py-5 shadow-xs dark:border-[#2A352E] dark:bg-[#171E1A]">
        <div className="flex items-center gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#193D32] text-white shadow-xs">
            <Shield className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-editorial text-xl font-semibold text-[#252923] dark:text-white">
              {activeFamily?.name || 'Family Vault'}
            </h2>
            <p className="mt-0.5 text-xs text-[#414845] dark:text-[#A5B9A5]">
              {isPublic ? 'Public Family Tree' : 'Private Invite-Only Tree'} • {members.length} Members
              {activeFamily?.originVillage ? ` • ${activeFamily.originVillage}` : ''}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setInviteOpen(true)}
          className="inline-flex items-center gap-2 rounded-full bg-[#193D32] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#12362C] transition-colors cursor-pointer"
        >
          <Mail className="h-3.5 w-3.5" />
          {isKn ? 'ಸಂಬಂಧಿಯನ್ನು ಆಹ್ವಾನಿಸಿ' : 'Invite Relative'}
        </button>
      </div>

      {/* Card 2: Language & Privacy Preferences */}
      <div className="rounded-3xl border border-[#C1C8C3]/60 bg-white p-6 sm:p-7 shadow-xs dark:border-[#2A352E] dark:bg-[#171E1A]">
        <h2 className="font-editorial mb-3 text-[22px] font-semibold text-[#252923] dark:text-white">
          {isKn ? 'ಭಾಷೆ ಮತ್ತು ಗೌಪ್ಯತೆ ಆದ್ಯತೆಗಳು' : 'Language & Privacy Preferences'}
        </h2>

        <div className="divide-y divide-[#C1C8C3]/45 dark:divide-[#2A352E]">
          {[
            {
              key: 'pref_bilingual_kinship' as const,
              title: isKn ? 'ದ್ವಿಭಾಷಾ ಸಂಬಂಧ ಪ್ರದರ್ಶನ (English + ಕನ್ನಡ)' : 'Bilingual Kinship Display (English + ಕನ್ನಡ)',
              desc: isKn
                ? 'ವೃಕ್ಷದಾದ್ಯಂತ ಇಂಗ್ಲಿಷ್ ಜೊತೆಗೆ ಕನ್ನಡ ಸಂಬಂಧದ ಪದಗಳನ್ನು ತೋರಿಸಿ.'
                : 'Show authentic Kannada kinship labels alongside English titles across the tree.',
              checked: bilingualKinship,
              setter: setBilingualKinship,
            },
            {
              key: 'pref_require_approval' as const,
              title: isKn ? 'ಹೊಸ ಸದಸ್ಯರಿಗೆ ನಿರ್ವಾಹಕರ ಅನುಮೋದನೆ ಅಗತ್ಯ' : 'Require Admin Approval for New Members',
              desc: isKn
                ? 'ಸಂಪಾದಕರು ಸೇರಿಸಿದ ಹೊಸ ಸದಸ್ಯರನ್ನು ಪ್ರಕಟಿಸುವ ಮೊದಲು ಪರಿಶೀಲಿಸಿ.'
                : 'Review additions submitted by Editor-level relatives before publishing.',
              checked: requireAdminApproval,
              setter: setRequireAdminApproval,
            },
            {
              key: 'pref_protect_dob' as const,
              title: isKn ? 'ಜೀವಂತ ಸದಸ್ಯರ ಜನ್ಮ ದಿನಾಂಕವನ್ನು ರಕ್ಷಿಸಿ' : "Protect Living Members' Birth Dates",
              desc: isKn
                ? 'ದೂರದ ಶಾಖೆಗಳಿಗೆ ಜನ್ಮ ವರ್ಷವನ್ನು ಮಾತ್ರ ತೋರಿಸಿ.'
                : 'Show only birth year to extended branches outside immediate family.',
              checked: protectLivingBirthDates,
              setter: setProtectLivingBirthDates,
            },
          ].map((pref) => (
            <div key={pref.key} className="flex items-center justify-between gap-4 py-4 first:pt-2 last:pb-1">
              <div>
                <div className="text-sm font-semibold text-[#252923] dark:text-white">{pref.title}</div>
                <p className="mt-0.5 text-xs text-[#414845] dark:text-[#A5B9A5]">{pref.desc}</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={pref.checked}
                aria-label={pref.title}
                onClick={() => togglePreference(pref.key, !pref.checked, pref.setter)}
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full transition-colors cursor-pointer ${
                  pref.checked
                    ? 'bg-[#193D32] text-white'
                    : 'border border-[#C1C8C3] bg-white hover:border-[#193D32] dark:border-[#3A473E] dark:bg-[#1E2722]'
                }`}
              >
                {pref.checked && <Check className="h-3.5 w-3.5 stroke-[2.5]" />}
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Card 3: Member Permissions */}
      <div className="rounded-3xl border border-[#C1C8C3]/60 bg-white p-6 sm:p-7 space-y-4 shadow-xs dark:border-[#2A352E] dark:bg-[#171E1A]">
        <h2 className="font-editorial text-[22px] font-semibold text-[#252923] dark:text-white">
          {isKn ? 'ಸದಸ್ಯರ ಅನುಮತಿಗಳು' : 'Member Permissions'}
        </h2>

        <div className="space-y-2.5">
          {permissions.map((p) => {
            const linkedMember = p.linkedMemberId ? memberById.get(p.linkedMemberId) : undefined;
            const isCurrentUser = p.userId === user?.id;
            const displayName = linkedMember?.fullName || p.userName || 'Member';
            const subtitle =
              p.role === 'owner'
                ? `Vault Custodian • ${p.userEmail || 'ananya@vamsha.in'}`
                : [linkedMember?.occupation || (p.role === 'admin' ? 'Family Historian' : 'Collaborator'), linkedMember?.currentLocation || linkedMember?.nativePlace || p.userEmail]
                    .filter(Boolean)
                    .join(' • ');

            return (
              <div
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#F5F4EF] px-4 py-3.5 dark:bg-[#1E2722]"
              >
                <div className="flex items-center gap-3.5">
                  <Avatar name={displayName} src={linkedMember?.photoUrl} gender={linkedMember?.gender} size="md" />
                  <div>
                    <div className="text-sm font-semibold text-[#252923] dark:text-white">
                      {displayName}
                      {isCurrentUser && !displayName.includes('(You)') ? ' (You)' : ''}
                    </div>
                    <div className="text-xs text-[#414845] dark:text-[#A5B9A5]">{subtitle}</div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {p.role === 'owner' ? (
                    <span className="rounded-full bg-[#D3E8D3] px-3.5 py-1 text-xs font-semibold text-[#12362C]">
                      Admin
                    </span>
                  ) : isAdmin ? (
                    <select
                      aria-label={`Permission for ${displayName}`}
                      value={p.role}
                      onChange={(e) => updatePerm(p.id, e.target.value as FamilyRole, p.linkedMemberId || null)}
                      className="rounded-full border border-[#C1C8C3]/90 bg-white px-3.5 py-1 text-xs font-medium text-[#252923] focus:border-[#193D32] focus:outline-none cursor-pointer dark:border-[#2E3A33] dark:bg-[#171E1A] dark:text-white"
                    >
                      <option value="admin">Admin</option>
                      <option value="editor">Editor</option>
                      <option value="viewer">Viewer</option>
                    </select>
                  ) : (
                    <span className="rounded-full border border-[#C1C8C3]/80 bg-white px-3.5 py-1 text-xs font-medium capitalize text-[#252923] dark:border-[#2E3A33] dark:bg-[#171E1A] dark:text-white">
                      {p.role}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {invitations.filter((i) => i.status === 'pending').length > 0 && (
          <div className="pt-2 space-y-2 border-t border-[#C1C8C3]/40 dark:border-[#2A352E]">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#717975]">
              Pending Invitations
            </div>
            {invitations
              .filter((i) => i.status === 'pending')
              .map((inv) => {
                const link = `${window.location.origin}/invite/${inv.token}`;
                return (
                  <div
                    key={inv.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#C1C8C3]/50 bg-[#F8F7F2] px-3.5 py-2.5 text-xs dark:border-[#2E3A33] dark:bg-[#141A16]"
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-[#252923] dark:text-white">{inv.email}</span>
                      <span className="rounded-full bg-[#FFEFD7] px-2 py-0.5 text-[10px] font-semibold capitalize text-[#412D00]">
                        {inv.role}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(link);
                        notify('Invitation link copied!');
                      }}
                      className="inline-flex items-center gap-1 rounded-full border border-[#C1C8C3] bg-white px-3 py-1 text-[11px] font-medium hover:border-[#193D32] cursor-pointer dark:border-[#2E3A33] dark:bg-[#1E2722]"
                    >
                      <Copy className="h-3 w-3" /> Copy Link
                    </button>
                  </div>
                );
              })}
          </div>
        )}
      </div>

      {/* Card 4: Danger Zone — Archive or Delete Family Vault */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#EA9B96]/80 bg-[#FDF5F4] px-6 py-4 dark:border-rose-900/60 dark:bg-rose-950/25">
        <div>
          <h3 className="font-editorial text-lg font-semibold text-[#BA1A1A] dark:text-rose-400">
            {isKn ? 'ಕುಟುಂಬದ ವಾಲ್ಟ್ ಅಳಿಸಿ ಅಥವಾ ಆರ್ಕೈವ್ ಮಾಡಿ' : 'Archive or Delete Family Vault'}
          </h3>
          <p className="mt-0.5 text-xs text-[#7F3A36] dark:text-rose-300/80">
            Transfer custodianship before removing the {activeFamily?.name || 'family'} tree.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setDeleteModalOpen(true)}
          className="rounded-full bg-[#BA1A1A] px-5 py-2 text-xs font-semibold text-white hover:bg-[#93000A] transition-colors cursor-pointer"
        >
          {isKn ? 'ವಾಲ್ಟ್ ಅಳಿಸಿ' : 'Delete Vault'}
        </button>
      </div>

      {/* Collapsible Advanced Configuration: Vault Profile, Kannada Terms, Share Links & Switch Trees */}
      <div className="pt-1">
        <button
          type="button"
          onClick={() => setAdvancedOpen((o) => !o)}
          className="mx-auto flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-medium text-[#717975] hover:bg-white hover:text-[#193D32] transition-colors cursor-pointer dark:text-[#A5B9A5] dark:hover:bg-[#171E1A]"
        >
          {advancedOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          {isKn
            ? 'ಕನ್ನಡ ಪದಗಳು, ವಾಲ್ಟ್ ವಿವರಗಳು, ಹಂಚಿಕೆ ಲಿಂಕ್‌ಗಳು ಮತ್ತು ಹೊಸ ವೃಕ್ಷ'
            : 'Regional Kannada Terms, Vault Details, Share Links & Multi-Tree'}
        </button>

        {advancedOpen && (
          <div className="mt-4 space-y-5">
            <form
              onSubmit={saveSettings}
              className="rounded-3xl border border-[#C1C8C3]/60 bg-white p-6 space-y-5 dark:border-[#2A352E] dark:bg-[#171E1A]"
            >
              <h3 className="font-editorial text-xl font-semibold text-[#252923] dark:text-white">
                Vault Details &amp; Regional Kannada Terms
              </h3>
              <div className="grid gap-4 sm:grid-cols-3">
                <Input label="Family Tree Name" value={name} onChange={(e) => setName(e.target.value)} required />
                <Input label="Family Surname" value={surname} onChange={(e) => setSurname(e.target.value)} />
                <LocationSuggestInput label="Origin Village / City" value={originVillage} onChange={setOriginVillage} placeholder="e.g. Davangere" />
              </div>
              <Textarea label="Description" value={description} onChange={(e) => setDescription(e.target.value)} rows={2} />
              <label className="flex items-center gap-2.5 rounded-2xl bg-[#F5F4EF] px-4 py-3 text-xs cursor-pointer dark:bg-[#1E2722]">
                <input type="checkbox" checked={isPublic} onChange={(e) => setIsPublic(e.target.checked)} className="accent-[#193D32]" />
                <span>Allow public discovery (off by default for invite-only privacy)</span>
              </label>
              <label className="flex items-center gap-2.5 rounded-2xl bg-[#F5F4EF] px-4 py-3 text-xs cursor-pointer dark:bg-[#1E2722]">
                <input
                  type="checkbox"
                  checked={kinshipTerms.requireApproval === 'true'}
                  onChange={(e) =>
                    setKinshipTerms({
                      ...kinshipTerms,
                      requireApproval: e.target.checked ? 'true' : 'false',
                    })
                  }
                  className="accent-[#193D32]"
                />
                <span>Require Admin approval before Editor additions publish to the tree</span>
              </label>

              <div className="border-t border-[#C1C8C3]/50 pt-4 space-y-3 dark:border-[#2A352E]">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#193D32] dark:text-[#A5B9A5]">
                  <Languages className="h-4 w-4" /> Customizable Kannada Relationship Terms
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Input
                    label="Father's Elder Brother (Default: ತಂದೆಯ ಅಣ್ಣ)"
                    value={kinshipTerms.paternalUncleElder || ''}
                    onChange={(e) => setKinshipTerms({ ...kinshipTerms, paternalUncleElder: e.target.value })}
                    placeholder="ದೊಡ್ಡಪ್ಪ / ತಂದೆಯ ಅಣ್ಣ"
                  />
                  <Input
                    label="Father's Younger Brother (Default: ತಂದೆಯ ತಮ್ಮ)"
                    value={kinshipTerms.paternalUncleYounger || ''}
                    onChange={(e) => setKinshipTerms({ ...kinshipTerms, paternalUncleYounger: e.target.value })}
                    placeholder="ಚಿಕ್ಕಪ್ಪ / ತಂದೆಯ ತಮ್ಮ"
                  />
                  <Input
                    label="Maternal Uncle (Default: ತಾಯಿಯ ಸಹೋದರ / ಮಾವ)"
                    value={kinshipTerms.maternalUncle || ''}
                    onChange={(e) => setKinshipTerms({ ...kinshipTerms, maternalUncle: e.target.value })}
                    placeholder="ಮಾವ"
                  />
                  <Input
                    label="Paternal Aunt (Default: ತಂದೆಯ ಸಹೋದರಿ / ಅತ್ತೆ)"
                    value={kinshipTerms.paternalAunt || ''}
                    onChange={(e) => setKinshipTerms({ ...kinshipTerms, paternalAunt: e.target.value })}
                    placeholder="ಅತ್ತೆ"
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <Button type="submit">Save Vault &amp; Kannada Terms</Button>
              </div>
            </form>

            {isAdmin && (
              <div className="rounded-3xl border border-[#C1C8C3]/60 bg-white p-6 space-y-4 dark:border-[#2A352E] dark:bg-[#171E1A]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-editorial text-xl font-semibold flex items-center gap-2">
                      <Share2 className="h-4.5 w-4.5 text-[#193D32] dark:text-[#A5B9A5]" /> Read-Only Shared Tree Links
                    </h3>
                    <p className="text-xs text-[#414845] dark:text-[#A5B9A5]">
                      Share links automatically redact phone numbers and email addresses for safety.
                    </p>
                  </div>
                  <Button variant="outline" size="sm" onClick={createShareLink}>
                    <Plus className="h-3.5 w-3.5" /> Create Share Link
                  </Button>
                </div>
                {shares.length === 0 ? (
                  <p className="text-xs text-[#717975]">No active share links.</p>
                ) : (
                  <div className="space-y-2">
                    {shares.map((s) => {
                      const url = `${window.location.origin}/share/${s.token}`;
                      return (
                        <div
                          key={s.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#C1C8C3]/60 bg-[#F5F4EF] p-3 text-xs dark:border-[#2E3A33] dark:bg-[#1E2722]"
                        >
                          <div className="font-mono-heritage truncate text-[#193D32] dark:text-[#E2F6E1]">{url}</div>
                          <div className="flex gap-2">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                navigator.clipboard?.writeText(url);
                                notify('Share link copied!');
                              }}
                            >
                              <Copy className="h-3.5 w-3.5" /> Copy
                            </Button>
                            <Button variant="danger" size="sm" onClick={() => revokeShare(s.id)}>
                              Revoke
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            <div className="rounded-3xl border border-[#C1C8C3]/60 bg-white p-6 space-y-4 dark:border-[#2A352E] dark:bg-[#171E1A]">
              <h3 className="font-editorial text-xl font-semibold">Create Another Family Tree</h3>
              <form onSubmit={createNewFamily} className="grid gap-3 sm:grid-cols-3 items-end">
                <Input
                  label="New Tree Name *"
                  required
                  value={newFamilyName}
                  onChange={(e) => setNewFamilyName(e.target.value)}
                  placeholder="e.g. Maternal Heritage"
                />
                <LocationSuggestInput label="Origin Place" value={newOrigin} onChange={setNewOrigin} placeholder="e.g. Davangere" />
                <Button type="submit">Create Family Tree</Button>
              </form>
              <div className="border-t border-[#C1C8C3]/50 pt-4 flex flex-wrap items-center justify-between gap-3 dark:border-[#2A352E]">
                <span className="text-xs text-[#414845] dark:text-[#A5B9A5]">
                  Want a pre-populated 4-generation tree for exploring?
                </span>
                <Button variant="gold" size="sm" onClick={loadSampleTree}>
                  <Sparkles className="h-3.5 w-3.5" /> Load Sample Demo Tree
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Invite Relative Modal */}
      <Modal
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        title={isKn ? 'ಕುಟುಂಬದವರನ್ನು ಆಹ್ವಾನಿಸಿ' : 'Invite Relative to Family Vault'}
      >
        <form onSubmit={sendInvite} className="space-y-4">
          <Input
            label="Relative's Email *"
            type="email"
            required
            value={inviteEmail}
            onChange={(e) => setInviteEmail(e.target.value)}
            placeholder="relative@vamsha.in"
          />
          <Select label="Permission Role" value={inviteRole} onChange={(e) => setInviteRole(e.target.value as FamilyRole)}>
            <option value="admin">Admin</option>
            <option value="editor">Editor</option>
            <option value="viewer">Viewer (Read-Only)</option>
          </Select>
          <Select label="Link to Tree Profile (optional)" value={inviteMemberId} onChange={(e) => setInviteMemberId(e.target.value)}>
            <option value="">— Select Existing Member —</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.fullName}
              </option>
            ))}
          </Select>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setInviteOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={sendingInvite}>
              Generate Invite Link
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Vault Confirmation Modal */}
      <Modal
        open={deleteModalOpen}
        onClose={() => setDeleteModalOpen(false)}
        title={isKn ? 'ಕುಟುಂಬದ ವಾಲ್ಟ್ ಅಳಿಸುವುದನ್ನು ದೃಢೀಕರಿಸಿ' : 'Confirm Archive & Delete Family Vault'}
      >
        <p className="text-sm text-[#414845] dark:text-[#C1C8C3]">
          Are you sure you want to permanently remove <strong>{activeFamily?.name}</strong>? All members, relationships,
          events, and photographs in this vault will be deleted.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => setDeleteModalOpen(false)}>
            Cancel
          </Button>
          <Button type="button" variant="danger" loading={deletingVault} onClick={handleDeleteVault}>
            Delete Vault Permanently
          </Button>
        </div>
      </Modal>
    </div>
  );
};

export const UserManagementPage: React.FC = () => {
  const { lang } = useApp();
  const isKn = lang === 'kn';
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E2F6E1] px-3 py-0.5 text-xs font-medium text-[#12362C]">
          <Users className="h-3.5 w-3.5" /> Collaborators
        </span>
        <h1 className="font-editorial mt-2 text-3xl font-semibold text-[#252923] sm:text-4xl dark:text-white">
          {isKn ? 'ಬಳಕೆದಾರರ ನಿರ್ವಹಣೆ ಮತ್ತು ಅನುಮತಿಗಳು' : 'Member Permissions & Invitations'}
        </h1>
      </div>
      <PermissionsPanel />
    </div>
  );
};

export const AdminDashboardPage: React.FC = () => {
  const { activeFamily, lang, notify } = useApp();
  const t = getT(lang);
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [members, setMembers] = useState<Array<FamilyMember & { computedGeneration?: number }>>([]);
  const [memberFilter, setMemberFilter] = useState('');
  const [duplicates, setDuplicates] = useState<Array<{ name: string; members: FamilyMember[] }>>([]);
  const [pendingMembers, setPendingMembers] = useState<FamilyMember[]>([]);
  const [pendingRelationships, setPendingRelationships] = useState<Relationship[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [missingIssues, setMissingIssues] = useState<MissingInfoIssue[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    if (!activeFamily) return;
    setLoading(true);
    try {
      const [aRes, mRes, listRes, nRes] = await Promise.all([
        apiRequest<{
          logs: ActivityLog[];
          duplicateCandidates: Array<{ name: string; members: FamilyMember[] }>;
          pendingMembers: FamilyMember[];
          pendingRelationships: Relationship[];
        }>(`/api/families/${activeFamily.id}/admin`),
        apiRequest<{ issues: MissingInfoIssue[] }>(`/api/families/${activeFamily.id}/members/missing-info`),
        apiRequest<{ members: Array<FamilyMember & { computedGeneration?: number }> }>(
          `/api/families/${activeFamily.id}/members`
        ),
        apiRequest<{ notifications: NotificationItem[] }>(`/api/families/${activeFamily.id}/notifications`),
      ]);
      setLogs(aRes.logs);
      setDuplicates(aRes.duplicateCandidates);
      setPendingMembers(aRes.pendingMembers);
      setPendingRelationships(aRes.pendingRelationships || []);
      setMissingIssues(mRes.issues);
      setMembers(listRes.members);
      setNotifications(nRes.notifications || []);
    } catch (err: any) {
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const updateMemberGeneration = async (member: FamilyMember, nextGen: string) => {
    if (!activeFamily) return;
    try {
      const genVal = nextGen ? Number(nextGen) : null;
      await apiRequest(`/api/families/${activeFamily.id}/members/${member.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ generation: genVal }),
      });
      notify(genVal ? `${member.fullName} set to Generation ${genVal}` : `${member.fullName} reset to Auto generation`);
      load();
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeFamily?.id]);

  const moderate = async (entityType: 'member' | 'relationship', entityId: string, status: 'approved' | 'rejected') => {
    if (!activeFamily) return;
    await apiRequest(`/api/families/${activeFamily.id}/admin/moderate`, {
      method: 'PATCH',
      body: JSON.stringify({ entityType, entityId, status }),
    });
    notify(`Contribution ${status}`);
    load();
  };

  const deleteDuplicate = async (memberId: string) => {
    if (!activeFamily) return;
    await apiRequest(`/api/families/${activeFamily.id}/members/${memberId}`, { method: 'DELETE' });
    notify('Duplicate record removed');
    load();
  };

  if (loading) return <Skeleton className="w-full h-96 rounded-2xl" />;

  return (
    <div className="w-full space-y-6">
      <div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FFEFD7] px-3 py-0.5 text-xs font-medium text-[#412D00]">
          <ShieldCheck className="h-3.5 w-3.5 text-[#9A7A3E]" /> Governance &amp; Audit
        </span>
        <h1 className="font-editorial mt-2 text-3xl font-semibold text-[#252923] sm:text-4xl dark:text-white">
          {t.nav.admin}
        </h1>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-6 space-y-4 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-editorial text-xl font-semibold">
                Member &amp; Generation Editor ({members.length})
              </h2>
              <p className="text-xs text-[#717975]">
                Manually override any member’s generation placement or open their full record to edit.
              </p>
            </div>
            <input
              type="text"
              value={memberFilter}
              onChange={(e) => setMemberFilter(e.target.value)}
              placeholder="Filter members..."
              className="w-full sm:w-56 rounded-xl border border-[#C1C8C3]/80 bg-[#F8F7F2] px-3 py-1.5 text-xs focus:border-[#193D32] focus:outline-none dark:border-[#2E3A33] dark:bg-[#1E2722]"
            />
          </div>
          <div className="max-h-72 overflow-y-auto divide-y divide-[#C1C8C3]/40 rounded-2xl border border-[#C1C8C3]/50 dark:divide-[#2A352E] dark:border-[#2A352E]">
            {members
              .filter((m) => !memberFilter.trim() || m.fullName.toLowerCase().includes(memberFilter.trim().toLowerCase()))
              .map((m) => {
                const effGen = m.generation ?? m.computedGeneration ?? 1;
                return (
                  <div key={m.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-xs">
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar name={m.fullName} src={m.photoUrl} gender={m.gender} size="sm" />
                      <div className="min-w-0">
                        <Link to={`/members/${m.id}`} className="font-semibold text-[#252923] hover:underline dark:text-white">
                          {m.fullName}
                        </Link>
                        <div className="text-[11px] text-[#717975]">
                          {m.currentLocation || m.nativePlace || 'No location'} • Gen {effGen}{' '}
                          {m.generation ? '(Manual)' : '(Auto)'}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <select
                        aria-label={`Generation for ${m.fullName}`}
                        value={m.generation ? String(m.generation) : ''}
                        onChange={(e) => updateMemberGeneration(m, e.target.value)}
                        className="rounded-xl border border-[#C1C8C3]/90 bg-[#F8F7F2] px-2.5 py-1 text-xs font-medium text-[#252923] focus:border-[#193D32] focus:outline-none dark:border-[#2E3A33] dark:bg-[#1E2722] dark:text-white cursor-pointer"
                      >
                        <option value="">Auto ({m.computedGeneration ?? 1})</option>
                        {[1, 2, 3, 4, 5, 6, 7, 8].map((g) => (
                          <option key={g} value={String(g)}>
                            Gen {g}
                          </option>
                        ))}
                      </select>
                      <Link
                        to={`/members/${m.id}/edit`}
                        className="rounded-xl border border-[#C1C8C3]/80 bg-white px-2.5 py-1 text-xs font-semibold text-[#193D32] hover:border-[#193D32] dark:border-[#2E3A33] dark:bg-[#171E1A] dark:text-[#A5B9A5]"
                      >
                        Edit
                      </Link>
                    </div>
                  </div>
                );
              })}
          </div>
        </Card>

        <Card className="p-6 space-y-3">
          <h2 className="font-editorial text-xl font-semibold flex items-center gap-2">
            <AlertTriangle className="h-4.5 w-4.5 text-[#9A7A3E]" /> Duplicate Record Monitor
          </h2>
          {duplicates.length === 0 ? (
            <p className="text-xs text-[#717975]">No duplicate member names detected.</p>
          ) : (
            duplicates.map((dup) => (
              <div
                key={dup.name}
                className="rounded-2xl border border-[#C4A46A]/60 bg-[#FFEFD7]/50 p-3.5 text-xs space-y-2 dark:bg-[#2A2215]"
              >
                <div className="font-bold">Potential duplicates for “{dup.name}”</div>
                {dup.members.map((m) => (
                  <div key={m.id} className="flex items-center justify-between">
                    <Link to={`/members/${m.id}`} className="hover:underline">
                      {m.fullName} ({m.dateOfBirth || 'No DOB'})
                    </Link>
                    <button onClick={() => deleteDuplicate(m.id)} className="text-rose-600 hover:underline cursor-pointer">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            ))
          )}
        </Card>

        <Card className="p-6 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-editorial text-xl font-semibold">
              Contribution Review Queue ({pendingMembers.length + pendingRelationships.length})
            </h2>
          </div>
          {pendingMembers.length === 0 && pendingRelationships.length === 0 ? (
            <p className="text-xs text-[#717975]">All member contributions and connections are reviewed and approved.</p>
          ) : (
            <div className="space-y-2">
              {pendingMembers.map((m) => (
                <div key={m.id} className="flex items-center justify-between rounded-xl border border-[#C4A46A]/60 bg-[#FFEFD7]/40 p-3 text-xs dark:bg-[#2A2215]">
                  <div>
                    <span className="font-bold">{m.fullName}</span>
                    <span className="ml-2 text-[11px] text-[#717975]">(New Member)</span>
                  </div>
                  <div className="flex gap-1.5">
                    <Button size="sm" onClick={() => moderate('member', m.id, 'approved')}><Check className="h-3 w-3" /></Button>
                    <Button size="sm" variant="danger" onClick={() => moderate('member', m.id, 'rejected')}><X className="h-3 w-3" /></Button>
                  </div>
                </div>
              ))}
              {pendingRelationships.map((r) => {
                const aName = members.find((m) => m.id === r.memberAId)?.fullName || r.memberAId;
                const bName = members.find((m) => m.id === r.memberBId)?.fullName || r.memberBId;
                return (
                  <div key={r.id} className="flex items-center justify-between rounded-xl border border-[#C4A46A]/60 bg-[#FFEFD7]/40 p-3 text-xs dark:bg-[#2A2215]">
                    <div>
                      <span className="font-bold">{aName} ↔ {bName}</span>
                      <span className="ml-2 text-[11px] text-[#717975]">({r.type.replace('_', ' ')})</span>
                    </div>
                    <div className="flex gap-1.5">
                      <Button size="sm" onClick={() => moderate('relationship', r.id, 'approved')}><Check className="h-3 w-3" /></Button>
                      <Button size="sm" variant="danger" onClick={() => moderate('relationship', r.id, 'rejected')}><X className="h-3 w-3" /></Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        <Card className="p-6 space-y-3 lg:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="font-editorial text-xl font-semibold flex items-center gap-2">
              <Bell className="h-4.5 w-4.5 text-[#193D32] dark:text-[#A5B9A5]" />
              Notifications ({notifications.filter((n) => !n.isRead).length} Unread)
            </h2>
            {notifications.some((n) => !n.isRead) && (
              <Button
                variant="outline"
                size="sm"
                onClick={async () => {
                  if (!activeFamily) return;
                  await apiRequest(`/api/families/${activeFamily.id}/notifications/read-all`, { method: 'POST' });
                  setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
                }}
              >
                Mark All Read
              </Button>
            )}
          </div>
          {notifications.length === 0 ? (
            <p className="text-xs text-[#717975]">No pending change alerts or notifications yet.</p>
          ) : (
            <div className="max-h-48 space-y-2 overflow-y-auto">
              {notifications.map((n) => (
                <div
                  key={n.id}
                  className={`flex items-center justify-between rounded-xl px-3.5 py-2.5 text-xs ${
                    n.isRead ? 'bg-[#F5F4EF] dark:bg-[#1E2722]' : 'border border-[#C4A46A]/70 bg-[#FFEFD7]/50 dark:bg-[#2A2215]'
                  }`}
                >
                  <div>
                    <div className="font-bold">{lang === 'kn' && n.titleKn ? n.titleKn : n.title}</div>
                    <div className="text-[#414845] dark:text-[#C1C8C3]">
                      {lang === 'kn' && n.messageKn ? n.messageKn : n.message}
                    </div>
                  </div>
                  <span className="font-mono-heritage text-[11px] text-[#717975] shrink-0">
                    {n.createdAt.slice(0, 10)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-6 space-y-3">
          <h2 className="font-editorial text-xl font-semibold">Missing Information Audit ({missingIssues.length})</h2>
          <div className="max-h-64 space-y-2 overflow-y-auto">
            {missingIssues.map((issue, idx) => (
              <Link
                key={idx}
                to={`/members/${issue.memberId}/edit`}
                className="flex items-center justify-between rounded-xl bg-[#F5F4EF] p-2.5 text-xs hover:bg-[#E2F6E1]/60 dark:bg-[#1E2722]"
              >
                <span>{lang === 'kn' ? issue.messageKn : issue.messageEn}</span>
                <Badge color={issue.severity === 'high' ? 'rose' : issue.severity === 'medium' ? 'gold' : 'slate'}>
                  {issue.severity}
                </Badge>
              </Link>
            ))}
          </div>
        </Card>

        <Card className="p-6 space-y-3">
          <h2 className="font-editorial text-xl font-semibold flex items-center gap-2">
            <Activity className="h-4.5 w-4.5 text-[#193D32] dark:text-[#A5B9A5]" /> Audit Activity Logs
          </h2>
          <div className="max-h-64 space-y-2 overflow-y-auto">
            {logs.map((l) => (
              <div key={l.id} className="flex items-center justify-between rounded-xl bg-[#F5F4EF] px-3 py-2 text-xs dark:bg-[#1E2722]">
                <div>
                  <span className="font-bold">{l.userName}</span> — {l.action.replace(/_/g, ' ')} ({l.entityType})
                </div>
                <span className="font-mono-heritage text-[11px] text-[#717975]">{l.createdAt.slice(0, 16)}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
};
