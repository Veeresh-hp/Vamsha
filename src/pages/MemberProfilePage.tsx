import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Camera,
  Edit3,
  Image as ImageIcon,
  Link2,
  Mic,
  MoreHorizontal,
  Network,
  Plus,
  Share2,
  Sparkles,
  Square,
  Trash2,
  Upload,
  UserPlus,
  Volume2,
} from 'lucide-react';
import type { FamilyBranch, FamilyMember, FamilyPhoto, RelationshipResult, VoiceStory } from '../../shared/types';
import { useApp } from '../context/AppContext';
import { getT } from '../i18n/translations';
import { apiRequest, uploadImage } from '../lib/api';
import { getDefaultAvatarUrl } from '../lib/defaultAvatar';
import { Avatar, Button, Modal, Select, Skeleton } from '../components/ui';
import { ImageCropModal } from '../components/ImageCropModal';

interface MemberDetailResponse {
  member: FamilyMember & { computedGeneration?: number };
  parents: Array<{ member: FamilyMember; relationshipId: string; subtype: string }>;
  children: Array<{ member: FamilyMember; relationshipId: string; subtype: string }>;
  spouses: Array<{ member: FamilyMember; relationshipId: string; subtype: string; startDate?: string | null }>;
  siblings: Array<{ member: FamilyMember; relationshipId?: string; subtype: string }>;
  relationshipToViewer: RelationshipResult | null;
}

