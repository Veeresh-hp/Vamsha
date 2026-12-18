import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowLeftRight,
  ArrowRight,
  Bot,
  GitMerge,
  Network,
  Search,
  Send,
  UserCheck,
  Users,
} from 'lucide-react';
import type {
  FamilyBranch,
  FamilyMember,
  Relationship,
  RelationshipResult,
} from '../../shared/types';
import {
  calculateRelationship,
  findCommonAncestors,
  getAllRelationshipsFrom,
  type AssistantAnswer,
} from '../../shared/relationshipEngine';
import { useApp } from '../context/AppContext';
import { apiRequest, cachedGet, getCachedResponse } from '../lib/api';
import { Avatar, Skeleton } from '../components/ui';

type ExtraTool = 'none' | 'grouped' | 'common' | 'assistant';

export const RelationshipFinderPage: React.FC = () => {
  const { activeFamily, lang, notify } = useApp();
  const isKn = lang === 'kn';
  const [searchParams] = useSearchParams();

  const [members, setMembers] = useState<FamilyMember[]>([]);
  const [relationships, setRelationships] = useState<Relationship[]>([]);
  const [branches, setBranches] = useState<FamilyBranch[]>([]);
  const [loading, setLoading] = useState(true);

  const [perspectiveId, setPerspectiveId] = useState<string>('');
  const [query, setQuery] = useState(() => searchParams.get('q') || '');
  const [searchFocused, setSearchFocused] = useState(false);
  const [selectedTargetId, setSelectedTargetId] = useState<string>('');

  // Two-person comparison card
  const [personAId, setPersonAId] = useState<string>('');
  const [personBId, setPersonBId] = useState<string>('');
  const [twoPeopleResult, setTwoPeopleResult] = useState<RelationshipResult | null>(null);

  // Extra tools accordion/tabs at bottom (Who Am I Related To, Common Ancestors, AI Assistant)
  const [extraTool, setExtraTool] = useState<ExtraTool>('none');
  const [commonResult, setCommonResult] = useState<ReturnType<typeof findCommonAncestors> | null>(null);
  const [question, setQuestion] = useState('');
  const [assistantLoading, setAssistantLoading] = useState(false);
  const [chatHistory, setChatHistory] = useState<Array<{ q: string; a: AssistantAnswer }>>([]);

  useEffect(() => {
    const qParam = searchParams.get('q');
    if (qParam) setQuery(qParam);
    const targetParam = searchParams.get('target');
    if (targetParam) setSelectedTargetId(targetParam);
  }, [searchParams]);

  useEffect(() => {
    if (!activeFamily) return;
    const membersPath = `/api/families/${activeFamily.id}/members`;
    const branchesPath = `/api/families/${activeFamily.id}/branches`;

    const applyRelData = (
      mRes: { members: FamilyMember[]; relationships: Relationship[] },
      bRes: { branches: FamilyBranch[] }
    ) => {
      setMembers(mRes.members);
      setRelationships(mRes.relationships);
      setBranches(bRes.branches);

      const defaultSelf = activeFamily.linkedMemberId || mRes.members[0]?.id || '';
      const others = mRes.members.filter((m) => m.id !== defaultSelf);
      const defaultTarget = searchParams.get('target') || others[0]?.id || defaultSelf;

      setPerspectiveId((prev) => (prev && mRes.members.some((m) => m.id === prev) ? prev : defaultSelf));
      setSelectedTargetId((prev) => (prev && mRes.members.some((m) => m.id === prev) ? prev : defaultTarget));
      setPersonAId((prev) => (prev && mRes.members.some((m) => m.id === prev) ? prev : others[0]?.id || defaultSelf));
      setPersonBId((prev) => (prev && mRes.members.some((m) => m.id === prev) ? prev : others[1]?.id || defaultSelf));

      if (others[0] && (others[1] || defaultSelf)) {
        setTwoPeopleResult(
          calculateRelationship(
            others[0].id,
            others[1]?.id || defaultSelf,
            mRes.members,
            mRes.relationships,
            activeFamily.customKinshipTerms
          )
        );
      }
    };

    const cachedM = getCachedResponse<{ members: FamilyMember[]; relationships: Relationship[] }>(membersPath);
    const cachedB = getCachedResponse<{ branches: FamilyBranch[] }>(branchesPath);
    if (cachedM && cachedB) {
      applyRelData(cachedM, cachedB);
      setLoading(false);
    } else {
      setLoading(true);
    }

    Promise.all([
      cachedGet<{ members: FamilyMember[]; relationships: Relationship[] }>(membersPath),
      cachedGet<{ branches: FamilyBranch[] }>(branchesPath),
    ])
      .then(([mRes, bRes]) => applyRelData(mRes, bRes))
      .catch((err) => {
        if (!cachedM) notify(err.message, 'error');
      })
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeFamily?.id]);

  const branchNameMap = useMemo(() => {
    const map = new Map<string, string>();
    branches.forEach((b) => map.set(b.id, b.name));
    return map;
  }, [branches]);

  const searchMatches = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = members.filter((m) => m.id !== perspectiveId);
    if (!q) return list.slice(0, 6);
    return list
      .filter((m) => {
        const bName = m.branchId ? branchNameMap.get(m.branchId)?.toLowerCase() || '' : '';
        return (
          m.fullName.toLowerCase().includes(q) ||
          (m.nickname && m.nickname.toLowerCase().includes(q)) ||
          (m.currentLocation && m.currentLocation.toLowerCase().includes(q)) ||
          (m.nativePlace && m.nativePlace.toLowerCase().includes(q)) ||
          bName.includes(q)
        );
      })
      .slice(0, 8);
  }, [members, query, perspectiveId, branchNameMap]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchMatches.length > 0) {
      setSelectedTargetId(searchMatches[0].id);
      setSearchFocused(false);
    }
  };

  const selectedMember = members.find((m) => m.id === selectedTargetId) || null;
  const perspectiveMember = members.find((m) => m.id === perspectiveId) || null;
  const otherMembers = members.filter((m) => m.id !== perspectiveId);

  const activeResult = useMemo(() => {
    if (!perspectiveId || !selectedTargetId) return null;
    return calculateRelationship(
      perspectiveId,
      selectedTargetId,
      members,
      relationships,
      activeFamily?.customKinshipTerms
    );
  }, [perspectiveId, selectedTargetId, members, relationships, activeFamily?.customKinshipTerms]);

  const groupedRelatives = useMemo(() => {
    if (!perspectiveId) return [];
    const all = getAllRelationshipsFrom(perspectiveId, members, relationships, activeFamily?.customKinshipTerms);
    const groups = new Map<string, { titleEn: string; titleKn: string; items: typeof all }>();
    for (const item of all) {
      const existing = groups.get(item.categoryKey) || {
        titleEn: item.categoryEn,
        titleKn: item.categoryKn,
        items: [],
      };
      existing.items.push(item);
      groups.set(item.categoryKey, existing);
    }
    return Array.from(groups.entries());
  }, [perspectiveId, members, relationships, activeFamily?.customKinshipTerms]);

  const handleCompare = () => {
    if (!personAId || !personBId) return;
    setTwoPeopleResult(
      calculateRelationship(personAId, personBId, members, relationships, activeFamily?.customKinshipTerms)
    );
  };

  const handleSwapCompare = () => {
    const a = personAId;
    const b = personBId;
    setPersonAId(b);
    setPersonBId(a);
    setTwoPeopleResult(
      calculateRelationship(b, a, members, relationships, activeFamily?.customKinshipTerms)
    );
  };

  const askAssistant = async (text?: string) => {
    const q = (text ?? question).trim();
    if (!q || !activeFamily) return;
    setAssistantLoading(true);
    try {
      const res = await apiRequest<{ answer: AssistantAnswer }>(`/api/families/${activeFamily.id}/assistant`, {
        method: 'POST',
        body: JSON.stringify({ question: q, perspectiveMemberId: perspectiveId || null }),
      });
      setChatHistory((prev) => [{ q, a: res.answer }, ...prev]);
      if (!text) setQuestion('');
    } catch (err: any) {
      notify(err.message, 'error');
    } finally {
      setAssistantLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl space-y-6 pt-4">
        <Skeleton className="mx-auto h-36 max-w-xl rounded-3xl" />
        <Skeleton className="h-[420px] w-full rounded-3xl" />
      </div>
    );
  }

  const commonAncestorIds = new Set(activeResult?.commonAncestors.map((a) => a.id) || []);
  const personAObj = members.find((m) => m.id === personAId);
  const personBObj = members.find((m) => m.id === personBId);

  return (
    <div className="mx-auto max-w-4xl space-y-6 py-1">
      {/* 1. Centered Stitch Editorial Search Hero */}
      <section className="text-center space-y-3">
        <span className="inline-block rounded-full bg-[#FFEFD7] px-3.5 py-1 text-xs font-medium text-[#412D00]">
          {isKn ? 'ಸ್ಮಾರ್ಟ್ ಸಂಬಂಧ ಶೋಧಕ' : 'Smart Relationship Discovery'}
        </span>

        <h1 className="font-editorial text-4xl font-semibold tracking-tight text-[#252923] sm:text-[44px] sm:leading-[50px] dark:text-white">
          {isKn ? 'ನಾವು ಹೇಗೆ ಸಂಬಂಧಿಗಳು?' : 'How Are We Connected?'}
        </h1>

        <p className="mx-auto max-w-xl text-sm leading-relaxed text-[#414845] dark:text-[#C1C8C3]">
          {isKn
            ? 'ಯಾವುದೇ ಕುಟುಂಬ ಸದಸ್ಯರನ್ನು ಹುಡುಕಿ ಇಂಗ್ಲಿಷ್ ಮತ್ತು ಕನ್ನಡದಲ್ಲಿ ನಿಖರ ಸಂಬಂಧ ಹಾಗೂ ಮಾರ್ಗವನ್ನು ತಕ್ಷಣವೇ ನೋಡಿ.'
            : 'Search any family member to trace your exact lineage path with culturally authentic English and ಕನ್ನಡ kinship explanations.'}
        </p>

        {/* Centered Pill Search Bar with Find Path Button */}
        <div className="relative mx-auto max-w-xl pt-2">
          <form
            onSubmit={handleSearchSubmit}
            className="flex items-center rounded-full border border-[#C1C8C3]/80 bg-white py-1.5 pl-5 pr-1.5 shadow-[0_6px_24px_-12px_rgba(25,61,50,0.14)] focus-within:border-[#193D32] dark:border-[#2E3A33] dark:bg-[#171E1A]"
          >
            <Search className="h-4 w-4 shrink-0 text-[#717975]" />
            <input
              value={query}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
              onChange={(e) => {
                setQuery(e.target.value);
                setSearchFocused(true);
              }}
              placeholder={isKn ? 'ಕುಟುಂಬದ ಯಾರನ್ನಾದರೂ ಹುಡುಕಿ...' : 'Search anyone in your family...'}
              className="w-full bg-transparent px-3 py-2 text-sm text-[#252923] placeholder:text-[#717975] focus:outline-none dark:text-white"
            />
            <button
              type="submit"
              className="shrink-0 rounded-full bg-[#193D32] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#12362C] transition-colors cursor-pointer"
            >
              {isKn ? 'ಮಾರ್ಗ ಹುಡುಕಿ' : 'Find Path'}
            </button>
          </form>

          {/* Live Autocomplete Dropdown */}
          {searchFocused && query.trim().length > 0 && searchMatches.length > 0 && (
            <div className="absolute left-0 right-0 top-full z-30 mt-2 rounded-2xl border border-[#C1C8C3]/80 bg-white p-2 text-left shadow-xl dark:border-[#2E3A33] dark:bg-[#171E1A]">
              {searchMatches.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onMouseDown={() => {
                    setSelectedTargetId(m.id);
                    setQuery(m.fullName);
                    setSearchFocused(false);
                  }}
                  className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-xs hover:bg-[#E2F6E1]/70 dark:hover:bg-[#193D32]/50 cursor-pointer"
                >
                  <Avatar name={m.fullName} src={m.photoUrl} gender={m.gender} size="sm" />
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold text-[#252923] dark:text-white">{m.fullName}</div>
                    <div className="text-[11px] text-[#414845] dark:text-[#A5B9A5]">
                      {[m.nickname, m.currentLocation || m.nativePlace].filter(Boolean).join(' • ')}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Quick look up chips */}
        {otherMembers.length > 0 && (
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1 text-xs">
            <span className="text-[#414845] dark:text-[#A5B9A5]">
              {isKn ? 'ತ್ವರಿತ ಹುಡುಕಾಟ:' : 'Quick look up:'}
            </span>
            {otherMembers.slice(0, 4).map((m) => {
              const active = m.id === selectedTargetId;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setSelectedTargetId(m.id);
                    setQuery('');
                  }}
                  className={`rounded-full px-3.5 py-1 text-xs font-medium transition cursor-pointer ${
                    active
                      ? 'bg-[#E2F6E1] text-[#12362C] font-semibold'
                      : 'border border-[#C1C8C3]/80 bg-white text-[#414845] hover:border-[#193D32] dark:border-[#2E3A33] dark:bg-[#171E1A] dark:text-[#C1C8C3]'
                  }`}
                >
                  {m.fullName}
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* 2. Main Spotlight Relationship Card */}
      {selectedMember && activeResult ? (
        <section className="rounded-3xl border border-[#C1C8C3]/70 bg-white p-6 sm:p-8 space-y-6 shadow-[0_14px_40px_-20px_rgba(25,61,50,0.12)] dark:border-[#2A352E] dark:bg-[#171E1A]">
          {/* Top Summary Row */}
          <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
            <div className="flex items-center gap-5">
              <div className="rounded-full p-0.5 ring-2 ring-[#C4A46A]">
                <Avatar
                  name={selectedMember.fullName}
                  src={selectedMember.photoUrl}
                  gender={selectedMember.gender}
                  size="xl"
                />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#414845] dark:text-[#A5B9A5]">
                  <span>
                    Relationship to You ({perspectiveMember?.fullName || 'You'})
                  </span>
                  {members.length > 1 && (
                    <select
                      aria-label="Change perspective"
                      value={perspectiveId}
                      onChange={(e) => setPerspectiveId(e.target.value)}
                      className="rounded-full border border-[#C1C8C3]/80 bg-[#F8F7F2] px-2 py-0.5 text-[11px] font-medium text-[#252923] focus:outline-none dark:border-[#2E3A33] dark:bg-[#1E2722] dark:text-white"
                    >
                      {members.map((m) => (
                        <option key={m.id} value={m.id}>
                          From: {m.fullName}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <h2 className="font-editorial mt-0.5 text-3xl font-semibold text-[#252923] dark:text-white">
                  {selectedMember.fullName}
                </h2>
                <div className="mt-1 text-base font-semibold text-[#193D32] dark:text-[#E2F6E1]">
                  {activeResult.determined
                    ? `Your ${activeResult.labelEn}`
                    : 'Relationship information is incomplete.'}
                </div>
                <div className="mt-0.5 text-sm text-[#414845] dark:text-[#FFEFD7]">
                  {activeResult.determined
                    ? `ನಿಮ್ಮ ${activeResult.labelKn}`
                    : 'ಸಂಬಂಧದ ಮಾಹಿತಿ ಅಪೂರ್ಣವಾಗಿದೆ.'}
                </div>
              </div>
            </div>

            {/* Right Generation & Common Ancestor Badges */}
            <div className="flex flex-col gap-2.5 sm:items-end">
              <div className="rounded-2xl border border-[#C1C8C3]/50 bg-[#F5F4EF] px-4 py-2.5 text-center sm:min-w-[190px] dark:border-[#2E3A33] dark:bg-[#1E2722]">
                <div className="text-[10px] font-medium uppercase tracking-wider text-[#414845] dark:text-[#A5B9A5]">
                  Generation Difference
                </div>
                <div className="font-mono-heritage mt-0.5 text-xs font-semibold text-[#252923] dark:text-white">
                  {activeResult.generationDiff === 0
                    ? 'Same Generation'
                    : activeResult.generationDiff > 0
                      ? `+${activeResult.generationDiff} Generation Above`
                      : `${activeResult.generationDiff} Generation Below`}
                </div>
              </div>

              <div className="rounded-2xl border border-[#C1C8C3]/50 bg-[#F5F4EF] px-4 py-2.5 text-center sm:min-w-[190px] dark:border-[#2E3A33] dark:bg-[#1E2722]">
                <div className="text-[10px] font-medium uppercase tracking-wider text-[#414845] dark:text-[#A5B9A5]">
                  Common Ancestor
                </div>
                <div className="mt-0.5 text-xs font-semibold text-[#252923] dark:text-white">
                  {activeResult.commonAncestors.length > 0 ? (
                    <Link
                      to={`/members/${activeResult.commonAncestors[0].id}`}
                      className="hover:text-[#193D32] hover:underline dark:hover:text-[#E2F6E1]"
                    >
                      {activeResult.commonAncestors[0].fullName}
                    </Link>
                  ) : (
                    <span className="text-[#717975]">Direct / Not Shared</span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* VISUAL RELATIONSHIP JOURNEY */}
          {activeResult.path.length > 0 && (
            <div className="rounded-2xl border border-[#C1C8C3]/50 bg-[#F5F4EF] p-6 dark:border-[#2A352E] dark:bg-[#1E2722]">
              <div className="mb-5 text-[11px] font-semibold uppercase tracking-widest text-[#414845] dark:text-[#A5B9A5]">
                {isKn ? 'ದೃಶ್ಯ ಸಂಬಂಧದ ಪ್ರಯಾಣ' : 'VISUAL RELATIONSHIP JOURNEY'}
              </div>

              <div className="flex flex-wrap items-center justify-around gap-4">
                {activeResult.path.map((step, idx) => {
                  const isFirst = idx === 0;
                  const isLast = idx === activeResult.path.length - 1;
                  const isCommonRoot = !isFirst && !isLast && commonAncestorIds.has(step.memberId);
                  const stepMember = members.find((m) => m.id === step.memberId);

                  const pillStyle = isFirst || isLast
                    ? 'bg-[#E2F6E1] text-[#12362C]'
                    : isCommonRoot
                      ? 'bg-[#FFEFD7] text-[#412D00]'
                      : 'border border-[#C1C8C3] bg-white text-[#414845] dark:border-[#2E3A33] dark:bg-[#171E1A] dark:text-[#C1C8C3]';

                  const ringStyle = isFirst || isLast
                    ? 'ring-2 ring-[#193D32]'
                    : isCommonRoot
                      ? 'ring-2 ring-[#C4A46A]'
                      : 'ring-1 ring-[#C1C8C3]';

                  const stepRoleLabel = isFirst
                    ? isKn
                      ? 'ನೀವು'
                      : 'YOU'
                    : isCommonRoot
                      ? isKn
                        ? 'ಮೂಲ ಹಿರಿಯರು'
                        : 'COMMON ROOT'
                      : (isKn ? step.edgeLabelKn : step.edgeLabelEn).toUpperCase();

                  return (
                    <React.Fragment key={`${step.memberId}-${idx}`}>
                      {idx > 0 && <ArrowRight className="h-4 w-4 shrink-0 text-[#9A7A3E]" />}
                      <Link
                        to={`/members/${step.memberId}`}
                        className="group flex flex-col items-center gap-2 text-center"
                      >
                        <div className={`rounded-full p-0.5 transition-transform group-hover:scale-105 ${ringStyle}`}>
                          <Avatar
                            name={step.memberName}
                            src={stepMember?.photoUrl}
                            gender={stepMember?.gender}
                            size="lg"
                          />
                        </div>
                        <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold tracking-wider ${pillStyle}`}>
                          {stepRoleLabel}
                        </span>
                        <span className="text-xs font-semibold text-[#252923] group-hover:text-[#193D32] dark:text-white">
                          {step.memberName.split(' ')[0]}
                        </span>
                      </Link>
                    </React.Fragment>
                  );
                })}
              </div>
            </div>
          )}

          {/* Footer Links Row */}
          <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
            <Link
              to={`/members/${selectedMember.id}`}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#252923] hover:text-[#193D32] hover:underline dark:text-[#C1C8C3]"
            >
              <span>{isKn ? 'ಪೂರ್ಣ ಜೀವನ ಚರಿತ್ರೆ ನೋಡಿ' : 'View Full Biography'}</span>
              <UserCheck className="h-3.5 w-3.5" />
            </Link>

            {activeResult.pathMemberIds.length > 0 && (
              <Link
                to={`/tree?highlight=${activeResult.pathMemberIds.join(',')}&focus=${selectedMember.id}`}
                className="inline-flex items-center gap-2 rounded-full bg-[#193D32] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#12362C] transition-colors"
              >
                <Network className="h-3.5 w-3.5" />
                <span>{isKn ? 'ಕುಟುಂಬ ವೃಕ್ಷದಲ್ಲಿ ಸಂಪರ್ಕ ನೋಡಿ' : 'View Connection in Family Tree'}</span>
              </Link>
            )}
          </div>
        </section>
      ) : null}

      {/* 3. Find how two family members are related */}
      <section className="rounded-3xl border border-[#C1C8C3]/70 bg-white p-6 sm:p-8 space-y-5 dark:border-[#2A352E] dark:bg-[#171E1A]">
        <div>
          <h2 className="font-editorial text-2xl font-semibold text-[#252923] dark:text-white">
            {isKn ? 'ಇಬ್ಬರು ಕುಟುಂಬ ಸದಸ್ಯರು ಹೇಗೆ ಸಂಬಂಧಿಗಳು ಎಂಬುದನ್ನು ಹುಡುಕಿ' : 'Find how two family members are related'}
          </h2>
          <p className="mt-1 text-xs text-[#414845] dark:text-[#A5B9A5]">
            Compare any two relatives across paternal or maternal branches.
          </p>
        </div>

        <div className="grid gap-3 md:grid-cols-12 items-end">
          <label className="md:col-span-5 block space-y-1.5">
            <span className="block text-[11px] font-medium text-[#414845] dark:text-[#A5B9A5]">
              First Family Member
            </span>
            <select
              value={personAId}
              onChange={(e) => setPersonAId(e.target.value)}
              className="w-full rounded-xl border border-[#C1C8C3]/80 bg-white px-3.5 py-2.5 text-xs font-medium text-[#252923] focus:border-[#193D32] focus:outline-none dark:border-[#2E3A33] dark:bg-[#1E2722] dark:text-white"
            >
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.fullName} {m.currentLocation ? `(${m.currentLocation})` : ''}
                </option>
              ))}
            </select>
          </label>

          <div className="md:col-span-1 flex justify-center pb-1">
            <button
              type="button"
              onClick={handleSwapCompare}
              title="Swap members"
              className="rounded-full p-2 text-[#414845] hover:bg-[#F5F4EF] cursor-pointer dark:text-[#A5B9A5]"
            >
              <ArrowLeftRight className="h-4 w-4" />
            </button>
          </div>

          <label className="md:col-span-4 block space-y-1.5">
            <span className="block text-[11px] font-medium text-[#414845] dark:text-[#A5B9A5]">
              Second Family Member
            </span>
            <select
              value={personBId}
              onChange={(e) => setPersonBId(e.target.value)}
              className="w-full rounded-xl border border-[#C1C8C3]/80 bg-white px-3.5 py-2.5 text-xs font-medium text-[#252923] focus:border-[#193D32] focus:outline-none dark:border-[#2E3A33] dark:bg-[#1E2722] dark:text-white"
            >
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.fullName} {m.currentLocation ? `(${m.currentLocation})` : ''}
                </option>
              ))}
            </select>
          </label>

          <div className="md:col-span-2">
            <button
              type="button"
              onClick={handleCompare}
              className="w-full rounded-full bg-[#193D32] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#12362C] transition-colors cursor-pointer"
            >
              Compare
            </button>
          </div>
        </div>

        {twoPeopleResult && personAObj && personBObj && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#F5F4EF] px-5 py-3.5 text-xs dark:bg-[#1E2722]">
            <div className="text-[#252923] dark:text-white">
              {twoPeopleResult.determined ? (
                <>
                  <strong>{personAObj.fullName}</strong> is <strong>{personBObj.fullName}’s</strong>{' '}
                  {twoPeopleResult.labelEn} ({twoPeopleResult.labelKn}).
                </>
              ) : (
                'Relationship information is incomplete.'
              )}
            </div>
            <span className="font-mono-heritage text-[11px] font-medium text-[#414845] dark:text-[#A5B9A5]">
              {Math.abs(twoPeopleResult.generationDiff)} Generation{Math.abs(twoPeopleResult.generationDiff) === 1 ? '' : 's'} Apart
            </span>
          </div>
        )}
      </section>

      {/* 4. Subtle Secondary Kinship Tools (Who Am I Related To, Common Ancestors, Smart Assistant) */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-center gap-2">
          {[
            { key: 'grouped', label: isKn ? 'ನನಗೆ ಯಾರು ಏನಾಗಬೇಕು?' : 'Who Am I Related To?', icon: Users },
            { key: 'common', label: isKn ? 'ಸಾಮಾನ್ಯ ಪೂರ್ವಜರ ಶೋಧಕ' : 'Common Ancestor Finder', icon: GitMerge },
            { key: 'assistant', label: isKn ? 'ಕುಟುಂಬ ಇತಿಹಾಸ ಸಹಾಯಕ' : 'Family History Assistant', icon: Bot },
          ].map((tool) => {
            const Icon = tool.icon;
            const active = extraTool === tool.key;
            return (
              <button
                key={tool.key}
                type="button"
                onClick={() => {
                  const next = active ? 'none' : (tool.key as ExtraTool);
                  setExtraTool(next);
                  if (next === 'common' && personAId && personBId) {
                    setCommonResult(findCommonAncestors(personAId, personBId, members, relationships));
                  }
                }}
                className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-medium transition cursor-pointer ${
                  active
                    ? 'bg-[#193D32] text-white'
                    : 'border border-[#C1C8C3]/80 bg-white text-[#414845] hover:border-[#193D32] dark:border-[#2E3A33] dark:bg-[#171E1A] dark:text-[#C1C8C3]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {tool.label}
              </button>
            );
          })}
        </div>

        {extraTool === 'grouped' && (
          <div className="space-y-4">
            {groupedRelatives.map(([key, group]) => (
              <div
                key={key}
                className="rounded-2xl border border-[#C1C8C3]/60 bg-white p-5 dark:border-[#2A352E] dark:bg-[#171E1A]"
              >
                <h3 className="font-editorial mb-3 text-xl font-semibold text-[#252923] dark:text-white">
                  {isKn ? group.titleKn : group.titleEn} ({group.items.length})
                </h3>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {group.items.map(({ member, result }) => (
                    <Link
                      key={member.id}
                      to={`/members/${member.id}`}
                      className="flex items-center gap-3 rounded-xl bg-[#F5F4EF] p-3 hover:bg-[#E2F6E1]/60 transition dark:bg-[#1E2722]"
                    >
                      <Avatar name={member.fullName} src={member.photoUrl} gender={member.gender} size="sm" />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-xs font-bold">{member.fullName}</div>
                        <div className="truncate text-[11px] text-[#193D32] dark:text-[#E2F6E1]">
                          {isKn ? result.labelKn : result.labelEn}
                        </div>
                      </div>
                    </Link>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        {extraTool === 'common' && (
          <div className="rounded-3xl border border-[#C1C8C3]/60 bg-white p-6 space-y-4 dark:border-[#2A352E] dark:bg-[#171E1A]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm font-semibold">
                Common Ancestors between {personAObj?.fullName} and {personBObj?.fullName}
              </div>
              <button
                type="button"
                onClick={() => setCommonResult(findCommonAncestors(personAId, personBId, members, relationships))}
                className="rounded-full bg-[#193D32] px-4 py-1.5 text-xs font-semibold text-white cursor-pointer"
              >
                Recalculate
              </button>
            </div>
            {commonResult && commonResult.length === 0 ? (
              <p className="text-xs text-[#717975]">No shared blood ancestor recorded between these two members.</p>
            ) : (
              <div className="space-y-2">
                {commonResult?.map((item) => (
                  <Link
                    key={item.member.id}
                    to={`/members/${item.member.id}`}
                    className="flex items-center justify-between rounded-xl bg-[#F5F4EF] p-3 text-xs hover:bg-[#E2F6E1]/60 dark:bg-[#1E2722]"
                  >
                    <span className="font-semibold">{item.member.fullName}</span>
                    <span className="font-mono-heritage text-[#414845] dark:text-[#A5B9A5]">
                      {item.distA} gen above • {item.distB} gen above
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </div>
        )}

        {extraTool === 'assistant' && (
          <div className="rounded-3xl border border-[#C1C8C3]/60 bg-white p-6 space-y-4 dark:border-[#2A352E] dark:bg-[#171E1A]">
            <div className="flex flex-wrap gap-2">
              {[
                "Who is my father's elder brother?",
                'How many generations are recorded?',
                'Who is the oldest recorded member?',
                'Show all descendants of my grandfather',
              ].map((sample) => (
                <button
                  key={sample}
                  type="button"
                  onClick={() => askAssistant(sample)}
                  className="rounded-full bg-[#E2F6E1]/70 px-3 py-1 text-xs font-medium text-[#12362C] hover:bg-[#D3E8D3] cursor-pointer"
                >
                  {sample}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                askAssistant();
              }}
              className="flex gap-2"
            >
              <input
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Ask a verified question about your family tree..."
                className="flex-1 rounded-full border border-[#C1C8C3] bg-[#F8F7F2] px-4 py-2 text-sm focus:border-[#193D32] focus:outline-none dark:border-[#2E3A33] dark:bg-[#1E2722]"
              />
              <button
                type="submit"
                disabled={assistantLoading}
                className="rounded-full bg-[#193D32] px-5 py-2 text-white hover:bg-[#12362C] cursor-pointer"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>

            {chatHistory.map((item, i) => (
              <div key={i} className="rounded-2xl bg-[#F5F4EF] p-4 text-xs space-y-1 dark:bg-[#1E2722]">
                <div className="font-semibold text-[#193D32] dark:text-[#A5B9A5]">Q: {item.q}</div>
                <div className="text-sm font-medium text-[#252923] dark:text-white">{item.a.answerEn}</div>
                <div className="text-sm text-[#412D00] dark:text-[#FFEFD7]">{item.a.answerKn}</div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
