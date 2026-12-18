import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { toPng } from 'html-to-image';
import { jsPDF } from 'jspdf';
import {
  ArrowLeftRight,
  ArrowRight,
  ChevronDown,
  ChevronRight,
  Search,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { FamilyBranch, FamilyMember, Gender, Relationship } from '../../shared/types';
import { calculateRelationship, computeGenerations } from '../../shared/relationshipEngine';
import { useApp } from '../context/AppContext';
import { getT } from '../i18n/translations';
import { apiRequest, cachedGet, getCachedResponse } from '../lib/api';
import { formatDmyInput, toStorageIso } from '../lib/dateFormat';
import { FamilyTreeCanvas, type RelativeKind } from '../components/FamilyTreeCanvas';
import { Avatar, Button, EmptyState, Input, LocationSuggestInput, mergeLocationSuggestions, Modal, Select, Skeleton } from '../components/ui';

export const FamilyTreePage: React.FC = () => {
  const { activeFamily, lang, notify } = useApp();
  const t = getT(lang);
  const [searchParams, setSearchParams] = useSearchParams();
  const flowRef = useRef<HTMLDivElement | null>(null);

  const [members, setMembers] = useState<FamilyMember[]>([]);
  const [relationships, setRelationships] = useState<Relationship[]>([]);
  const [branches, setBranches] = useState<FamilyBranch[]>([]);
  const [loading, setLoading] = useState(true);

  const [viewMode, setViewMode] = useState<'generation' | 'radial'>('generation');
  const [branchFilter, setBranchFilter] = useState<string>('');
  const [direction, setDirection] = useState<'vertical' | 'horizontal'>('vertical');
  const [focusMode, setFocusMode] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [focusMemberId, setFocusMemberId] = useState<string | null>(null);
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
  const [highlightedIds, setHighlightedIds] = useState<string[]>(() => {
    const h = searchParams.get('highlight');
    return h ? h.split(',').filter(Boolean) : [];
  });

  // Path Between Two Modal
  const [pathModalOpen, setPathModalOpen] = useState(false);
  const [pathFromId, setPathFromId] = useState('');
  const [pathToId, setPathToId] = useState('');
  const [tracedBanner, setTracedBanner] = useState<{
    fromName: string;
    toName: string;
    summaryEn: string;
    summaryKn: string;
  } | null>(null);

  // Quick Add Relative Modal State
  const [addKind, setAddKind] = useState<RelativeKind | null>(null);
  const [addTargetMember, setAddTargetMember] = useState<FamilyMember | null>(null);
  const [addMode, setAddMode] = useState<'new' | 'existing'>('new');
  const [quickName, setQuickName] = useState('');
  const [quickGender, setQuickGender] = useState<Gender>('male');
  const [quickDob, setQuickDob] = useState('');
  const [quickLocation, setQuickLocation] = useState('');
  const [quickIsLiving, setQuickIsLiving] = useState(true);
  const [showMoreFields, setShowMoreFields] = useState(false);
  const [existingTargetId, setExistingTargetId] = useState('');
  const [linkPartnerAsOtherParent, setLinkPartnerAsOtherParent] = useState(true);
  const [fatherName, setFatherName] = useState('');
  const [fatherDob, setFatherDob] = useState('');
  const [motherName, setMotherName] = useState('');
  const [motherDob, setMotherDob] = useState('');
  const [existingFatherId, setExistingFatherId] = useState('');
  const [existingMotherId, setExistingMotherId] = useState('');
  const [savingQuick, setSavingQuick] = useState(false);
  const [updatingGen, setUpdatingGen] = useState(false);

  const treeGens = useMemo(() => computeGenerations(members, relationships), [members, relationships]);

  const handleManualGenerationChange = async (member: FamilyMember, nextGen: string) => {
    if (!activeFamily) return;
    setUpdatingGen(true);
    try {
      const genValue = nextGen ? Number(nextGen) : null;
      await apiRequest(`/api/families/${activeFamily.id}/members/${member.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ generation: genValue }),
      });
      notify(genValue ? `${member.fullName} moved to Generation ${genValue}` : `${member.fullName} set to Auto generation`);
      await loadTree(member.id);
    } catch (err: any) {
      notify(err.message, 'error');
    } finally {
      setUpdatingGen(false);
    }
  };

  const loadTree = async (selectIdAfter?: string) => {
    if (!activeFamily) return;
    const membersPath = `/api/families/${activeFamily.id}/members`;
    const branchesPath = `/api/families/${activeFamily.id}/branches`;
    const applyLoaded = (
      mRes: { members: FamilyMember[]; relationships: Relationship[] },
      bRes: { branches: FamilyBranch[] }
    ) => {
      setMembers(mRes.members);
      setRelationships(mRes.relationships);
      setBranches(bRes.branches);

      if (selectIdAfter && mRes.members.some((m) => m.id === selectIdAfter)) {
        setSelectedMemberId(selectIdAfter);
        setFocusMemberId(selectIdAfter);
      } else {
        setSelectedMemberId((prev) => {
          if (prev && mRes.members.some((m) => m.id === prev)) return prev;
          const focusParam = searchParams.get('focus');
          if (focusParam && mRes.members.some((m) => m.id === focusParam)) return focusParam;
          if (activeFamily.linkedMemberId && mRes.members.some((m) => m.id === activeFamily.linkedMemberId)) {
            return activeFamily.linkedMemberId;
          }
          return mRes.members[0]?.id || null;
        });
      }
    };

    const cachedM = getCachedResponse<{ members: FamilyMember[]; relationships: Relationship[] }>(membersPath);
    const cachedB = getCachedResponse<{ branches: FamilyBranch[] }>(branchesPath);
    if (cachedM && cachedB && !selectIdAfter) {
      applyLoaded(cachedM, cachedB);
      setLoading(false);
    }

    try {
      const [mRes, bRes] = await Promise.all([
        cachedGet<{ members: FamilyMember[]; relationships: Relationship[] }>(membersPath),
        cachedGet<{ branches: FamilyBranch[] }>(branchesPath),
      ]);
      applyLoaded(mRes, bRes);
    } catch (err: any) {
      if (!cachedM) notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (activeFamily) {
      const hasCached =
        getCachedResponse(`/api/families/${activeFamily.id}/members`) &&
        getCachedResponse(`/api/families/${activeFamily.id}/branches`);
      if (!hasCached) setLoading(true);
    }
    loadTree();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeFamily?.id]);

  useEffect(() => {
    const h = searchParams.get('highlight');
    if (h) setHighlightedIds(h.split(',').filter(Boolean));
    const focus = searchParams.get('focus');
    if (focus) {
      setFocusMemberId(focus);
      setSelectedMemberId(focus);
    }
  }, [searchParams]);

  const selfId = activeFamily?.linkedMemberId || null;

  const sideMemberSets = useMemo(() => {
    const paternal = new Set<string>();
    const maternal = new Set<string>();
    if (!selfId) return { paternal, maternal };

    const parentEdges = relationships.filter((r) => r.type === 'parent_child');
    const spouseEdges = relationships.filter((r) => r.type === 'spouse');
    const memberMap = new Map(members.map((m) => [m.id, m]));

    const collectLineage = (rootParentId: string | undefined, target: Set<string>) => {
      target.add(selfId);
      // Include self spouses & children so the tree stays grounded
      for (const r of spouseEdges) {
        if (r.memberAId === selfId) target.add(r.memberBId);
        if (r.memberBId === selfId) target.add(r.memberAId);
      }
      if (!rootParentId) return;
      const queue = [rootParentId];
      while (queue.length > 0) {
        const cur = queue.shift()!;
        if (target.has(cur)) continue;
        target.add(cur);
        // Include ancestors and descendants/spouses of this side parent (excluding crossing into the other parent of self)
        for (const r of parentEdges) {
          if (r.memberBId === cur) queue.push(r.memberAId);
          if (r.memberAId === cur && r.memberBId !== selfId) queue.push(r.memberBId);
        }
        for (const r of spouseEdges) {
          if (r.memberAId === cur) target.add(r.memberBId);
          if (r.memberBId === cur) target.add(r.memberAId);
        }
      }
      for (const r of parentEdges) {
        if (r.memberAId === selfId) target.add(r.memberBId);
      }
    };

    const selfParents = parentEdges.filter((r) => r.memberBId === selfId).map((r) => memberMap.get(r.memberAId));
    const father = selfParents.find((p) => p?.gender === 'male');
    const mother = selfParents.find((p) => p?.gender === 'female');
    collectLineage(father?.id, paternal);
    collectLineage(mother?.id, maternal);
    return { paternal, maternal };
  }, [members, relationships, selfId]);

  const filteredMembers = useMemo(() => {
    if (!branchFilter) return members;
    if (branchFilter === '__nuclear__') {
      const anchorId = selectedMemberId || selfId || members[0]?.id;
      if (!anchorId) return members;
      const keep = new Set<string>([anchorId]);
      const spouses = new Set<string>();
      for (const r of relationships) {
        if (r.type === 'spouse') {
          if (r.memberAId === anchorId) {
            keep.add(r.memberBId);
            spouses.add(r.memberBId);
          } else if (r.memberBId === anchorId) {
            keep.add(r.memberAId);
            spouses.add(r.memberAId);
          }
        }
      }
      // Parents of anchor & parents of spouse(s), plus children of anchor/spouses (and children's spouses)
      const childrenIds = new Set<string>();
      for (const r of relationships) {
        if (r.type === 'parent_child') {
          if (r.memberBId === anchorId || spouses.has(r.memberBId)) {
            keep.add(r.memberAId);
          }
          if (r.memberAId === anchorId || spouses.has(r.memberAId)) {
            keep.add(r.memberBId);
            childrenIds.add(r.memberBId);
          }
        }
      }
      for (const r of relationships) {
        if (r.type === 'spouse') {
          if (childrenIds.has(r.memberAId)) keep.add(r.memberBId);
          if (childrenIds.has(r.memberBId)) keep.add(r.memberAId);
        }
      }
      return members.filter((m) => keep.has(m.id));
    }
    if (branchFilter === '__paternal__') {
      if (sideMemberSets.paternal.size > 1) {
        return members.filter((m) => sideMemberSets.paternal.has(m.id));
      }
      const patIds = new Set(
        branches
          .filter((b) => /father|paternal|uncle|ದೊಡ್ಡಪ್ಪ|ಚಿಕ್ಕಪ್ಪ|ತಂದೆ/i.test(`${b.name} ${b.nameKn || ''}`))
          .map((b) => b.id)
      );
      return patIds.size > 0 ? members.filter((m) => m.branchId && patIds.has(m.branchId)) : members;
    }
    if (branchFilter === '__maternal__') {
      if (sideMemberSets.maternal.size > 1) {
        return members.filter((m) => sideMemberSets.maternal.has(m.id));
      }
      const matIds = new Set(
        branches
          .filter((b) => /mother|maternal|ತಾಯಿ/i.test(`${b.name} ${b.nameKn || ''}`))
          .map((b) => b.id)
      );
      return matIds.size > 0 ? members.filter((m) => m.branchId && matIds.has(m.branchId)) : members;
    }
    return members.filter((m) => m.branchId === branchFilter);
  }, [members, branches, branchFilter, sideMemberSets, relationships, selectedMemberId, selfId]);

  const selectedMember = useMemo(
    () => members.find((m) => m.id === selectedMemberId) || null,
    [members, selectedMemberId]
  );

  const selectedRelResult = useMemo(() => {
    if (!selectedMember || !selfId) return null;
    return calculateRelationship(
      selfId,
      selectedMember.id,
      members,
      relationships,
      activeFamily?.customKinshipTerms
    );
  }, [selectedMember, selfId, members, relationships, activeFamily?.customKinshipTerms]);

  const selectedBranchName = useMemo(() => {
    if (selectedMember?.branchId) {
      const b = branches.find((br) => br.id === selectedMember.branchId);
      if (b) return lang === 'kn' && b.nameKn ? b.nameKn : b.name;
    }
    const key = selectedRelResult?.relationKey || '';
    if (key === 'husband' || key === 'wife' || key.includes('in_law')) {
      return lang === 'kn' ? 'ಸಂಗಾತಿ ಶಾಖೆ' : 'Spouse Line';
    }
    if (key.includes('paternal') || key === 'father' || (selectedMember && sideMemberSets.paternal.has(selectedMember.id) && selectedMember.id !== selfId && !sideMemberSets.maternal.has(selectedMember.id))) {
      return lang === 'kn' ? 'ತಂದೆಯ ಕಡೆ' : 'Paternal';
    }
    if (key.includes('maternal') || key === 'mother' || (selectedMember && sideMemberSets.maternal.has(selectedMember.id) && selectedMember.id !== selfId && !sideMemberSets.paternal.has(selectedMember.id))) {
      return lang === 'kn' ? 'ತಾಯಿಯ ಕಡೆ' : 'Maternal';
    }
    return lang === 'kn' ? 'ಪ್ರಮುಖ ಕುಟುಂಬ' : 'Core Family';
  }, [selectedMember, selectedRelResult, branches, sideMemberSets, selfId, lang]);

  const targetForAdd = addTargetMember || selectedMember;

  const targetParents = useMemo(() => {
    if (!targetForAdd) return [];
    return relationships
      .filter((r) => r.type === 'parent_child' && r.memberBId === targetForAdd.id)
      .map((r) => r.memberAId);
  }, [relationships, targetForAdd]);

  const targetSpouses = useMemo(() => {
    if (!targetForAdd) return [];
    const ids = relationships
      .filter((r) => r.type === 'spouse' && (r.memberAId === targetForAdd.id || r.memberBId === targetForAdd.id))
      .map((r) => (r.memberAId === targetForAdd.id ? r.memberBId : r.memberAId));
    return members.filter((m) => ids.includes(m.id));
  }, [relationships, members, targetForAdd]);

  const locationSuggestions = useMemo(
    () => mergeLocationSuggestions(members.flatMap((m) => [m.currentLocation, m.nativePlace])),
    [members]
  );

  const searchMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return filteredMembers
      .filter(
        (m) =>
          m.fullName.toLowerCase().includes(q) ||
          (m.nickname && m.nickname.toLowerCase().includes(q)) ||
          (m.currentLocation && m.currentLocation.toLowerCase().includes(q)) ||
          (m.nativePlace && m.nativePlace.toLowerCase().includes(q))
      )
      .slice(0, 6);
  }, [filteredMembers, searchQuery]);

  const handleSelectMember = (m: FamilyMember) => {
    setSelectedMemberId(m.id);
    setTracedBanner(null);
    setHighlightedIds([]);
  };

  const openPathModal = () => {
    setPathFromId(selfId || members[0]?.id || '');
    setPathToId(
      selectedMember && selectedMember.id !== (selfId || members[0]?.id)
        ? selectedMember.id
        : members.find((m) => m.id !== (selfId || members[0]?.id))?.id || ''
    );
    setPathModalOpen(true);
  };

  const handleTracePathSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pathFromId || !pathToId) return;
    const fromM = members.find((m) => m.id === pathFromId);
    const toM = members.find((m) => m.id === pathToId);
    if (!fromM || !toM) return;
    const res = calculateRelationship(pathFromId, pathToId, members, relationships, activeFamily?.customKinshipTerms);
    if (res.determined && res.pathMemberIds.length > 0) {
      setHighlightedIds(res.pathMemberIds);
      setSelectedMemberId(toM.id);
      setFocusMemberId(toM.id);
      setTracedBanner({
        fromName: fromM.fullName,
        toName: toM.fullName,
        summaryEn: res.explanationEn,
        summaryKn: res.explanationKn,
      });
      setPathModalOpen(false);
    } else {
      notify(lang === 'kn' ? 'ಈ ಇಬ್ಬರು ಸದಸ್ಯರ ನಡುವೆ ನೇರ ಮಾರ್ಗ ಸಿಗಲಿಲ್ಲ.' : 'No connected lineage path found between these two members.', 'error');
    }
  };

  const openAddRelative = (person: FamilyMember, kind: RelativeKind) => {
    setAddTargetMember(person);
    setSelectedMemberId(person.id);
    setAddKind(kind);
    setAddMode('new');
    setQuickName('');
    setQuickDob('');
    setQuickLocation('');
    setQuickIsLiving(true);
    setShowMoreFields(false);
    setExistingTargetId('');
    setFatherName('');
    setFatherDob('');
    setMotherName('');
    setMotherDob('');
    setExistingFatherId('');
    setExistingMotherId('');
    setLinkPartnerAsOtherParent(true);

    if (kind === 'partner') {
      setQuickGender(person.gender === 'male' ? 'female' : person.gender === 'female' ? 'male' : 'unknown');
    } else {
      setQuickGender('male');
    }
  };

  const handleQuickAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeFamily || !targetForAdd || !addKind) return;
    setSavingQuick(true);

    try {
      let focusNewId: string | undefined;

      if (addKind === 'parents') {
        if (addMode === 'new') {
          if (!fatherName.trim() && !motherName.trim()) {
            notify('Please enter at least Father or Mother name', 'error');
            setSavingQuick(false);
            return;
          }
          let createdFatherId: string | null = null;
          let createdMotherId: string | null = null;

          if (fatherName.trim()) {
            const resF = await apiRequest<{ member: FamilyMember }>(`/api/families/${activeFamily.id}/members`, {
              method: 'POST',
              body: JSON.stringify({
                fullName: fatherName.trim(),
                gender: 'male',
                dateOfBirth: toStorageIso(fatherDob),
                isLiving: true,
                childIds: [targetForAdd.id],
              }),
            });
            createdFatherId = resF.member.id;
            focusNewId = createdFatherId;
          }

          if (motherName.trim()) {
            const resM = await apiRequest<{ member: FamilyMember }>(`/api/families/${activeFamily.id}/members`, {
              method: 'POST',
              body: JSON.stringify({
                fullName: motherName.trim(),
                gender: 'female',
                dateOfBirth: toStorageIso(motherDob),
                isLiving: true,
                spouseId: createdFatherId,
                childIds: [targetForAdd.id],
              }),
            });
            createdMotherId = resM.member.id;
            if (!focusNewId) focusNewId = createdMotherId;
          }
          notify(lang === 'kn' ? 'ಪೋಷಕರನ್ನು ಸೇರಿಸಲಾಗಿದೆ!' : 'Parents added!');
        } else {
          if (!existingFatherId && !existingMotherId) {
            notify('Select at least one existing parent', 'error');
            setSavingQuick(false);
            return;
          }
          if (existingFatherId) {
            await apiRequest(`/api/families/${activeFamily.id}/relationships`, {
              method: 'POST',
              body: JSON.stringify({ memberAId: existingFatherId, memberBId: targetForAdd.id, type: 'parent_child' }),
            });
            focusNewId = existingFatherId;
          }
          if (existingMotherId) {
            await apiRequest(`/api/families/${activeFamily.id}/relationships`, {
              method: 'POST',
              body: JSON.stringify({ memberAId: existingMotherId, memberBId: targetForAdd.id, type: 'parent_child' }),
            });
            if (!focusNewId) focusNewId = existingMotherId;
          }
          notify('Existing parent(s) linked!');
        }
      } else if (addMode === 'existing') {
        if (!existingTargetId) {
          notify('Please choose an existing member', 'error');
          setSavingQuick(false);
          return;
        }
        if (addKind === 'partner') {
          await apiRequest(`/api/families/${activeFamily.id}/relationships`, {
            method: 'POST',
            body: JSON.stringify({ memberAId: targetForAdd.id, memberBId: existingTargetId, type: 'spouse', subtype: 'married' }),
          });
        } else if (addKind === 'sibling') {
          await apiRequest(`/api/families/${activeFamily.id}/relationships`, {
            method: 'POST',
            body: JSON.stringify({ memberAId: targetForAdd.id, memberBId: existingTargetId, type: 'sibling', subtype: 'full' }),
          });
        } else if (addKind === 'child') {
          await apiRequest(`/api/families/${activeFamily.id}/relationships`, {
            method: 'POST',
            body: JSON.stringify({ memberAId: targetForAdd.id, memberBId: existingTargetId, type: 'parent_child' }),
          });
        }
        focusNewId = existingTargetId;
        notify('Relative connected!');
      } else {
        const payload: Record<string, unknown> = {
          fullName: quickName.trim(),
          gender: quickGender,
          dateOfBirth: toStorageIso(quickDob),
          currentLocation: quickLocation.trim() || null,
          isLiving: quickIsLiving,
          branchId: targetForAdd.branchId || null,
        };

        if (addKind === 'partner') {
          payload.spouseId = targetForAdd.id;
        } else if (addKind === 'child') {
          if (targetForAdd.gender === 'female') {
            payload.motherId = targetForAdd.id;
            if (linkPartnerAsOtherParent && targetSpouses[0]) payload.fatherId = targetSpouses[0].id;
          } else {
            payload.fatherId = targetForAdd.id;
            if (linkPartnerAsOtherParent && targetSpouses[0]) payload.motherId = targetSpouses[0].id;
          }
        } else if (addKind === 'sibling') {
          if (targetParents.length > 0) {
            const p1 = members.find((m) => m.id === targetParents[0]);
            const p2 = targetParents[1] ? members.find((m) => m.id === targetParents[1]) : undefined;
            if (p1?.gender === 'female') payload.motherId = p1.id;
            else if (p1) payload.fatherId = p1.id;
            if (p2?.gender === 'female' && !payload.motherId) payload.motherId = p2.id;
            else if (p2 && !payload.fatherId) payload.fatherId = p2.id;
          } else {
            payload.siblingIds = [targetForAdd.id];
          }
        }

        const res = await apiRequest<{ member: FamilyMember }>(`/api/families/${activeFamily.id}/members`, {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        focusNewId = res.member.id;
        notify(`${res.member.fullName} added!`);
      }

      setAddKind(null);
      setAddTargetMember(null);
      await loadTree(focusNewId);
    } catch (err: any) {
      notify(err.message, 'error');
    } finally {
      setSavingQuick(false);
    }
  };

  const handleExportPng = async () => {
    if (!flowRef.current) return;
    try {
      const dataUrl = await toPng(flowRef.current, { backgroundColor: '#ffffff', pixelRatio: 2 });
      const link = document.createElement('a');
      link.download = `${activeFamily?.name || 'vamsha'}-family-tree.png`;
      link.href = dataUrl;
      link.click();
      notify('Family tree downloaded as PNG');
    } catch {
      notify('Unable to export tree image', 'error');
    }
  };

  const handleExportPdf = async () => {
    if (!flowRef.current) return;
    try {
      const dataUrl = await toPng(flowRef.current, { backgroundColor: '#ffffff', pixelRatio: 2 });
      const pdf = new jsPDF({ orientation: 'landscape', unit: 'px', format: 'a4' });
      const w = pdf.internal.pageSize.getWidth();
      const h = pdf.internal.pageSize.getHeight();
      pdf.setFontSize(14);
      pdf.text(`${activeFamily?.name || 'Vamsha'} – Family Tree`, 24, 24);
      pdf.addImage(dataUrl, 'PNG', 20, 36, w - 40, h - 56);
      pdf.save(`${activeFamily?.name || 'vamsha'}-family-tree.pdf`);
      notify('Family tree exported as PDF');
    } catch {
      notify('Unable to export PDF', 'error');
    }
  };

  if (loading) {
    return <Skeleton className="h-[calc(100vh-8rem)] w-full rounded-3xl" />;
  }

  const otherMembers = members.filter((m) => m.id !== targetForAdd?.id);

  return (
    <div className="w-full space-y-4">
      {/* Stitch Explorer Header Bar (aligned 8+4 columns matching canvas & inspector) */}
      <div className="no-print grid grid-cols-1 gap-3 lg:grid-cols-12 lg:gap-5 items-center">
        <div className="lg:col-span-8 flex flex-wrap items-center justify-between gap-2">
          <h1 className="font-editorial text-[22px] xl:text-[25px] font-semibold tracking-tight text-[#252923] dark:text-white whitespace-nowrap">
            {lang === 'kn' ? 'ಕುಟುಂಬ ವೃಕ್ಷ ಪರಿಶೋಧಕ' : 'Family Constellation Explorer'}
          </h1>

          <div className="flex flex-wrap items-center gap-2">
            {/* Generation View / Radial View Toggle Pill */}
            <div className="inline-flex items-center rounded-full border border-[#C1C8C3]/70 bg-white p-0.5 shadow-2xs dark:border-[#2E3A33] dark:bg-[#171E1A]">
              <button
                type="button"
                onClick={() => setViewMode('generation')}
                className={`rounded-full px-3 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  viewMode === 'generation'
                    ? 'bg-[#193D32] text-white'
                    : 'text-[#414845] hover:text-[#252923] dark:text-[#C1C8C3] dark:hover:text-white'
                }`}
              >
                {lang === 'kn' ? 'ತಲೆಮಾರು ನೋಟ' : 'Generation View'}
              </button>
              <button
                type="button"
                onClick={() => setViewMode('radial')}
                className={`rounded-full px-3 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  viewMode === 'radial'
                    ? 'bg-[#193D32] text-white'
                    : 'text-[#414845] hover:text-[#252923] dark:text-[#C1C8C3] dark:hover:text-white'
                }`}
              >
                {lang === 'kn' ? 'ವೃತ್ತಾಕಾರ ನೋಟ' : 'Radial View'}
              </button>
            </div>

            {/* Branch Filter Pill Bar */}
            <div className="inline-flex items-center rounded-full border border-[#C1C8C3]/70 bg-white p-0.5 shadow-2xs dark:border-[#2E3A33] dark:bg-[#171E1A]">
              <button
                type="button"
                onClick={() => setBranchFilter('')}
                className={`rounded-full px-3 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  branchFilter === ''
                    ? 'bg-[#EFEEE9] text-[#252923] font-semibold dark:bg-[#2A352E] dark:text-white'
                    : 'text-[#414845] hover:text-[#252923] dark:text-[#C1C8C3]'
                }`}
              >
                {t.tree.allBranches}
              </button>
              <button
                type="button"
                onClick={() => setBranchFilter('__paternal__')}
                className={`rounded-full px-3 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  branchFilter === '__paternal__'
                    ? 'bg-[#EFEEE9] text-[#252923] font-semibold dark:bg-[#2A352E] dark:text-white'
                    : 'text-[#414845] hover:text-[#252923] dark:text-[#C1C8C3]'
                }`}
              >
                {lang === 'kn' ? 'ತಂದೆಯ ಕಡೆ' : 'Paternal'}
              </button>
              <button
                type="button"
                onClick={() => setBranchFilter('__maternal__')}
                className={`rounded-full px-3 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  branchFilter === '__maternal__'
                    ? 'bg-[#EFEEE9] text-[#252923] font-semibold dark:bg-[#2A352E] dark:text-white'
                    : 'text-[#414845] hover:text-[#252923] dark:text-[#C1C8C3]'
                }`}
              >
                {lang === 'kn' ? 'ತಾಯಿಯ ಕಡೆ' : 'Maternal'}
              </button>
              <button
                type="button"
                onClick={() => setBranchFilter(branchFilter === '__nuclear__' ? '' : '__nuclear__')}
                title="Show only Selected Person's Parents, Couple & Children"
                className={`rounded-full px-3 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  branchFilter === '__nuclear__'
                    ? 'bg-[#193D32] text-white font-semibold'
                    : 'text-[#414845] hover:text-[#252923] dark:text-[#C1C8C3]'
                }`}
              >
                {lang === 'kn' ? 'ದಂಪತಿ & ಮಕ್ಕಳು' : 'Couple & Children'}
              </button>
            </div>
          </div>
        </div>

        {/* Right: Locate Member + Path Between Two (aligned above right Inspector card) */}
        <div className="lg:col-span-4 flex items-center justify-between gap-2.5">
          <div className="relative flex-1 min-w-0">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#717975]" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={lang === 'kn' ? 'ಸದಸ್ಯರನ್ನು ಹುಡುಕಿ...' : 'Locate member...'}
              className="w-full rounded-full border border-[#C1C8C3]/80 bg-white py-1.5 pl-9 pr-3.5 text-xs text-[#252923] placeholder:text-[#717975] shadow-2xs focus:border-[#193D32] focus:outline-none dark:border-[#2E3A33] dark:bg-[#171E1A] dark:text-white"
            />
            {searchMatches.length > 0 && (
              <div className="absolute left-0 top-full z-30 mt-1.5 w-64 rounded-2xl border border-[#C1C8C3]/80 bg-white p-1.5 shadow-xl dark:border-[#2E3A33] dark:bg-[#171E1A]">
                {searchMatches.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setFocusMemberId(m.id);
                      handleSelectMember(m);
                      setSearchQuery('');
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-xs hover:bg-[#E2F6E1]/60 dark:hover:bg-[#193D32]/40 cursor-pointer"
                  >
                    <Avatar name={m.fullName} src={m.photoUrl} gender={m.gender} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-semibold text-[#252923] dark:text-white">{m.fullName}</div>
                      <div className="truncate text-[10px] text-[#717975] dark:text-[#A5B9A5]">
                        {m.currentLocation || m.nativePlace || 'Family Member'}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={openPathModal}
            className="shrink-0 inline-flex items-center gap-1.5 rounded-full bg-[#FFEFD7] px-3 py-1.5 text-[11px] font-semibold text-[#412D00] shadow-2xs hover:bg-[#f7e2be] transition-colors cursor-pointer whitespace-nowrap"
          >
            <ArrowLeftRight className="h-3.5 w-3.5" />
            {lang === 'kn' ? 'ಇಬ್ಬರ ನಡುವಿನ ಮಾರ್ಗ' : 'Path Between Two'}
          </button>
        </div>
      </div>

      {/* Main Split Grid: Constellation Canvas + Selected Member Inspector */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:h-[calc(100vh-11.5rem)] lg:min-h-[590px] items-stretch">
        {/* Left: Constellation Canvas Card */}
        <div
          className={`relative h-[580px] lg:h-full overflow-hidden rounded-3xl border border-[#C1C8C3]/60 bg-white shadow-sm dark:border-[#2E3A33] dark:bg-[#171E1A] ${
            focusMode || !selectedMember ? 'lg:col-span-12' : 'lg:col-span-8'
          }`}
        >
          {filteredMembers.length === 0 ? (
            <div className="flex h-full items-center justify-center p-6">
              <EmptyState
                icon={<Users className="h-8 w-8" />}
                title={lang === 'kn' ? 'ಕುಟುಂಬ ವೃಕ್ಷ ಖಾಲಿಯಾಗಿದೆ' : 'Your Family Tree is Empty'}
                description="Add your first family member to begin building your tree."
                action={
                  <Link to="/members/new">
                    <Button variant="primary">{t.dashboard.addMember}</Button>
                  </Link>
                }
              />
            </div>
          ) : (
            <FamilyTreeCanvas
              members={filteredMembers}
              relationships={relationships}
              branches={branches}
              selfMemberId={selfId}
              selectedMemberId={selectedMember?.id}
              highlightedIds={highlightedIds}
              direction={direction}
              viewMode={viewMode}
              focusMode={focusMode}
              onToggleDirection={() => setDirection((d) => (d === 'vertical' ? 'horizontal' : 'vertical'))}
              onToggleFocusMode={() => setFocusMode((f) => !f)}
              onExportPng={handleExportPng}
              onExportPdf={handleExportPdf}
              lang={lang}
              focusMemberId={focusMemberId}
              onSelectMember={handleSelectMember}
              onQuickAddRelative={openAddRelative}
              flowContainerRef={flowRef}
            />
          )}

          {/* Traced Path Banner (shown only after using Path Between Two) */}
          {tracedBanner && (
            <div className="no-print absolute top-4 left-1/2 z-20 flex -translate-x-1/2 items-center gap-3 rounded-full border border-[#C4A46A] bg-[#FFEFD7]/95 px-4 py-1.5 text-xs text-[#412D00] shadow-md backdrop-blur-xs max-w-[85%]">
              <span className="truncate font-medium">
                {lang === 'kn' ? tracedBanner.summaryKn : tracedBanner.summaryEn}
              </span>
              <button
                type="button"
                onClick={() => {
                  setTracedBanner(null);
                  setHighlightedIds([]);
                  setSearchParams({});
                }}
                className="rounded-full p-0.5 hover:bg-[#412D00]/10 cursor-pointer"
                title="Clear path highlight"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Right: Stitch Selected Member Inspector Panel */}
        {!focusMode && selectedMember && (
          <aside className="no-print lg:col-span-4 flex lg:h-full flex-col rounded-3xl border border-[#C1C8C3]/60 bg-white p-6 shadow-sm dark:border-[#2E3A33] dark:bg-[#171E1A]">
            {/* Top Status Row */}
            <div className="flex items-center justify-between">
              <span className="rounded-full bg-[#FFEFD7] px-3 py-1 text-[11px] font-semibold text-[#412D00]">
                {lang === 'kn' ? 'ಆಯ್ಕೆ ಮಾಡಿದ ಸದಸ್ಯರು' : 'Selected Member'}
              </span>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#252923] dark:text-[#E2F6E1]">
                <span
                  className={`h-2 w-2 rounded-full ${
                    selectedMember.isLiving ? 'bg-[#193D32] dark:bg-[#A5B9A5]' : 'bg-[#717975]'
                  }`}
                />
                {selectedMember.isLiving ? (lang === 'kn' ? 'ಜೀವಂತ' : 'Living') : lang === 'kn' ? 'ನಿಧನ' : 'Deceased'}
              </span>
            </div>

            {/* Member Identity Header */}
            <div className="mt-5 flex items-center gap-4">
              <div className="shrink-0 rounded-full ring-2 ring-[#C4A46A]/40 p-0.5">
                <Avatar name={selectedMember.fullName} src={selectedMember.photoUrl} gender={selectedMember.gender} size="xl" />
              </div>
              <div className="min-w-0">
                <h2 className="font-editorial text-2xl font-semibold leading-tight text-[#252923] dark:text-white truncate">
                  {selectedMember.fullName}
                </h2>
                {selectedMember.id === selfId ? (
                  <p className="mt-0.5 text-xs font-semibold text-[#193D32] dark:text-[#A5B9A5]">
                    {lang === 'kn' ? 'ನೀವು • ನಿಮ್ಮ ಪ್ರೊಫೈಲ್' : 'You • ನಿಮ್ಮ ಪ್ರೊಫೈಲ್'}
                  </p>
                ) : selectedRelResult?.determined ? (
                  <p className="mt-0.5 text-xs font-semibold text-[#193D32] dark:text-[#A5B9A5] leading-snug">
                    {selectedRelResult.labelEn.split(' (')[0]} • {selectedRelResult.labelKn.split(' (')[0]}
                  </p>
                ) : selectedMember.occupation ? (
                  <p className="mt-0.5 text-xs font-medium text-[#414845] dark:text-[#A5B9A5]">
                    {selectedMember.occupation}
                  </p>
                ) : null}
                <p className="font-mono-heritage mt-1 text-[11px] text-[#717975] dark:text-[#8E9B92]">
                  {[
                    selectedMember.dateOfBirth ? `Born ${selectedMember.dateOfBirth.slice(0, 4)}` : null,
                    selectedMember.currentLocation || selectedMember.nativePlace,
                  ]
                    .filter(Boolean)
                    .join(' • ') || (lang === 'kn' ? 'ಜನ್ಮ ವರ್ಷ ದಾಖಲಾಗಿಲ್ಲ' : 'Birth year not recorded')}
                </p>
              </div>
            </div>

            {/* Editorial Biography */}
            <p className="mt-5 text-sm leading-relaxed text-[#414845] dark:text-[#C1C8C3]">
              {selectedMember.biography ||
                (lang === 'kn'
                  ? 'ಈ ಸದಸ್ಯರ ಜೀವನ ಕಥೆ ಮತ್ತು ನೆನಪುಗಳನ್ನು ಇನ್ನೂ ಸೇರಿಸಲಾಗಿಲ್ಲ. ಸಂಪೂರ್ಣ ಪ್ರೊಫೈಲ್ ತೆರೆದು ಮಾಹಿತಿ ಸೇರಿಸಿ.'
                  : 'No biography notes have been recorded yet for this family member. Open their full profile to preserve stories, occupation history, and ancestral memories.')}
            </p>

            {/* Branch & Native Village Summary Tiles */}
            <div className="mt-6 grid grid-cols-2 gap-3">
              <div className="rounded-2xl bg-[#F5F4EF] px-4 py-3 dark:bg-[#1E2722]">
                <div className="text-[11px] text-[#717975] dark:text-[#8E9B92]">
                  {lang === 'kn' ? 'ಶಾಖೆ' : 'Branch'}
                </div>
                <div className="mt-0.5 truncate text-sm font-semibold text-[#252923] dark:text-white">
                  {selectedBranchName}
                </div>
              </div>
              <div className="rounded-2xl bg-[#F5F4EF] px-4 py-3 dark:bg-[#1E2722]">
                <div className="text-[11px] text-[#717975] dark:text-[#8E9B92]">
                  {lang === 'kn' ? 'ಮೂಲ ಸ್ಥಳ' : 'Native Village'}
                </div>
                <div className="mt-0.5 truncate text-sm font-semibold text-[#252923] dark:text-white">
                  {selectedMember.nativePlace || selectedMember.currentLocation || '—'}
                </div>
              </div>
              <div className="col-span-2 flex items-center justify-between gap-3 rounded-2xl bg-[#F5F4EF] px-4 py-2.5 dark:bg-[#1E2722]">
                <div>
                  <div className="text-[11px] text-[#717975] dark:text-[#8E9B92]">
                    {lang === 'kn' ? 'ತಲೆಮಾರು (Generation)' : 'Generation'}
                  </div>
                  <div className="text-xs font-semibold text-[#252923] dark:text-white">
                    {lang === 'kn'
                      ? `ತಲೆಮಾರು ${treeGens.get(selectedMember.id) ?? selectedMember.generation ?? 1}`
                      : `Generation ${treeGens.get(selectedMember.id) ?? selectedMember.generation ?? 1}`}
                    <span className="ml-1.5 text-[10px] font-medium text-[#717975]">
                      ({selectedMember.generation ? 'Manual' : 'Auto'})
                    </span>
                  </div>
                </div>
                {activeFamily?.role !== 'viewer' && (
                  <select
                    aria-label="Edit Member Generation"
                    disabled={updatingGen}
                    value={selectedMember.generation ? String(selectedMember.generation) : ''}
                    onChange={(e) => handleManualGenerationChange(selectedMember, e.target.value)}
                    className="rounded-xl border border-[#C1C8C3]/90 bg-white px-2.5 py-1.5 text-xs font-medium text-[#252923] focus:border-[#193D32] focus:outline-none dark:border-[#2E3A33] dark:bg-[#171E1A] dark:text-white cursor-pointer"
                  >
                    <option value="">Auto ({treeGens.get(selectedMember.id) ?? 1})</option>
                    {[1, 2, 3, 4, 5, 6, 7, 8].map((g) => (
                      <option key={g} value={String(g)}>
                        Gen {g}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            {/* Bottom Inspector CTA Buttons */}
            <div className="mt-auto pt-6 flex flex-col gap-2.5">
              <Link
                to={`/members/${selectedMember.id}`}
                className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#193D32] px-5 py-3 text-sm font-semibold text-white hover:bg-[#12362C] transition-colors"
              >
                {lang === 'kn' ? 'ಸಂಪೂರ್ಣ ಪ್ರೊಫೈಲ್ ತೆರೆಯಿರಿ' : 'Open Full Profile'}
                <ArrowRight className="h-4 w-4" />
              </Link>
              <button
                type="button"
                onClick={() => setBranchFilter(branchFilter === '__nuclear__' ? '' : '__nuclear__')}
                className={`inline-flex w-full items-center justify-center gap-2 rounded-full border px-5 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
                  branchFilter === '__nuclear__'
                    ? 'border-[#C4A46A] bg-[#FFEFD7] text-[#412D00]'
                    : 'border-[#C1C8C3]/80 bg-white text-[#193D32] hover:bg-[#F5F4EF] dark:border-[#2E3A33] dark:bg-[#171E1A] dark:text-[#E2F6E1]'
                }`}
              >
                <Users className="h-4 w-4" />
                {branchFilter === '__nuclear__'
                  ? lang === 'kn'
                    ? 'ಸಂಪೂರ್ಣ ವೃಕ್ಷ ತೋರಿಸಿ'
                    : 'Show Full Family Tree'
                  : lang === 'kn'
                    ? 'ಪೋಷಕರು, ದಂಪತಿ & ಮಕ್ಕಳು ನೋಡಿ'
                    : 'View Parents, Couple & Children'}
              </button>
              <button
                type="button"
                onClick={() => openAddRelative(selectedMember, 'child')}
                className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-[#C1C8C3]/80 bg-[#F5F4EF] px-5 py-2.5 text-sm font-medium text-[#252923] hover:bg-[#E9E8E3] transition-colors cursor-pointer dark:border-[#2E3A33] dark:bg-[#1E2722] dark:text-white dark:hover:bg-[#2A352E]"
              >
                <UserPlus className="h-4 w-4 text-[#414845] dark:text-[#A5B9A5]" />
                {lang === 'kn' ? 'ಸಂಬಂಧಿತ ಸದಸ್ಯರನ್ನು ಸೇರಿಸಿ' : 'Add Connected Relative'}
              </button>
            </div>
          </aside>
        )}
      </div>

      {/* PATH BETWEEN TWO MODAL */}
      <Modal
        open={pathModalOpen}
        onClose={() => setPathModalOpen(false)}
        title={lang === 'kn' ? 'ಇಬ್ಬರು ಸದಸ್ಯರ ನಡುವಿನ ಸಂಬಂಧದ ಮಾರ್ಗ' : 'Trace Path Between Two Members'}
      >
        <form onSubmit={handleTracePathSubmit} className="space-y-4">
          <Select
            label={lang === 'kn' ? 'ಮೊದಲ ಸದಸ್ಯರು' : 'First Family Member'}
            value={pathFromId}
            onChange={(e) => setPathFromId(e.target.value)}
            required
          >
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.fullName} {m.currentLocation ? `(${m.currentLocation})` : ''}
              </option>
            ))}
          </Select>

          <Select
            label={lang === 'kn' ? 'ಎರಡನೇ ಸದಸ್ಯರು' : 'Second Family Member'}
            value={pathToId}
            onChange={(e) => setPathToId(e.target.value)}
            required
          >
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.fullName} {m.currentLocation ? `(${m.currentLocation})` : ''}
              </option>
            ))}
          </Select>

          <div className="flex items-center justify-between pt-2">
            <Link to="/relationships" className="text-xs font-semibold text-[#193D32] hover:underline dark:text-[#A5B9A5]">
              Open full Relationship Finder →
            </Link>
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={() => setPathModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Trace Path</Button>
            </div>
          </div>
        </form>
      </Modal>

      {/* QUICK ADD CONNECTED RELATIVE MODAL */}
      <Modal
        open={Boolean(addKind)}
        onClose={() => {
          setAddKind(null);
          setAddTargetMember(null);
        }}
        title={
          lang === 'kn'
            ? `${targetForAdd?.fullName} ಅವರಿಗೆ ಸಂಬಂಧಿಯನ್ನು ಸೇರಿಸಿ`
            : `Add Connected Relative for ${targetForAdd?.fullName || ''}`
        }
      >
        <form onSubmit={handleQuickAddSubmit} className="space-y-4">
          {/* Choose Relation Type: Parents / Sibling / Partner / Child */}
          <div className="grid grid-cols-4 gap-1 rounded-full bg-[#F5F4EF] p-1 text-xs font-medium dark:bg-[#1E2722]">
            {(['parents', 'sibling', 'partner', 'child'] as RelativeKind[]).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => {
                  setAddKind(k);
                  if (k === 'partner' && targetForAdd) {
                    setQuickGender(targetForAdd.gender === 'male' ? 'female' : targetForAdd.gender === 'female' ? 'male' : 'unknown');
                  }
                }}
                className={`rounded-full py-1.5 capitalize transition-colors cursor-pointer ${
                  addKind === k
                    ? 'bg-[#193D32] text-white'
                    : 'text-[#414845] hover:text-[#252923] dark:text-[#C1C8C3]'
                }`}
              >
                {k === 'parents' ? 'Parents' : k === 'sibling' ? 'Sibling' : k === 'partner' ? 'Partner' : 'Child'}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 rounded-xl bg-[#F5F4EF] p-1 text-xs font-semibold dark:bg-[#1E2722]">
            <button
              type="button"
              onClick={() => setAddMode('new')}
              className={`rounded-lg py-1.5 cursor-pointer ${addMode === 'new' ? 'bg-white text-[#252923] shadow-2xs dark:bg-[#171E1A] dark:text-white' : 'text-[#717975]'}`}
            >
              Create New Person
            </button>
            <button
              type="button"
              onClick={() => setAddMode('existing')}
              className={`rounded-lg py-1.5 cursor-pointer ${addMode === 'existing' ? 'bg-white text-[#252923] shadow-2xs dark:bg-[#171E1A] dark:text-white' : 'text-[#717975]'}`}
            >
              Link Existing Person
            </button>
          </div>

          {addKind === 'parents' && addMode === 'new' ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-[#C1C8C3]/70 p-3 space-y-2.5 dark:border-[#2E3A33]">
                <div className="text-xs font-bold text-[#193D32] dark:text-[#A5B9A5]">Father (optional)</div>
                <Input label="Father's Name" value={fatherName} onChange={(e) => setFatherName(e.target.value)} placeholder="e.g. Raghav Rao" />
                <Input
                  label="Birth Date (DD/MM/YYYY, optional)"
                  value={fatherDob}
                  onChange={(e) => setFatherDob(formatDmyInput(e.target.value))}
                  placeholder="DD/MM/YYYY"
                  inputMode="numeric"
                  maxLength={10}
                />
              </div>
              <div className="rounded-xl border border-[#C1C8C3]/70 p-3 space-y-2.5 dark:border-[#2E3A33]">
                <div className="text-xs font-bold text-[#9A7A3E] dark:text-[#C4A46A]">Mother (optional)</div>
                <Input label="Mother's Name" value={motherName} onChange={(e) => setMotherName(e.target.value)} placeholder="e.g. Lakshmi Rao" />
                <Input
                  label="Birth Date (DD/MM/YYYY, optional)"
                  value={motherDob}
                  onChange={(e) => setMotherDob(formatDmyInput(e.target.value))}
                  placeholder="DD/MM/YYYY"
                  inputMode="numeric"
                  maxLength={10}
                />
              </div>
            </div>
          ) : addKind === 'parents' && addMode === 'existing' ? (
            <div className="space-y-3">
              <Select label="Select Existing Father" value={existingFatherId} onChange={(e) => setExistingFatherId(e.target.value)}>
                <option value="">— Skip —</option>
                {otherMembers.map((m) => (
                  <option key={m.id} value={m.id}>{m.fullName}</option>
                ))}
              </Select>
              <Select label="Select Existing Mother" value={existingMotherId} onChange={(e) => setExistingMotherId(e.target.value)}>
                <option value="">— Skip —</option>
                {otherMembers.map((m) => (
                  <option key={m.id} value={m.id}>{m.fullName}</option>
                ))}
              </Select>
            </div>
          ) : addMode === 'existing' ? (
            <Select label="Choose Existing Person" value={existingTargetId} onChange={(e) => setExistingTargetId(e.target.value)} required>
              <option value="">— Select Member —</option>
              {otherMembers.map((m) => (
                <option key={m.id} value={m.id}>{m.fullName}</option>
              ))}
            </Select>
          ) : (
            <div className="space-y-3">
              <Input label="Full Name *" required value={quickName} onChange={(e) => setQuickName(e.target.value)} placeholder="Enter full name" />
              <div className="grid grid-cols-2 gap-3">
                <Select label="Gender" value={quickGender} onChange={(e) => setQuickGender(e.target.value as Gender)}>
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                  <option value="other">Other</option>
                  <option value="unknown">Unknown</option>
                </Select>
                <Input
                  label="Birth Date (DD/MM/YYYY)"
                  value={quickDob}
                  onChange={(e) => setQuickDob(formatDmyInput(e.target.value))}
                  placeholder="DD/MM/YYYY"
                  inputMode="numeric"
                  maxLength={10}
                />
              </div>

              {addKind === 'child' && targetSpouses.length > 0 && (
                <label className="flex items-center gap-2 rounded-xl bg-[#E2F6E1]/70 p-2.5 text-xs font-medium text-[#12362C] dark:bg-[#193D32]/40 dark:text-[#E2F6E1] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={linkPartnerAsOtherParent}
                    onChange={(e) => setLinkPartnerAsOtherParent(e.target.checked)}
                  />
                  Also connect <strong>{targetSpouses[0].fullName}</strong> as the other parent
                </label>
              )}

              <button
                type="button"
                onClick={() => setShowMoreFields((s) => !s)}
                className="flex items-center gap-1 text-xs font-semibold text-[#193D32] hover:underline cursor-pointer dark:text-[#A5B9A5]"
              >
                {showMoreFields ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                More optional details
              </button>

              {showMoreFields && (
                <div className="space-y-3 pt-1">
                  <LocationSuggestInput
                    label="City / Village"
                    value={quickLocation}
                    onChange={setQuickLocation}
                    suggestions={locationSuggestions}
                    placeholder="e.g. Davangere"
                  />
                  <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                    <input type="checkbox" checked={quickIsLiving} onChange={(e) => setQuickIsLiving(e.target.checked)} />
                    Living person
                  </label>
                </div>
              )}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setAddKind(null)}>Cancel</Button>
            <Button type="submit" loading={savingQuick}>Save to Tree</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
