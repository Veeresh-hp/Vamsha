import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Cake,
  Camera,
  ExternalLink,
  GitBranch,
  Layers,
  MessageCircle,
  Network,
  Search,
  UserPlus,
  Users,
} from 'lucide-react';
import type { ActivityLog, FamilyMember, Relationship } from '../../shared/types';
import { calculateRelationship, computeGenerations } from '../../shared/relationshipEngine';
import { useApp } from '../context/AppContext';
import { apiRequest, cachedGet, getCachedResponse } from '../lib/api';
import { buildBirthdayWishUrl } from '../lib/whatsapp';
import { Avatar, Skeleton } from '../components/ui';

interface DashboardData {
  stats: {
    totalMembers: number;
    totalGenerations: number;
    maleCount: number;
    femaleCount: number;
    livingCount: number;
    deceasedCount: number;
    relationshipCount: number;
    eventCount: number;
    branchCount?: number;
    photoCount?: number;
  };
  members?: FamilyMember[];
  relationships?: Relationship[];
  recentlyAdded: FamilyMember[];
  upcomingBirthdays: Array<{
    memberId: string;
    fullName: string;
    photoUrl?: string | null;
    daysUntil: number;
    nextDate: string;
    years: number;
  }>;
  upcomingAnniversaries: Array<{
    relationshipId: string;
    coupleNames: string;
    daysUntil: number;
    nextDate: string;
    years: number;
  }>;
  recentActivities: ActivityLog[];
  missingInfoCount: number;
}

function formatShortDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