export const MemberProfilePage: React.FC = () => {
  const { memberId } = useParams();
  const { activeFamily, refreshFamilies, lang, notify } = useApp();
  const t = getT(lang);
  const isKn = lang === 'kn';
  const navigate = useNavigate();

  const [data, setData] = useState<MemberDetailResponse | null>(null);
  const [allMembers, setAllMembers] = useState<FamilyMember[]>([]);
  const [branches, setBranches] = useState<FamilyBranch[]>([]);
  const [taggedPhotos, setTaggedPhotos] = useState<FamilyPhoto[]>([]);
  const [voiceStories, setVoiceStories] = useState<VoiceStory[]>([]);
  const [loading, setLoading] = useState(true);

  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recordedPreviewUrl, setRecordedPreviewUrl] = useState<string>('');
  const [storyTitle, setStoryTitle] = useState('');
  const [storyLang, setStoryLang] = useState<'en' | 'kn'>('en');
  const [savingStory, setSavingStory] = useState(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number | null>(null);

  const [menuOpen, setMenuOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [impactCount, setImpactCount] = useState(0);
  const [relDeleteId, setRelDeleteId] = useState<string | null>(null);
  const [connectModalOpen, setConnectModalOpen] = useState(false);
  const [connectType, setConnectType] = useState<'parent' | 'child' | 'spouse' | 'sibling'>('parent');
  const [connectTargetId, setConnectTargetId] = useState('');
  const [connectSubtype, setConnectSubtype] = useState('biological');
  const [cropFile, setCropFile] = useState<File | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const loadData = async () => {
    if (!activeFamily || !memberId) return;
    setLoading(true);
    try {
      const [detail, list, brRes, phRes, vsRes] = await Promise.all([
        apiRequest<MemberDetailResponse>(`/api/families/${activeFamily.id}/members/${memberId}`),
        apiRequest<{ members: FamilyMember[] }>(`/api/families/${activeFamily.id}/members`),
        apiRequest<{ branches: FamilyBranch[] }>(`/api/families/${activeFamily.id}/branches`),
        apiRequest<{ photos: FamilyPhoto[] }>(`/api/families/${activeFamily.id}/photos`),
        apiRequest<{ stories: VoiceStory[] }>(`/api/families/${activeFamily.id}/members/${memberId}/voice-stories`),
      ]);
      setData(detail);
      setAllMembers(list.members.filter((m) => m.id !== memberId));
      setBranches(brRes.branches);
      setTaggedPhotos(phRes.photos.filter((p) => (p.taggedMemberIds || []).includes(memberId)));
      setVoiceStories(vsRes.stories || []);
    } catch (err: any) {
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    setMenuOpen(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeFamily?.id, memberId]);

  const openDeleteMember = async () => {
    if (!activeFamily || !memberId) return;
    const impact = await apiRequest<{ relationshipCount: number }>(
      `/api/families/${activeFamily.id}/members/${memberId}/impact`
    );
    setImpactCount(impact.relationshipCount);
    setDeleteConfirmOpen(true);
  };

  const confirmDeleteMember = async () => {
    if (!activeFamily || !memberId) return;
    await apiRequest(`/api/families/${activeFamily.id}/members/${memberId}`, { method: 'DELETE' });
    notify('Member deleted');
    navigate('/tree');
  };

  const confirmDeleteRel = async () => {
    if (!activeFamily || !relDeleteId) return;
    await apiRequest(`/api/families/${activeFamily.id}/relationships/${relDeleteId}`, { method: 'DELETE' });
    setRelDeleteId(null);
    notify('Relationship connection removed');
    loadData();
  };

  const handleConnectExisting = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeFamily || !memberId || !connectTargetId) return;
    try {
      const payload =
        connectType === 'parent'
          ? { memberAId: connectTargetId, memberBId: memberId, type: 'parent_child', subtype: connectSubtype }
          : connectType === 'child'
            ? { memberAId: memberId, memberBId: connectTargetId, type: 'parent_child', subtype: connectSubtype }
            : connectType === 'spouse'
              ? { memberAId: memberId, memberBId: connectTargetId, type: 'spouse', subtype: 'married' }
              : { memberAId: memberId, memberBId: connectTargetId, type: 'sibling', subtype: 'full' };

      await apiRequest(`/api/families/${activeFamily.id}/relationships`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setConnectModalOpen(false);
      notify('Relationship connected!');
      loadData();
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  const handleQuickPhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setCropFile(file);
  };

  const handleCroppedQuickPhoto = async (croppedFile: File) => {
    if (!activeFamily || !memberId) return;
    setUploadingPhoto(true);
    try {
      const url = await uploadImage(activeFamily.id, croppedFile);
      await apiRequest(`/api/families/${activeFamily.id}/members/${memberId}`, {
        method: 'PATCH',
        body: JSON.stringify({ photoUrl: url }),
      });
      setCropFile(null);
      notify('Profile photograph updated');
      await Promise.all([
        loadData(),
        !activeFamily.linkedMemberId || activeFamily.linkedMemberId === memberId
          ? refreshFamilies(activeFamily.id)
          : Promise.resolve(),
      ]);
    } catch (err: any) {
      notify(err.message, 'error');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleShareProfile = () => {
    navigator.clipboard?.writeText(window.location.href);
    notify('Profile link copied!');
  };

  const startVoiceRecording = async () => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      notify('Voice recording is not supported in this browser. Try uploading an audio file.', 'error');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      chunksRef.current = [];
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      rec.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: rec.mimeType || 'audio/webm' });
        setRecordedBlob(blob);
        setRecordedPreviewUrl(URL.createObjectURL(blob));
        stream.getTracks().forEach((t) => t.stop());
      };
      rec.start();
      recorderRef.current = rec;
      setRecordedBlob(null);
      setRecordedPreviewUrl('');
      setRecordSeconds(0);
      setRecording(true);
      timerRef.current = window.setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);
    } catch {
      notify('Microphone access permission denied.', 'error');
    }
  };

  const stopVoiceRecording = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    recorderRef.current?.stop();
    setRecording(false);
  };

  const saveRecordedStory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeFamily || !memberId || !recordedBlob || savingStory) return;
    setSavingStory(true);
    try {
      const ext = recordedBlob.type.includes('mp4') ? 'm4a' : 'webm';
      const audioFile = new File([recordedBlob], `voice-story-${Date.now()}.${ext}`, {
        type: recordedBlob.type || 'audio/webm',
      });
      const audioUrl = await uploadImage(activeFamily.id, audioFile);
      const res = await apiRequest<{ story: VoiceStory }>(
        `/api/families/${activeFamily.id}/members/${memberId}/voice-stories`,
        {
          method: 'POST',
          body: JSON.stringify({
            title: storyTitle.trim() || `${data?.member.fullName.split(' ')[0]}'s Memory`,
            language: storyLang,
            audioUrl,
            durationSeconds: recordSeconds || null,
          }),
        }
      );
      setVoiceStories((prev) => [res.story, ...prev]);
      setRecordedBlob(null);
      setRecordedPreviewUrl('');
      setStoryTitle('');
      setRecordSeconds(0);
      notify('Voice story preserved!');
    } catch (err: any) {
      notify(err.message, 'error');
    } finally {
      setSavingStory(false);
    }
  };

  const handleAudioFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activeFamily || !memberId) return;
    setSavingStory(true);
    try {
      const audioUrl = await uploadImage(activeFamily.id, file);
      const baseTitle = file.name.replace(/\.[^/.]+$/, '');
      const res = await apiRequest<{ story: VoiceStory }>(
        `/api/families/${activeFamily.id}/members/${memberId}/voice-stories`,
        {
          method: 'POST',
          body: JSON.stringify({
            title: storyTitle.trim() || baseTitle || 'Family Audio Memory',
            language: storyLang,
            audioUrl,
          }),
        }
      );
      setVoiceStories((prev) => [res.story, ...prev]);
      setStoryTitle('');
      notify('Audio story uploaded!');
    } catch (err: any) {
      notify(err.message, 'error');
    } finally {
      setSavingStory(false);
    }
  };

  const deleteVoiceStory = async (storyId: string) => {
    if (!activeFamily) return;
    await apiRequest(`/api/families/${activeFamily.id}/voice-stories/${storyId}`, { method: 'DELETE' });
    setVoiceStories((prev) => prev.filter((s) => s.id !== storyId));
    notify('Voice story removed');
  };

  if (loading || !data) {
    return (
      <div className="w-full space-y-6">
        <Skeleton className="h-56 w-full rounded-3xl" />
        <Skeleton className="h-72 w-full rounded-3xl" />
      </div>
    );
  }

  const { member, parents, children, spouses, siblings, relationshipToViewer } = data;
  const genNum = member.computedGeneration ?? member.generation ?? 1;

  const branchObj = member.branchId ? branches.find((b) => b.id === member.branchId) : undefined;
  const branchBadge = branchObj
    ? isKn && branchObj.nameKn
      ? branchObj.nameKn
      : branchObj.name
    : relationshipToViewer?.relationKey === 'husband' || relationshipToViewer?.relationKey === 'wife'
      ? isKn
        ? 'ಸಂಗಾತಿ ಶಾಖೆ'
        : 'Spouse Branch'
      : relationshipToViewer?.relationKey?.includes('maternal')
        ? isKn
          ? 'ತಾಯಿಯ ಶಾಖೆ'
          : 'Maternal Branch'
        : isKn
          ? 'ಪಿತೃ ಶಾಖೆ'
          : 'Paternal Branch';

  const combinedRightConnections = [
    ...spouses.map((sp) => ({
      key: `sp-${sp.relationshipId}`,
      member: sp.member,
      label: isKn ? 'ಸಂಗಾತಿ' : 'Spouse',
      relationshipId: sp.relationshipId,
    })),
    ...siblings.map((sib) => ({
      key: `sib-${sib.member.id}`,
      member: sib.member,
      label: sib.member.gender === 'female' ? (isKn ? 'ಸಹೋದರಿ' : 'Sister') : isKn ? 'ಸಹೋದರ' : 'Brother',
      relationshipId: sib.relationshipId,
    })),
    ...children.map((c) => ({
      key: `ch-${c.relationshipId}`,
      member: c.member,
      label: c.member.gender === 'female' ? (isKn ? 'ಮಗಳು' : 'Daughter') : isKn ? 'ಮಗ' : 'Son',
      relationshipId: c.relationshipId,
    })),
  ];

  const statusValue = member.isLiving
    ? member.currentLocation
      ? `Living (${member.currentLocation})`
      : isKn
        ? 'ಜೀವಂತ'
        : 'Living'
    : member.dateOfDeath
      ? `Deceased (${member.dateOfDeath})`
      : isKn
        ? 'ನಿಧನ'
        : 'Deceased';

  return (
    <div className="w-full space-y-6 pb-8">
      {/* Top Stitch Breadcrumb & Clean Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/tree"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#414845] hover:text-[#193D32] dark:text-[#A5B9A5] dark:hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          {isKn ? 'ಕುಟುಂಬ ವೃಕ್ಷಕ್ಕೆ ಹಿಂತಿರುಗಿ' : 'Back to Family Tree'}
        </Link>

        <div className="relative flex items-center gap-2">
          <Link
            to={`/members/${member.id}/edit`}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#C1C8C3]/80 bg-white px-4 py-1.5 text-xs font-semibold text-[#252923] shadow-2xs hover:border-[#193D32] transition-colors dark:border-[#2E3A33] dark:bg-[#171E1A] dark:text-white"
          >
            <Edit3 className="h-3.5 w-3.5 text-[#414845] dark:text-[#A5B9A5]" />
            {isKn ? 'ಜೀವನಚರಿತ್ರೆ ತಿದ್ದುಪಡಿ' : 'Edit Biography'}
          </Link>

          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            title="More profile actions"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-[#C1C8C3]/80 bg-white text-[#414845] shadow-2xs hover:border-[#193D32] hover:text-[#193D32] cursor-pointer dark:border-[#2E3A33] dark:bg-[#171E1A] dark:text-[#C1C8C3]"
          >
            <MoreHorizontal className="h-4 w-4" />
          </button>

          {menuOpen && (
            <div className="absolute right-0 top-full z-30 mt-1.5 w-52 rounded-2xl border border-[#C1C8C3]/80 bg-white p-1.5 text-xs shadow-xl dark:border-[#2E3A33] dark:bg-[#171E1A]">
              <Link
                to={`/tree?focus=${member.id}&highlight=${member.id}`}
                onClick={() => setMenuOpen(false)}
                className="flex items-center gap-2 rounded-xl px-3 py-2 font-medium hover:bg-[#F5F4EF] dark:hover:bg-[#1E2722]"
              >
                <Network className="h-3.5 w-3.5 text-[#193D32]" />
                {isKn ? 'ವೃಕ್ಷದಲ್ಲಿ ನೋಡಿ' : 'View in Family Tree'}
              </Link>
              <Link
                to={`/relationships?target=${member.id}`}
                onClick={() => setMenuOpen(false)}
                className="flex items-center gap-2 rounded-xl px-3 py-2 font-medium hover:bg-[#F5F4EF] dark:hover:bg-[#1E2722]"
              >
                <Sparkles className="h-3.5 w-3.5 text-[#9A7A3E]" />
                {isKn ? 'ಸಂಬಂಧ ಹುಡುಕಿ' : 'Find Relationship'}
              </Link>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setConnectModalOpen(true);
                }}
                className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left font-medium hover:bg-[#F5F4EF] dark:hover:bg-[#1E2722] cursor-pointer"
              >
                <Link2 className="h-3.5 w-3.5 text-[#193D32]" />
                Connect Relative
              </button>
              <Link
                to={`/members/new?fatherOrMotherOf=${member.id}`}
                onClick={() => setMenuOpen(false)}
                className="flex items-center gap-2 rounded-xl px-3 py-2 font-medium hover:bg-[#F5F4EF] dark:hover:bg-[#1E2722]"
              >
                <UserPlus className="h-3.5 w-3.5 text-[#193D32]" />
                Add New Relative
              </Link>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  handleShareProfile();
                }}
                className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left font-medium hover:bg-[#F5F4EF] dark:hover:bg-[#1E2722] cursor-pointer"
              >
                <Share2 className="h-3.5 w-3.5 text-[#414845]" />
                Copy Profile Link
              </button>
              <div className="my-1 border-t border-[#C1C8C3]/50 dark:border-[#2A352E]" />
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  openDeleteMember();
                }}
                className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left font-medium text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete Member
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Stitch Top Hero Profile Card */}
      <div className="rounded-3xl border border-[#C1C8C3]/60 bg-white p-7 sm:p-9 shadow-[0_12px_36px_-18px_rgba(25,61,50,0.1)] dark:border-[#2A352E] dark:bg-[#171E1A]">
        <div className="flex flex-col items-center gap-7 sm:flex-row sm:items-start sm:gap-9">
          {/* Left: Large Circular Portrait with hover upload trigger */}
          <div className="group relative shrink-0">
            <div className="h-36 w-36 sm:h-44 sm:w-44 overflow-hidden rounded-full ring-2 ring-[#C4A46A]/65 bg-[#E2F6E1] flex items-center justify-center shadow-xs">
              <img
                src={member.photoUrl || getDefaultAvatarUrl(member.gender)}
                alt={member.fullName}
                className="h-full w-full object-cover"
              />
            </div>
            <label
              title="Update Portrait Photograph"
              className="absolute bottom-2 right-2 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-[#C1C8C3] bg-white text-[#193D32] shadow-sm opacity-90 hover:opacity-100 hover:bg-[#E2F6E1] transition"
            >
              <Camera className="h-4 w-4" />
              <input type="file" accept="image/*" className="hidden" onChange={handleQuickPhotoSelect} />
            </label>
          </div>

          {/* Right: Badges, Name, Kinship, Editorial Bio, 4-Col Metadata */}
          <div className="flex-1 min-w-0 text-center sm:text-left">
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
              <span
                className={`rounded-full px-3 py-0.5 text-[11px] font-semibold ${
                  member.isLiving ? 'bg-[#D3E8D3] text-[#12362C]' : 'bg-[#EFEEE9] text-[#414845]'
                }`}
              >
                {member.isLiving ? t.tree.living : t.tree.deceased} •{' '}
                {isKn ? `ತಲೆಮಾರು ${genNum}` : `Generation ${genNum}`}
              </span>
              <span className="rounded-full bg-[#FFEFD7] px-3 py-0.5 text-[11px] font-semibold text-[#412D00]">
                {branchBadge}
              </span>
            </div>

            <h1 className="font-editorial mt-3 text-3xl sm:text-[38px] font-semibold leading-tight tracking-tight text-[#252923] dark:text-white">
              {member.fullName}
            </h1>

            {relationshipToViewer?.relationKey === 'self' ? (
              <p className="mt-1 text-sm font-medium text-[#193D32] dark:text-[#A5B9A5]">
                {isKn ? 'ನಿಮ್ಮ ಪ್ರೊಫೈಲ್ • ವಂಶವೃಕ್ಷದ ಕೇಂದ್ರ' : `Your Profile • ನೀವು (${member.fullName})`}
              </p>
            ) : relationshipToViewer?.determined ? (
              <p className="mt-1 text-sm font-medium text-[#193D32] dark:text-[#A5B9A5]">
                {relationshipToViewer.labelEn.split(' (')[0]} • {relationshipToViewer.labelKn.split(' (')[0]} (
                {member.fullName})
              </p>
            ) : member.nickname ? (
              <p className="mt-1 text-sm font-medium text-[#414845] dark:text-[#A5B9A5]">“{member.nickname}”</p>
            ) : null}

            <p className="mt-3.5 max-w-2xl text-sm leading-relaxed text-[#414845] dark:text-[#C1C8C3]">
              {member.biography ||
                (isKn
                  ? 'ಈ ಕುಟುಂಬ ಸದಸ್ಯರ ಜೀವನ ಚರಿತ್ರೆ ಮತ್ತು ಸ್ಮರಣೀಯ ಕಥೆಗಳನ್ನು ಇನ್ನೂ ದಾಖಲಿಸಲಾಗಿಲ್ಲ. ಮಾಹಿತಿ ಸೇರಿಸಲು ಜೀವನಚರಿತ್ರೆ ತಿದ್ದುಪಡಿ ಕ್ಲಿಕ್ ಮಾಡಿ.'
                  : 'No biography has been written for this family member yet. Click Edit Biography to record life stories, native roots, and cherished family memories.')}
            </p>

            {/* 4-Column Metadata Strip */}
            <div className="mt-6 grid grid-cols-2 gap-4 border-t border-[#C1C8C3]/40 pt-5 sm:grid-cols-4 dark:border-[#2A352E] text-left">
              <div>
                <div className="text-[11px] text-[#717975] dark:text-[#8E9B92]">{isKn ? 'ಜನನ' : 'Born'}</div>
                <div className="mt-0.5 text-sm font-semibold text-[#252923] dark:text-white">
                  {member.dateOfBirth || 'Unknown'}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#717975] dark:text-[#8E9B92]">
                  {isKn ? 'ಮೂಲ ಸ್ಥಳ' : 'Native Village'}
                </div>
                <div className="mt-0.5 text-sm font-semibold text-[#252923] dark:text-white">
                  {member.nativePlace || '—'}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#717975] dark:text-[#8E9B92]">
                  {isKn ? 'ವೃತ್ತಿ' : 'Occupation'}
                </div>
                <div className="mt-0.5 text-sm font-semibold text-[#252923] dark:text-white">
                  {member.occupation || '—'}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#717975] dark:text-[#8E9B92]">{isKn ? 'ಸ್ಥಿತಿ' : 'Status'}</div>
                <div className="mt-0.5 text-sm font-semibold text-[#252923] dark:text-white">{statusValue}</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Middle 2-Column Section: Immediate Family Connections + Mini Lineage */}
      <div className="grid gap-6 lg:grid-cols-12 items-stretch">
        {/* Left: Immediate Family Connections */}
        <div className="lg:col-span-7 flex flex-col rounded-3xl border border-[#C1C8C3]/60 bg-white p-6 shadow-2xs dark:border-[#2A352E] dark:bg-[#171E1A]">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-editorial text-xl font-semibold text-[#252923] dark:text-white">
              {isKn ? 'ಹತ್ತಿರದ ಕುಟುಂಬ ಸಂಬಂಧಗಳು' : 'Immediate Family Connections'}
            </h2>
            <button
              type="button"
              onClick={() => setConnectModalOpen(true)}
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium text-[#193D32] hover:bg-[#E2F6E1]/70 cursor-pointer dark:text-[#A5B9A5]"
            >
              <Plus className="h-3.5 w-3.5" /> {isKn ? 'ಸಂಪರ್ಕಿಸಿ' : 'Connect'}
            </button>
          </div>

          <div className="mt-4 grid flex-1 gap-4 sm:grid-cols-2">
            {/* Parents Sub-Box */}
            <div className="rounded-2xl bg-[#F5F4EF] p-4 dark:bg-[#1E2722]">
              <div className="font-mono-heritage text-[10px] font-semibold uppercase tracking-wider text-[#717975] dark:text-[#8E9B92]">
                {isKn ? 'ಪೋಷಕರು' : 'PARENTS'}
              </div>
              <div className="mt-3 space-y-2.5">
                {parents.length === 0 ? (
                  <p className="text-xs text-[#717975]">No parents linked yet.</p>
                ) : (
                  parents.map((p) => (
                    <div key={p.relationshipId} className="group flex items-center justify-between gap-2">
                      <Link
                        to={`/members/${p.member.id}`}
                        className="flex min-w-0 items-center gap-2.5 hover:text-[#193D32] dark:hover:text-[#E2F6E1]"
                      >
                        <Avatar name={p.member.fullName} src={p.member.photoUrl} gender={p.member.gender} size="sm" />
                        <span className="truncate text-xs font-semibold text-[#252923] dark:text-white">
                          {p.member.fullName}
                        </span>
                      </Link>
                      <button
                        type="button"
                        onClick={() => setRelDeleteId(p.relationshipId)}
                        title="Remove connection"
                        className="opacity-0 group-hover:opacity-100 text-[#717975] hover:text-rose-600 cursor-pointer transition-opacity"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Siblings, Spouse & Children Sub-Box */}
            <div className="rounded-2xl bg-[#F5F4EF] p-4 dark:bg-[#1E2722]">
              <div className="font-mono-heritage text-[10px] font-semibold uppercase tracking-wider text-[#717975] dark:text-[#8E9B92]">
                {isKn ? 'ಸಹೋದರರು, ಸಂಗಾತಿ ಮತ್ತು ಮಕ್ಕಳು' : 'SPOUSE, SIBLINGS & CHILDREN'}
              </div>
              <div className="mt-3 space-y-2.5">
                {combinedRightConnections.length === 0 ? (
                  <p className="text-xs text-[#717975]">No spouse, siblings, or children linked yet.</p>
                ) : (
                  combinedRightConnections.map((item) => (
                    <div key={item.key} className="group flex items-center justify-between gap-2">
                      <Link
                        to={`/members/${item.member.id}`}
                        className="flex min-w-0 items-center gap-2.5 hover:text-[#193D32] dark:hover:text-[#E2F6E1]"
                      >
                        <Avatar
                          name={item.member.fullName}
                          src={item.member.photoUrl}
                          gender={item.member.gender}
                          size="sm"
                        />
                        <span className="truncate text-xs font-semibold text-[#252923] dark:text-white">
                          {item.member.fullName}{' '}
                          <span className="font-normal text-[#414845] dark:text-[#A5B9A5]">({item.label})</span>
                        </span>
                      </Link>
                      {item.relationshipId && (
                        <button
                          type="button"
                          onClick={() => setRelDeleteId(item.relationshipId!)}
                          title="Remove connection"
                          className="opacity-0 group-hover:opacity-100 text-[#717975] hover:text-rose-600 cursor-pointer transition-opacity"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Right: Mini Lineage Card */}
        <div className="lg:col-span-5 flex flex-col rounded-3xl border border-[#C1C8C3]/60 bg-white p-6 shadow-2xs dark:border-[#2A352E] dark:bg-[#171E1A]">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-editorial text-xl font-semibold text-[#252923] dark:text-white">
              {isKn ? 'ಕಿರು ವಂಶಾವಳಿ' : 'Mini Lineage'}
            </h2>
            <Link
              to={`/tree?focus=${member.id}&highlight=${member.id}`}
              className="text-xs font-medium text-[#193D32] hover:underline dark:text-[#A5B9A5]"
            >
              {isKn ? 'ಪೂರ್ಣ ವೃಕ್ಷ' : 'Full Tree'}
            </Link>
          </div>

          <div className="mt-4 flex flex-1 flex-col items-center justify-center gap-2.5 rounded-2xl bg-[#F5F4EF] p-5 dark:bg-[#1E2722]">
            {/* Parents Portraits */}
            {parents.length > 0 ? (
              <>
                <div className="flex flex-wrap items-center justify-center gap-6">
                  {parents.map((p) => (
                    <Link
                      key={p.relationshipId}
                      to={`/members/${p.member.id}`}
                      className="flex flex-col items-center gap-1 group"
                    >
                      <Avatar name={p.member.fullName} src={p.member.photoUrl} gender={p.member.gender} size="sm" />
                      <span className="text-[11px] font-medium text-[#414845] group-hover:text-[#193D32] dark:text-[#C1C8C3]">
                        {p.member.fullName.split(' ')[0]}
                      </span>
                    </Link>
                  ))}
                </div>
                <div className="h-5 w-[1.5px] bg-[#193D32]/60 dark:bg-[#A5B9A5]/60" />
              </>
            ) : null}

            {/* Focused Member Pill */}
            <div className="flex flex-wrap items-center justify-center gap-3">
              <div className="inline-flex items-center gap-2.5 rounded-full bg-[#193D32] py-1.5 pl-1.5 pr-4 text-white shadow-sm">
                <Avatar name={member.fullName} src={member.photoUrl} gender={member.gender} size="sm" />
                <span className="text-xs font-semibold">{member.fullName}</span>
              </div>
            </div>

            {/* Children Preview below if any */}
            {children.length > 0 && (
              <>
                <div className="h-4 w-[1.5px] bg-[#193D32]/60 dark:bg-[#A5B9A5]/60" />
                <div className="flex flex-wrap items-center justify-center gap-3">
                  {children.slice(0, 3).map((c) => (
                    <Link
                      key={c.relationshipId}
                      to={`/members/${c.member.id}`}
                      className="flex items-center gap-1.5 rounded-full border border-[#C1C8C3]/70 bg-white py-1 pl-1 pr-2.5 text-[11px] font-medium hover:border-[#193D32] dark:border-[#2E3A33] dark:bg-[#171E1A]"
                    >
                      <Avatar name={c.member.fullName} src={c.member.photoUrl} gender={c.member.gender} size="sm" />
                      <span>{c.member.fullName.split(' ')[0]}</span>
                    </Link>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Section: Personal Memories & Photographs */}
      <div className="space-y-4 pt-1">
        <div className="flex items-center justify-between gap-4">
          <h2 className="font-editorial text-2xl font-semibold text-[#252923] dark:text-white">
            {isKn ? 'ವೈಯಕ್ತಿಕ ನೆನಪುಗಳು ಮತ್ತು ಭಾವಚಿತ್ರಗಳು' : 'Personal Memories & Photographs'}
          </h2>
          <Link
            to="/gallery"
            className="text-xs font-medium text-[#193D32] hover:underline dark:text-[#A5B9A5]"
          >
            {isKn ? 'ಗ್ಯಾಲರಿ ತೆರೆಯಿರಿ →' : 'Open Memories Gallery →'}
          </Link>
        </div>

        {taggedPhotos.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-[#C1C8C3] bg-white/70 p-8 text-center dark:border-[#2E3A33] dark:bg-[#171E1A]/60">
            <ImageIcon className="h-7 w-7 text-[#717975]" />
            <p className="mt-2 text-sm font-medium text-[#252923] dark:text-white">
              {isKn ? 'ಇನ್ನೂ ಯಾವುದೇ ಭಾವಚಿತ್ರಗಳನ್ನು ಟ್ಯಾಗ್ ಮಾಡಲಾಗಿಲ್ಲ' : `No photographs tagged with ${member.fullName} yet`}
            </p>
            <p className="mt-1 text-xs text-[#414845] dark:text-[#A5B9A5]">
              Upload family photos in the Heritage Gallery and tag {member.fullName.split(' ')[0]} to showcase memories here.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {taggedPhotos.slice(0, 6).map((photo) => {
              const year = photo.takenDate?.slice(0, 4);
              const meta = [year, photo.location || photo.caption].filter(Boolean).join(' • ');
              return (
                <Link
                  key={photo.id}
                  to="/gallery"
                  className="group overflow-hidden rounded-2xl border border-[#C1C8C3]/60 bg-white shadow-2xs transition-all hover:border-[#193D32] dark:border-[#2A352E] dark:bg-[#171E1A]"
                >
                  <div className="h-44 overflow-hidden bg-[#F5F4EF]">
                    <img
                      src={photo.photoUrl}
                      alt={photo.title}
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-103"
                    />
                  </div>
                  <div className="p-4">
                    <div className="font-editorial text-base font-semibold text-[#252923] truncate dark:text-white">
                      {photo.title}
                    </div>
                    {meta && (
                      <div className="font-mono-heritage mt-0.5 truncate text-[11px] text-[#717975] dark:text-[#8E9B92]">
                        {meta}
                      </div>
                    )}
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>

      {/* Voice Stories & Oral History Section */}
      <div className="rounded-3xl border border-[#C1C8C3]/60 bg-white p-6 space-y-4 dark:border-[#2A352E] dark:bg-[#171E1A]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-editorial text-2xl font-semibold text-[#252923] dark:text-white flex items-center gap-2">
              <Volume2 className="h-5 w-5 text-[#193D32] dark:text-[#A5B9A5]" />
              {isKn ? 'ಧ್ವನಿ ಕಥೆಗಳು ಮತ್ತು ನೆನಪುಗಳು' : 'Voice Stories & Oral History'}
            </h2>
            <p className="text-xs text-[#414845] dark:text-[#A5B9A5]">
              Record or upload voice notes preserving elders’ stories, blessings, and family history in English or ಕನ್ನಡ.
            </p>
          </div>
          {activeFamily?.role !== 'viewer' && (
            <div className="flex flex-wrap items-center gap-2">
              {!recording ? (
                <Button type="button" size="sm" onClick={startVoiceRecording}>
                  <Mic className="h-3.5 w-3.5" /> Record Voice Note
                </Button>
              ) : (
                <Button type="button" size="sm" variant="danger" onClick={stopVoiceRecording}>
                  <Square className="h-3.5 w-3.5" /> Stop ({Math.floor(recordSeconds / 60)}:
                  {String(recordSeconds % 60).padStart(2, '0')})
                </Button>
              )}
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#C1C8C3] bg-[#F8F7F2] px-3.5 py-1.5 text-xs font-semibold text-[#252923] hover:border-[#193D32] dark:border-[#2E3A33] dark:bg-[#1E2722] dark:text-white">
                <Upload className="h-3.5 w-3.5 text-[#193D32]" />
                Upload Audio
                <input type="file" accept="audio/*" onChange={handleAudioFileUpload} className="hidden" />
              </label>
            </div>
          )}
        </div>

        {recordedPreviewUrl && (
          <form
            onSubmit={saveRecordedStory}
            className="rounded-2xl border border-[#C4A46A]/60 bg-[#FFEFD7]/50 p-4 space-y-3 dark:bg-[#2A2215]"
          >
            <audio controls src={recordedPreviewUrl} className="w-full h-9" />
            <div className="grid gap-2.5 sm:grid-cols-3 items-end">
              <input
                type="text"
                value={storyTitle}
                onChange={(e) => setStoryTitle(e.target.value)}
                placeholder="Story title (e.g. Childhood in Davangere)"
                className="sm:col-span-2 rounded-xl border border-[#C1C8C3] bg-white px-3 py-2 text-xs text-[#252923] focus:border-[#193D32] focus:outline-none dark:border-[#2E3A33] dark:bg-[#171E1A] dark:text-white"
              />
              <select
                value={storyLang}
                onChange={(e) => setStoryLang(e.target.value as 'en' | 'kn')}
                className="rounded-xl border border-[#C1C8C3] bg-white px-3 py-2 text-xs font-medium dark:border-[#2E3A33] dark:bg-[#171E1A] dark:text-white"
              >
                <option value="en">English</option>
                <option value="kn">ಕನ್ನಡ (Kannada)</option>
              </select>
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setRecordedBlob(null);
                  setRecordedPreviewUrl('');
                }}
              >
                Discard
              </Button>
              <Button type="submit" size="sm" loading={savingStory}>
                Save Voice Story
              </Button>
            </div>
          </form>
        )}

        {voiceStories.length === 0 ? (
          <p className="text-xs text-[#717975] py-2">No voice stories recorded yet for {member.fullName}.</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {voiceStories.map((s) => (
              <div
                key={s.id}
                className="rounded-2xl border border-[#C1C8C3]/60 bg-[#F5F4EF] p-3.5 space-y-2 dark:border-[#2E3A33] dark:bg-[#1E2722]"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#252923] dark:text-white truncate">{s.title}</div>
                    <div className="text-[11px] text-[#717975]">
                      {s.language === 'kn' ? 'ಕನ್ನಡ' : 'English'}
                      {s.durationSeconds ? ` • ${s.durationSeconds}s` : ''}
                    </div>
                  </div>
                  {activeFamily?.role !== 'viewer' && (
                    <button
                      type="button"
                      onClick={() => deleteVoiceStory(s.id)}
                      className="rounded-full p-1.5 text-[#717975] hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                      title="Delete voice story"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <audio controls src={s.audioUrl} className="w-full h-9" />
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Connect Existing Relative Modal */}
      <Modal open={connectModalOpen} onClose={() => setConnectModalOpen(false)} title="Connect Existing Family Member">
        <form onSubmit={handleConnectExisting} className="space-y-4">
          <Select label="Relationship Type" value={connectType} onChange={(e) => setConnectType(e.target.value as any)}>
            <option value="parent">Add as Parent of {member.fullName}</option>
            <option value="child">Add as Child of {member.fullName}</option>
            <option value="spouse">Add as Spouse of {member.fullName}</option>
            <option value="sibling">Add as Sibling of {member.fullName}</option>
          </Select>

          <Select
            label="Select Family Member"
            value={connectTargetId}
            onChange={(e) => setConnectTargetId(e.target.value)}
            required
          >
            <option value="">— Choose Member —</option>
            {allMembers.map((m) => (
              <option key={m.id} value={m.id}>
                {m.fullName} {m.dateOfBirth ? `(${m.dateOfBirth.slice(0, 4)})` : ''}
              </option>
            ))}
          </Select>

          {(connectType === 'parent' || connectType === 'child') && (
            <Select label="Lineage Type" value={connectSubtype} onChange={(e) => setConnectSubtype(e.target.value)}>
              <option value="biological">Biological</option>
              <option value="adoptive">Adoptive</option>
              <option value="step">Step</option>
              <option value="guardian">Guardian</option>
            </Select>
          )}

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setConnectModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Connect</Button>
          </div>
        </form>
      </Modal>

      {/* Delete Member Confirmation Modal */}
      <Modal open={deleteConfirmOpen} onClose={() => setDeleteConfirmOpen(false)} title="Confirm Delete Family Member">
        <p className="text-sm text-[#414845] dark:text-[#C1C8C3]">
          Are you sure you want to permanently remove <strong>{member.fullName}</strong>? This will also remove{' '}
          <strong>{impactCount}</strong> connected relationship link(s).
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setDeleteConfirmOpen(false)}>
            Cancel
          </Button>
          <Button variant="danger" onClick={confirmDeleteMember}>
            Yes, Delete Permanently
          </Button>
        </div>
      </Modal>

      {/* Delete Relationship Confirmation Modal */}
      <Modal open={Boolean(relDeleteId)} onClose={() => setRelDeleteId(null)} title="Confirm Remove Relationship">
        <p className="text-sm text-[#414845] dark:text-[#C1C8C3]">
          Are you sure you want to unlink this relationship connection? Neither person’s profile will be deleted.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setRelDeleteId(null)}>
            Cancel
          </Button>
          <Button variant="danger" onClick={confirmDeleteRel}>
            Remove Connection
          </Button>
        </div>
      </Modal>

      <ImageCropModal
        open={Boolean(cropFile)}
        file={cropFile}
        onClose={() => setCropFile(null)}
        onConfirm={handleCroppedQuickPhoto}
        uploading={uploadingPhoto}
      />
    </div>
  );
};