function formatRelativeTime(iso: string): string {
  const d = new Date(iso.includes('T') ? iso : `${iso.replace(' ', 'T')}Z`);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  const diffMs = Date.now() - d.getTime();
  const hrs = Math.floor(diffMs / 3600000);
  if (hrs < 1) return 'Just now';
  if (hrs < 24) return `${hrs} hour${hrs === 1 ? '' : 's'} ago`;
  const days = Math.floor(hrs / 24);
  if (days === 1) return 'Yesterday';
  if (days < 14) return `${days} days ago`;
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

export const DashboardPage: React.FC = () => {
  const { user, activeFamily, refreshFamilies, lang, notify } = useApp();
  const isKn = lang === 'kn';
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);

  useEffect(() => {
    if (!activeFamily) {
      setLoading(false);
      return;
    }
    const dashPath = `/api/families/${activeFamily.id}/dashboard`;
    const cached = getCachedResponse<DashboardData>(dashPath);
    if (cached) {
      setData(cached);
      setLoading(false);
    } else {
      setLoading(true);
    }
    cachedGet<DashboardData>(dashPath)
      .then(setData)
      .catch((err) => {
        if (!cached) notify(err.message, 'error');
      })
      .finally(() => setLoading(false));
  }, [activeFamily, notify]);

  const handleLoadDemo = async () => {
    setSeeding(true);
    try {
      const res = await apiRequest<{ family: { id: string } }>('/api/families/seed-demo/create', { method: 'POST' });
      await refreshFamilies(res.family.id);
      notify(isKn ? 'ಮಾದರಿ ಕುಟುಂಬ ವೃಕ್ಷ ಲೋಡ್ ಆಗಿದೆ!' : 'Sample heritage tree loaded!');
    } catch (err: any) {
      notify(err.message, 'error');
    } finally {
      setSeeding(false);
    }
  };

  // Build dynamic 3-generation Constellation Preview centered on You
  const preview = useMemo(() => {
    const members = data?.members || data?.recentlyAdded || [];
    const relationships = data?.relationships || [];
    const byId = new Map(members.map((m) => [m.id, m]));
    const selfId = activeFamily?.linkedMemberId || members[0]?.id || null;
    const selfMember = selfId ? byId.get(selfId) || null : null;
    const gens = computeGenerations(members, relationships);

    if (!selfMember) {
      return { selfMember: null, parents: [], unclesAunts: [], grandparents: [], visibleGens: 0 };
    }

    const parentIds = relationships
      .filter((r) => r.type === 'parent_child' && r.memberBId === selfMember.id)
      .map((r) => r.memberAId);
    const parents = parentIds.map((id) => byId.get(id)).filter((m): m is FamilyMember => Boolean(m)).slice(0, 2);

    const gpIds = new Set<string>();
    const uncleAuntIds = new Set<string>();
    for (const p of parents) {
      for (const r of relationships) {
        if (r.type === 'parent_child' && r.memberBId === p.id) {
          gpIds.add(r.memberAId);
        }
      }
    }
    for (const gpId of gpIds) {
      for (const r of relationships) {
        if (r.type === 'parent_child' && r.memberAId === gpId && !parentIds.includes(r.memberBId)) {
          uncleAuntIds.add(r.memberBId);
        }
      }
    }

    const grandparents = Array.from(gpIds)
      .map((id) => byId.get(id))
      .filter((m): m is FamilyMember => Boolean(m))
      .slice(0, 2);
    const unclesAunts = Array.from(uncleAuntIds)
      .map((id) => byId.get(id))
      .filter((m): m is FamilyMember => Boolean(m))
      .slice(0, 1);

    const visibleGenSet = new Set<number>();
    [selfMember, ...parents, ...unclesAunts, ...grandparents].forEach((m) => {
      visibleGenSet.add(gens.get(m.id) ?? m.generation ?? 1);
    });

    const labelFor = (m: FamilyMember) => {
      const res = calculateRelationship(
        selfMember.id,
        m.id,
        members,
        relationships,
        activeFamily?.customKinshipTerms
      );
      const yr = m.dateOfBirth?.slice(0, 4);
      const rel = res.determined ? (isKn ? res.labelKn : res.labelKn.split(' ')[0]) : '';
      return [rel, yr].filter(Boolean).join(' • ') || `Gen ${gens.get(m.id) ?? 1}`;
    };

    const enRelFor = (m: FamilyMember) => {
      const res = calculateRelationship(
        selfMember.id,
        m.id,
        members,
        relationships,
        activeFamily?.customKinshipTerms
      );
      return res.determined ? res.labelEn.split(' (')[0] : 'Member';
    };

    return {
      selfMember,
      selfGen: gens.get(selfMember.id) ?? 1,
      parents,
      unclesAunts,
      grandparents,
      visibleGens: visibleGenSet.size,
      labelFor,
      enRelFor,
    };
  }, [data, activeFamily, isKn]);

  if (loading) {
    return (
      <div className="w-full space-y-6">
        <Skeleton className="h-24 w-full rounded-2xl" />
        <Skeleton className="h-28 w-full rounded-2xl" />
        <div className="grid gap-4 sm:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-20 w-full rounded-2xl" />
          ))}
        </div>
        <Skeleton className="h-96 w-full rounded-2xl" />
      </div>
    );
  }

  const stats = data?.stats;
  const firstName = (user?.fullName || 'Curator').split(' ')[0];

  return (
    <div className="w-full space-y-6">
      {/* Top Editorial Greeting Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-medium text-[#414845] dark:text-[#A5B9A5]">
            {activeFamily?.name || 'My Family Heritage'}
            {activeFamily?.originVillage ? ` • ${activeFamily.originVillage}` : ''}
          </p>
          <h1 className="font-editorial mt-1 text-3xl font-semibold tracking-tight text-[#252923] sm:text-4xl dark:text-white">
            {isKn ? 'ನಿಮ್ಮ ಕುಟುಂಬ, ನಿಮ್ಮ ಪರಂಪರೆ.' : 'Your Family, Your Legacy.'}
          </h1>
          <p className="mt-1 text-sm text-[#414845] dark:text-[#C1C8C3]">
            {isKn
              ? `ಶುಭೋದಯ, ${firstName}. ನಿಮ್ಮ ಕುಟುಂಬ ವೃಕ್ಷದಲ್ಲಿ ${stats?.totalMembers ?? 0} ಸದಸ್ಯರು ದಾಖಲಾಗಿದ್ದಾರೆ.`
              : `Good morning, ${firstName}. ${stats?.totalMembers ?? 0} family members and ${stats?.totalGenerations ?? 0} generation(s) recorded in your heritage.`}
          </p>
        </div>

        <Link
          to="/members/new"
          className="inline-flex items-center justify-center gap-2 self-start rounded-full bg-[#193D32] px-5 py-2.5 text-sm font-medium text-white shadow-xs hover:bg-[#12362C] transition-colors sm:self-auto"
        >
          <UserPlus className="h-4 w-4" />
          <span>{isKn ? 'ಸಂಬಂಧಿಯನ್ನು ಸೇರಿಸಿ' : 'Add a Relative'}</span>
        </Link>
      </div>

      {/* Unified White 4-Metric Bar */}
      <div className="grid grid-cols-2 divide-y divide-[#C1C8C3]/40 rounded-2xl border border-[#C1C8C3]/60 bg-white shadow-[0_6px_24px_-12px_rgba(25,61,50,0.08)] sm:grid-cols-4 sm:divide-x sm:divide-y-0 dark:divide-[#2A352E] dark:border-[#2A352E] dark:bg-[#171E1A]">
        {[
          {
            value: stats?.totalMembers ?? 0,
            label: isKn ? 'ಒಟ್ಟು ಕುಟುಂಬ ಸದಸ್ಯರು' : 'Total Family Members',
            icon: Users,
            circle: 'bg-[#E2F6E1] text-[#193D32]',
          },
          {
            value: stats?.totalGenerations ?? 0,
            label: isKn ? 'ತಲೆಮಾರುಗಳು' : 'Generations Mapped',
            icon: Layers,
            circle: 'bg-[#FFEFD7] text-[#412D00]',
          },
          {
            value: stats?.branchCount ?? 0,
            label: isKn ? 'ಕುಟುಂಬ ಶಾಖೆಗಳು' : 'Family Branches',
            icon: GitBranch,
            circle: 'bg-[#D3E8D3] text-[#233426]',
          },
          {
            value: stats?.photoCount ?? 0,
            label: isKn ? 'ಕುಟುಂಬದ ನೆನಪುಗಳು' : 'Family Memories',
            icon: Camera,
            circle: 'bg-[#EFEEE9] text-[#414845]',
          },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <div key={item.label} className="flex items-center gap-4 px-6 py-5">
              <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${item.circle}`}>
                <Icon className="h-5 w-5" />
              </div>
              <div>
                <div className="font-editorial text-3xl font-semibold leading-none tabular-nums text-[#252923] dark:text-white">
                  {item.value}
                </div>
                <div className="mt-1 text-xs font-medium text-[#414845] dark:text-[#A5B9A5]">{item.label}</div>
              </div>
            </div>
          );
        })}
      </div>

      {/* 4 Quick-Action Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Link
          to="/members/new"
          className="flex items-center gap-3.5 rounded-2xl border border-[#C1C8C3]/60 bg-white p-4 transition-all hover:border-[#193D32] hover:shadow-sm dark:border-[#2A352E] dark:bg-[#171E1A]"
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#193D32] text-white">
            <UserPlus className="h-4.5 w-4.5" />
          </div>
          <div>
            <div className="text-sm font-semibold text-[#252923] dark:text-white">
              {isKn ? 'ಸಂಬಂಧಿಯನ್ನು ಸೇರಿಸಿ' : 'Add a Relative'}
            </div>
            <div className="text-xs text-[#414845] dark:text-[#A5B9A5]">
              {isKn ? 'ವಂಶಾವಳಿ ವಿಸ್ತರಿಸಿ' : 'Extend a lineage branch'}
            </div>
          </div>
        </Link>

        <Link
          to="/tree"
          className="flex items-center gap-3.5 rounded-2xl border border-[#C1C8C3]/60 bg-white p-4 transition-all hover:border-[#193D32] hover:shadow-sm dark:border-[#2A352E] dark:bg-[#171E1A]"
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#E2F6E1] text-[#193D32]">
            <Network className="h-4.5 w-4.5" />
          </div>
          <div>
            <div className="text-sm font-semibold text-[#252923] dark:text-white">
              {isKn ? 'ಕುಟುಂಬ ವೃಕ್ಷ ನೋಡಿ' : 'Explore Family Tree'}
            </div>
            <div className="text-xs text-[#414845] dark:text-[#A5B9A5]">
              {isKn ? 'ಸಂವಾದಾತ್ಮಕ ವೃಕ್ಷ ತೆರೆಯಿರಿ' : 'Open constellation view'}
            </div>
          </div>
        </Link>

        <Link
          to="/relationships"
          className="flex items-center gap-3.5 rounded-2xl border border-[#C1C8C3]/60 bg-white p-4 transition-all hover:border-[#193D32] hover:shadow-sm dark:border-[#2A352E] dark:bg-[#171E1A]"
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#FFEFD7] text-[#412D00]">
            <Search className="h-4.5 w-4.5" />
          </div>
          <div>
            <div className="text-sm font-semibold text-[#252923] dark:text-white">
              {isKn ? 'ಸಂಬಂಧಿ ಹುಡುಕಿ' : 'Find Someone'}
            </div>
            <div className="text-xs text-[#414845] dark:text-[#A5B9A5]">
              {isKn ? 'ಸಂಬಂಧವನ್ನು ತಿಳಿಯಿರಿ' : 'Trace how you connect'}
            </div>
          </div>
        </Link>

        <Link
          to="/gallery"
          className="flex items-center gap-3.5 rounded-2xl border border-[#C1C8C3]/60 bg-white p-4 transition-all hover:border-[#193D32] hover:shadow-sm dark:border-[#2A352E] dark:bg-[#171E1A]"
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#EFEEE9] text-[#414845]">
            <Camera className="h-4.5 w-4.5" />
          </div>
          <div>
            <div className="text-sm font-semibold text-[#252923] dark:text-white">
              {isKn ? 'ನೆನಪುಗಳನ್ನು ಸೇರಿಸಿ' : 'Upload Memories'}
            </div>
            <div className="text-xs text-[#414845] dark:text-[#A5B9A5]">
              {isKn ? 'ಫೋಟೋ ಮತ್ತು ವಿವರ ಸೇರಿಸಿ' : 'Add photos & captions'}
            </div>
          </div>
        </Link>
      </div>

      {/* Main 2-Column Bento Workspace */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Family Tree Preview + Recently Added Members */}
        <div className="flex flex-col justify-between gap-6 rounded-2xl border border-[#C1C8C3]/60 bg-white p-6 lg:col-span-8 dark:border-[#2A352E] dark:bg-[#171E1A]">
          <div>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-editorial text-2xl font-semibold text-[#252923] dark:text-white">
                  {isKn ? 'ಕುಟುಂಬ ವೃಕ್ಷ ಮುನ್ನೋಟ' : 'Family Tree Preview'}
                </h2>
                <p className="text-xs text-[#414845] dark:text-[#A5B9A5]">
                  {preview.selfMember
                    ? `Centered on You (${preview.selfMember.fullName}) • ${preview.visibleGens} generation${preview.visibleGens === 1 ? '' : 's'} visible`
                    : 'Add members to see your live constellation'}
                </p>
              </div>
              <Link
                to="/tree"
                className="inline-flex items-center gap-1.5 rounded-full border border-[#C1C8C3] bg-white px-4 py-1.5 text-xs font-semibold text-[#252923] hover:border-[#193D32] hover:text-[#193D32] transition-colors dark:border-[#2E3A33] dark:bg-[#1E2722] dark:text-white"
              >
                <span>{isKn ? 'ಪೂರ್ಣ ವೃಕ್ಷ ತೆರೆಯಿರಿ' : 'Open Full Constellation'}</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            </div>

            {/* Warm Parchment Constellation Box */}
            <div className="relative overflow-hidden rounded-2xl border border-[#C1C8C3]/50 bg-[#F5F4EF] p-6 dark:border-[#2A352E] dark:bg-[#1E2722]">
              {!preview.selfMember ? (
                <div className="py-12 text-center text-sm text-[#414845] dark:text-[#C1C8C3]">
                  Your family tree is ready for its first member.
                </div>
              ) : (
                <div className="relative flex min-h-[260px] flex-col items-center justify-between gap-7">
                  {/* Curved Connector SVG */}
                  {(preview.grandparents.length > 0 || preview.parents.length > 0) && (
                    <svg
                      className="pointer-events-none absolute inset-0 h-full w-full"
                      viewBox="0 0 640 270"
                      preserveAspectRatio="none"
                      fill="none"
                      aria-hidden="true"
                    >
                      {preview.grandparents.length >= 2 && (
                        <path d="M 255 34 Q 320 22 385 34" stroke="#C4A46A" strokeWidth="2" strokeDasharray="5 4" />
                      )}
                      {preview.grandparents.length > 0 && preview.parents.length > 0 && (
                        <>
                          <path d="M 320 34 C 320 88, 175 82, 175 130" stroke="#193D32" strokeWidth="1.8" strokeOpacity="0.65" />
                          <path d="M 320 34 C 320 88, 350 82, 350 130" stroke="#193D32" strokeWidth="1.8" strokeOpacity="0.65" />
                        </>
                      )}
                      {preview.parents.length >= 2 && (
                        <path d="M 360 138 Q 425 128 480 138" stroke="#C4A46A" strokeWidth="2" strokeDasharray="5 4" />
                      )}
                      {preview.parents.length > 0 && (
                        <path d="M 320 142 C 320 190, 320 190, 320 225" stroke="#193D32" strokeWidth="2.2" />
                      )}
                    </svg>
                  )}

                  {/* Grandparents Row */}
                  {preview.grandparents.length > 0 && (
                    <div className="relative z-10 flex flex-wrap items-center justify-center gap-8 sm:gap-14">
                      {preview.grandparents.map((gp) => (
                        <Link
                          key={gp.id}
                          to={`/members/${gp.id}`}
                          className="flex items-center gap-2.5 rounded-full border border-[#C1C8C3]/70 bg-white py-1.5 pl-1.5 pr-4 shadow-xs hover:border-[#193D32] transition dark:border-[#2E3A33] dark:bg-[#171E1A]"
                        >
                          <Avatar name={gp.fullName} src={gp.photoUrl} gender={gp.gender} size="sm" />
                          <div>
                            <div className="text-xs font-semibold text-[#252923] dark:text-white">{gp.fullName}</div>
                            <div className="font-mono-heritage text-[10px] text-[#414845] dark:text-[#A5B9A5]">
                              {preview.labelFor(gp)}
                            </div>
                          </div>
                        </Link>
                      ))}
                    </div>
                  )}

                  {/* Parents + Uncle/Aunt Row */}
                  {(preview.unclesAunts.length > 0 || preview.parents.length > 0) && (
                    <div className="relative z-10 flex flex-wrap items-center justify-center gap-4 sm:gap-8">
                      {preview.unclesAunts.map((u) => (
                        <Link
                          key={u.id}
                          to={`/members/${u.id}`}
                          className="flex items-center gap-2.5 rounded-full border border-[#C1C8C3]/70 bg-white py-1.5 pl-1.5 pr-4 shadow-xs hover:border-[#193D32] transition dark:border-[#2E3A33] dark:bg-[#171E1A]"
                        >
                          <Avatar name={u.fullName} src={u.photoUrl} gender={u.gender} size="sm" />
                          <div>
                            <div className="text-xs font-semibold text-[#252923] dark:text-white">{u.fullName}</div>
                            <div className="font-mono-heritage text-[10px] text-[#414845] dark:text-[#A5B9A5]">
                              {preview.labelFor(u)}
                            </div>
                          </div>
                        </Link>
                      ))}

                      {preview.parents.map((p) => (
                        <Link
                          key={p.id}
                          to={`/members/${p.id}`}
                          className="flex items-center gap-2.5 rounded-full border border-[#C1C8C3]/70 bg-white py-1.5 pl-1.5 pr-4 shadow-xs hover:border-[#193D32] transition dark:border-[#2E3A33] dark:bg-[#171E1A]"
                        >
                          <Avatar name={p.fullName} src={p.photoUrl} gender={p.gender} size="sm" />
                          <div>
                            <div className="text-xs font-semibold text-[#252923] dark:text-white">{p.fullName}</div>
                            <div className="font-mono-heritage text-[10px] text-[#414845] dark:text-[#A5B9A5]">
                              {preview.labelFor(p)}
                            </div>
                          </div>
                        </Link>
                      ))}
                    </div>
                  )}

                  {/* Self Pill */}
                  <div className="relative z-10 flex flex-col items-center gap-3">
                    <Link
                      to={`/members/${preview.selfMember.id}`}
                      className="flex items-center gap-3 rounded-full bg-[#193D32] py-2 pl-2 pr-5 text-white shadow-md hover:bg-[#12362C] transition"
                    >
                      <Avatar
                        name={preview.selfMember.fullName}
                        src={preview.selfMember.photoUrl}
                        gender={preview.selfMember.gender}
                        size="sm"
                      />
                      <div>
                        <div className="text-xs font-semibold">
                          {preview.selfMember.fullName} ({isKn ? 'ನೀವು' : 'You'})
                        </div>
                        <div className="font-mono-heritage text-[10px] text-white/80">
                          {[activeFamily?.originVillage, `Gen ${preview.selfGen}`].filter(Boolean).join(' • ')}
                        </div>
                      </div>
                    </Link>

                    {(stats?.totalMembers ?? 0) <= 2 && (
                      <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                        <Link
                          to="/tree"
                          className="rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-[#193D32] border border-[#C1C8C3] hover:border-[#193D32]"
                        >
                          + Add Parents & Relatives in Tree
                        </Link>
                        <button
                          type="button"
                          disabled={seeding}
                          onClick={handleLoadDemo}
                          className="rounded-full bg-[#FFEFD7] px-3.5 py-1.5 text-xs font-semibold text-[#412D00] hover:opacity-90 cursor-pointer"
                        >
                          {seeding ? 'Loading...' : 'Load Sample 4-Gen Tree'}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Recently Added Members */}
          <div>
            <h3 className="font-editorial mb-3 text-xl font-semibold text-[#252923] dark:text-white">
              {isKn ? 'ಇತ್ತೀಚೆಗೆ ಸೇರಿಸಿದ ಸದಸ್ಯರು' : 'Recently Added Members'}
            </h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {(data?.recentlyAdded || []).slice(0, 3).map((m) => (
                <Link
                  key={m.id}
                  to={`/members/${m.id}`}
                  className="flex items-center gap-3 rounded-xl border border-[#C1C8C3]/50 bg-[#F5F4EF] p-3 transition hover:border-[#193D32] dark:border-[#2E3A33] dark:bg-[#1E2722]"
                >
                  <Avatar name={m.fullName} src={m.photoUrl} gender={m.gender} size="md" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-bold text-[#252923] dark:text-white">{m.fullName}</div>
                    <div className="truncate text-[11px] text-[#414845] dark:text-[#A5B9A5]">
                      {preview.selfMember
                        ? `${preview.enRelFor(m)} • ${m.isLiving ? 'Verified' : 'Archived'}`
                        : m.currentLocation || 'Member'}
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </div>

        {/* Right Column: Upcoming Birthdays + Family Activity */}
        <div className="flex flex-col gap-6 lg:col-span-4">
          {/* Upcoming Birthdays */}
          <div className="rounded-2xl border border-[#C1C8C3]/60 bg-white p-6 dark:border-[#2A352E] dark:bg-[#171E1A]">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-editorial text-2xl font-semibold text-[#252923] dark:text-white">
                {isKn ? 'ಮುಂಬರುವ ಹುಟ್ಟುಹಬ್ಬಗಳು' : 'Upcoming Birthdays'}
              </h2>
              <Link to="/events" className="text-[#414845] hover:text-[#193D32] dark:text-[#A5B9A5]">
                <Cake className="h-4.5 w-4.5" />
              </Link>
            </div>

            {data?.upcomingBirthdays.length === 0 ? (
              <p className="py-3 text-xs text-[#414845] dark:text-[#A5B9A5]">
                {isKn ? 'ಮುಂದಿನ 90 ದಿನಗಳಲ್ಲಿ ಯಾವುದೇ ಹುಟ್ಟುಹಬ್ಬಗಳಿಲ್ಲ.' : 'No upcoming birthdays in the next 90 days.'}
              </p>
            ) : (
              <div className="space-y-2.5">
                {data?.upcomingBirthdays.slice(0, 4).map((b) => {
                  const memberObj = (data?.members || []).find((m) => m.id === b.memberId);
                  const relText = memberObj && preview.selfMember ? preview.enRelFor(memberObj) : 'Relative';
                  return (
                    <div
                      key={b.memberId}
                      className="flex items-center justify-between gap-2 rounded-xl bg-[#F5F4EF] p-3 hover:bg-[#E2F6E1]/60 transition dark:bg-[#1E2722]"
                    >
                      <Link to={`/members/${b.memberId}`} className="flex items-center gap-3 min-w-0 flex-1">
                        <Avatar name={b.fullName} src={b.photoUrl} size="sm" />
                        <div className="min-w-0">
                          <div className="truncate text-xs font-bold text-[#252923] dark:text-white">{b.fullName}</div>
                          <div className="truncate text-[11px] text-[#414845] dark:text-[#A5B9A5]">
                            Turning {b.years} • {relText}
                          </div>
                        </div>
                      </Link>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono-heritage text-xs font-medium text-[#252923] dark:text-[#E2F6E1]">
                          {formatShortDate(b.nextDate)}
                        </span>
                        <a
                          href={buildBirthdayWishUrl(b.fullName, b.years, memberObj?.phone)}
                          target="_blank"
                          rel="noopener noreferrer"
                          title="Send Birthday Wish on WhatsApp"
                          className="inline-flex items-center gap-1 rounded-full bg-[#D3E8D3] px-2.5 py-1 text-[10px] font-semibold text-[#12362C] hover:bg-[#193D32] hover:text-white transition-colors"
                        >
                          <MessageCircle className="h-3 w-3" />
                          Wish
                        </a>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Family Activity */}
          <div className="flex-1 rounded-2xl border border-[#C1C8C3]/60 bg-white p-6 dark:border-[#2A352E] dark:bg-[#171E1A]">
            <h2 className="font-editorial mb-4 text-2xl font-semibold text-[#252923] dark:text-white">
              {isKn ? 'ಕುಟುಂಬದ ಚಟುವಟಿಕೆ' : 'Family Activity'}
            </h2>

            {data?.recentActivities.length === 0 ? (
              <p className="py-3 text-xs text-[#414845] dark:text-[#A5B9A5]">
                {isKn ? 'ಇನ್ನೂ ಯಾವುದೇ ಚಟುವಟಿಕೆಗಳಿಲ್ಲ.' : 'No recent family activities yet.'}
              </p>
            ) : (
              <ul className="space-y-4">
                {data?.recentActivities.slice(0, 5).map((act, idx) => {
                  const dotColor =
                    idx % 3 === 0 ? 'bg-[#193D32]' : idx % 3 === 1 ? 'bg-[#C4A46A]' : 'bg-[#A5B9A5]';
                  const detailName =
                    typeof act.details?.fullName === 'string'
                      ? ` (${act.details.fullName})`
                      : typeof act.details?.title === 'string'
                        ? ` (${act.details.title})`
                        : '';
                  return (
                    <li key={act.id} className="flex items-start gap-3">
                      <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${dotColor}`} />
                      <div className="text-xs leading-relaxed">
                        <p className="text-[#252923] dark:text-[#F5F4EF]">
                          <strong className="font-semibold">{act.userName}</strong>{' '}
                          {act.action.replace(/_/g, ' ')}
                          {detailName && <em className="not-italic text-[#414845] dark:text-[#A5B9A5]">{detailName}</em>}.
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#717975] dark:text-[#A5B9A5]">
                          {formatRelativeTime(act.createdAt)}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
