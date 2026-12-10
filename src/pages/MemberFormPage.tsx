import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Check, MapPin, Save, Sparkles, Upload, UserPlus, Users } from 'lucide-react';
import type { FamilyBranch, FamilyMember, Relationship } from '../../shared/types';
import { useApp } from '../context/AppContext';
import { getT } from '../i18n/translations';
import { apiRequest, uploadImage } from '../lib/api';
import { extractYearFromDate, formatDmyInput, toDisplayDmy, toStorageIso } from '../lib/dateFormat';
import { Avatar, Button, Input, Select, Skeleton, Textarea } from '../components/ui';

const BLOOD_GROUP_OPTIONS = ['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'];

const KARNATAKA_LOCATIONS = [
  'Davangere',
  'Harihara',
  'Bengaluru',
  'Mysuru',
  'Hubballi',
  'Dharwad',
  'Shivamogga',
  'Chitradurga',
  'Haveri',
  'Ranebennur',
  'Tumakuru',
  'Mangaluru',
  'Udupi',
  'Belagavi',
  'Hassan',
  'Gundlupet',
  'Ballari',
  'Kalaburagi',
];

const LocationSuggestInput: React.FC<{
  label: string;
  value: string;
  onChange: (val: string) => void;
  suggestions: string[];
  placeholder?: string;
}> = ({ label, value, onChange, suggestions, placeholder }) => {
  const [open, setOpen] = useState(false);

  const filtered = useMemo(() => {
    const q = value.trim().toLowerCase();
    const list = q ? suggestions.filter((s) => s.toLowerCase().includes(q) && s.toLowerCase() !== q) : suggestions;
    return list.slice(0, 8);
  }, [value, suggestions]);

  return (
    <div className="relative">
      <Input
        label={label}
        value={value}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
        }}
        placeholder={placeholder}
        autoComplete="off"
      />
      {open && filtered.length > 0 && (
        <div className="absolute left-0 right-0 top-full z-20 mt-1 max-h-48 overflow-y-auto rounded-xl border border-[#C1C8C3]/80 bg-white py-1 shadow-lg dark:border-[#2E3A33] dark:bg-[#1E2722]">
          {filtered.map((loc) => (
            <button
              key={loc}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                onChange(loc);
                setOpen(false);
              }}
              className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm text-[#252923] hover:bg-[#E2F6E1]/70 dark:text-[#F8F7F2] dark:hover:bg-[#193D32]/60 cursor-pointer"
            >
              <MapPin className="h-3.5 w-3.5 shrink-0 text-[#193D32] dark:text-[#A5B9A5]" />
              <span className="truncate">{loc}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

export const MemberFormPage: React.FC<{ mode: 'add' | 'edit' }> = ({ mode }) => {
  const { activeFamily, refreshFamilies, lang, notify } = useApp();
  const t = getT(lang);
  const isKn = lang === 'kn';
  const navigate = useNavigate();
  const { memberId } = useParams();
  const [searchParams] = useSearchParams();

  const [existingMembers, setExistingMembers] = useState<FamilyMember[]>([]);
  const [existingRelationships, setExistingRelationships] = useState<Relationship[]>([]);
  const [branches, setBranches] = useState<FamilyBranch[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [fullName, setFullName] = useState('');
  const [nickname, setNickname] = useState('');
  const [gender, setGender] = useState<FamilyMember['gender']>('male');
  const [photoUrl, setPhotoUrl] = useState<string>('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [dateOfDeath, setDateOfDeath] = useState('');
  const [isLiving, setIsLiving] = useState(true);
  const [isAdopted, setIsAdopted] = useState(false);
  const [bloodGroup, setBloodGroup] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [currentLocation, setCurrentLocation] = useState('');
  const [nativePlace, setNativePlace] = useState('');
  const [occupation, setOccupation] = useState('');
  const [biography, setBiography] = useState('');
  const [notes, setNotes] = useState('');
  const [branchId, setBranchId] = useState('');
  const [generation, setGeneration] = useState('');

  const [fatherId, setFatherId] = useState('');
  const [motherId, setMotherId] = useState('');
  const [spouseId, setSpouseId] = useState('');
  const [marriageDate, setMarriageDate] = useState('');
  const [siblingIds, setSiblingIds] = useState<string[]>([]);
  const [childIds, setChildIds] = useState<string[]>(() => {
    const childParam = searchParams.get('fatherOrMotherOf');
    return childParam ? [childParam] : [];
  });

  useEffect(() => {
    if (!activeFamily) return;
    setLoading(true);
    Promise.all([
      apiRequest<{ members: FamilyMember[]; relationships: Relationship[] }>(
        `/api/families/${activeFamily.id}/members`
      ),
      apiRequest<{ branches: FamilyBranch[] }>(`/api/families/${activeFamily.id}/branches`),
      mode === 'edit' && memberId
        ? apiRequest<{
            member: FamilyMember;
            parents?: Array<{ member: FamilyMember; relationshipId: string; subtype: string }>;
            spouses?: Array<{ member: FamilyMember; relationshipId: string; subtype: string; startDate?: string | null }>;
          }>(`/api/families/${activeFamily.id}/members/${memberId}`)
        : Promise.resolve(null),
    ])
      .then(([mRes, bRes, detail]) => {
        setExistingMembers(mRes.members);
        setExistingRelationships(mRes.relationships || []);
        setBranches(bRes.branches);
        if (detail?.member) {
          const m = detail.member;
          setFullName(m.fullName);
          setNickname(m.nickname || '');
          setGender(m.gender);
          setPhotoUrl(m.photoUrl || '');
          setDateOfBirth(toDisplayDmy(m.dateOfBirth));
          setDateOfDeath(toDisplayDmy(m.dateOfDeath));
          setIsLiving(m.isLiving);
          setIsAdopted(m.isAdopted);
          setBloodGroup(m.bloodGroup || '');
          setPhone(m.phone || '');
          setEmail(m.email || '');
          setCurrentLocation(m.currentLocation || '');
          setNativePlace(m.nativePlace || '');
          setOccupation(m.occupation || '');
          setBiography(m.biography || '');
          setNotes(m.notes || '');
          setBranchId(m.branchId || '');
          setGeneration(m.generation ? String(m.generation) : '');

          const fatherRel = detail.parents?.find((p) => p.member.gender === 'male');
          const motherRel = detail.parents?.find((p) => p.member.gender === 'female');
          if (fatherRel) setFatherId(fatherRel.member.id);
          if (motherRel) setMotherId(motherRel.member.id);

          const primarySpouse = detail.spouses?.[0];
          if (primarySpouse) {
            setSpouseId(primarySpouse.member.id);
            setMarriageDate(toDisplayDmy(primarySpouse.startDate));
          }
        }
      })
      .catch((err) => notify(err.message, 'error'))
      .finally(() => setLoading(false));
  }, [activeFamily, mode, memberId, notify]);

  const locationSuggestions = useMemo(() => {
    const seen = new Set<string>(KARNATAKA_LOCATIONS);
    for (const m of existingMembers) {
      if (m.currentLocation?.trim()) seen.add(m.currentLocation.trim());
      if (m.nativePlace?.trim()) seen.add(m.nativePlace.trim());
    }
    return Array.from(seen);
  }, [existingMembers]);

  const handleSpouseChange = (nextSpouseId: string) => {
    setSpouseId(nextSpouseId);
    if (!nextSpouseId) return;

    if (memberId) {
      const matchedSpouseRel = existingRelationships.find(
        (r) =>
          r.type === 'spouse' &&
          ((r.memberAId === memberId && r.memberBId === nextSpouseId) ||
            (r.memberBId === memberId && r.memberAId === nextSpouseId))
      );
      if (matchedSpouseRel?.startDate) {
        setMarriageDate(toDisplayDmy(matchedSpouseRel.startDate));
        return;
      }
    }

    if (!marriageDate) {
      const candidateRel = existingRelationships.find(
        (r) =>
          r.type === 'spouse' &&
          r.startDate &&
          (r.memberAId === nextSpouseId || r.memberBId === nextSpouseId) &&
          (!memberId || r.memberAId === memberId || r.memberBId === memberId)
      );
      if (candidateRel?.startDate) {
        setMarriageDate(toDisplayDmy(candidateRel.startDate));
      }
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activeFamily) return;
    try {
      const url = await uploadImage(activeFamily.id, file);
      setPhotoUrl(url);
      notify('Portrait uploaded');
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeFamily) return;
    setSaving(true);
    try {
      const payload = {
        fullName,
        nickname: nickname || null,
        gender,
        photoUrl: photoUrl || null,
        dateOfBirth: toStorageIso(dateOfBirth),
        dateOfDeath: toStorageIso(dateOfDeath),
        isLiving: dateOfDeath ? false : isLiving,
        isAdopted,
        bloodGroup: bloodGroup || null,
        phone: phone || null,
        email: email || null,
        currentLocation: currentLocation || null,
        nativePlace: nativePlace || null,
        occupation: occupation || null,
        biography: biography || null,
        notes: notes || null,
        branchId: branchId || null,
        generation: generation ? Number(generation) : null,
        fatherId: fatherId || null,
        motherId: motherId || null,
        spouseId: spouseId || null,
        marriageDate: toStorageIso(marriageDate),
        siblingIds,
        childIds,
      };

      if (mode === 'add') {
        const res = await apiRequest<{ member: FamilyMember }>(`/api/families/${activeFamily.id}/members`, {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        if (!activeFamily.linkedMemberId) {
          await refreshFamilies(activeFamily.id);
        }
        notify(`${res.member.fullName} added to your lineage`);
        navigate(`/members/${res.member.id}`);
      } else if (memberId) {
        await apiRequest(`/api/families/${activeFamily.id}/members/${memberId}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        notify('Member details updated');
        navigate(`/members/${memberId}`);
      }
    } catch (err: any) {
      notify(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const toggleMultiId = (setList: React.Dispatch<React.SetStateAction<string[]>>, id: string) => {
    setList((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  if (loading) {
    return (
      <div className="w-full space-y-6">
        <Skeleton className="h-24 w-full rounded-2xl" />
        <Skeleton className="h-96 w-full rounded-2xl" />
      </div>
    );
  }

  const selectableOthers = existingMembers.filter((m) => m.id !== memberId);
  const linkedCount =
    (fatherId ? 1 : 0) + (motherId ? 1 : 0) + (spouseId ? 1 : 0) + siblingIds.length + childIds.length;

  return (
    <form onSubmit={handleSubmit} className="w-full space-y-6">
      {/* Stitch Editorial Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-semibold text-[#414845] hover:text-[#193D32] cursor-pointer dark:text-[#A5B9A5]"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> {isKn ? 'ಹಿಂದಕ್ಕೆ' : 'Back'}
          </button>
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FFEFD7] px-3 py-0.5 text-xs font-medium text-[#412D00]">
              <Sparkles className="h-3.5 w-3.5 text-[#9A7A3E]" />
              {isKn ? 'ವಂಶಾವಳಿ ದಾಖಲೆ' : 'Lineage Record'}
            </span>
          </div>
          <h1 className="font-editorial mt-2 text-3xl font-semibold tracking-tight text-[#252923] sm:text-4xl dark:text-white">
            {mode === 'add' ? t.memberForm.addTitle : t.memberForm.editTitle}
          </h1>
          <p className="mt-1 text-sm text-[#414845] dark:text-[#C1C8C3]">
            {isKn
              ? 'ತಿಳಿದಿರುವ ಮಾಹಿತಿಯನ್ನು ಮಾತ್ರ ನಮೂದಿಸಿ. ಪೋಷಕರು, ಸಂಗಾತಿ ಮತ್ತು ಮಕ್ಕಳ ಸಂಪರ್ಕಗಳು ಸ್ವಯಂಚಾಲಿತವಾಗಿ ಜೋಡಣೆಯಾಗುತ್ತವೆ.'
              : 'Enter what you know—partial dates and unknown ancestors are fully supported.'}
          </p>
        </div>

        <Button type="button" variant="outline" onClick={() => navigate(-1)}>
          {t.memberForm.cancel}
        </Button>
      </div>

      {/* 2-Column Editorial Form + Sticky Live Preview */}
      <div className="grid gap-6 lg:grid-cols-12 items-start">
        <div className="space-y-6 lg:col-span-8">
          {/* Personal Information */}
          <div className="rounded-3xl border border-[#C1C8C3]/60 bg-white p-6 sm:p-7 space-y-5 dark:border-[#2A352E] dark:bg-[#171E1A]">
            <h2 className="font-editorial text-2xl font-semibold text-[#252923] dark:text-white">
              {t.memberForm.personalInfo}
            </h2>

            <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-[#C1C8C3]/50 bg-[#F5F4EF] p-4 dark:border-[#2A352E] dark:bg-[#1E2722]">
              <div className="rounded-full p-0.5 ring-2 ring-[#C4A46A]">
                <Avatar name={fullName || 'New Member'} src={photoUrl} gender={gender} size="xl" />
              </div>
              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-[#252923] dark:text-white">{t.memberForm.photo}</div>
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#C1C8C3] bg-white px-4 py-2 text-xs font-semibold text-[#193D32] hover:border-[#193D32] dark:border-[#2E3A33] dark:bg-[#171E1A] dark:text-[#E2F6E1]">
                  <Upload className="h-3.5 w-3.5" />
                  {isKn ? 'ಭಾವಚಿತ್ರ ಅಪ್‌ಲೋಡ್ ಮಾಡಿ' : 'Upload Portrait'}
                  <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
                </label>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label={`${t.memberForm.fullName} *`}
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Raghavendra Kulkarni"
              />
              <Input
                label={t.memberForm.nickname}
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder="e.g. Appa / Doddappa"
              />
              <Select
                label={t.memberForm.gender}
                value={gender}
                onChange={(e) => setGender(e.target.value as FamilyMember['gender'])}
              >
                <option value="male">{t.memberForm.male}</option>
                <option value="female">{t.memberForm.female}</option>
                <option value="other">{t.memberForm.other}</option>
                <option value="unknown">{t.memberForm.unknown}</option>
              </Select>
              <Input
                label={t.memberForm.dob}
                value={dateOfBirth}
                onChange={(e) => setDateOfBirth(formatDmyInput(e.target.value))}
                placeholder="DD/MM/YYYY (e.g. 20/06/1978)"
                inputMode="numeric"
                maxLength={10}
              />
              <Input
                label={t.memberForm.dod}
                value={dateOfDeath}
                onChange={(e) => setDateOfDeath(formatDmyInput(e.target.value))}
                placeholder="DD/MM/YYYY"
                inputMode="numeric"
                maxLength={10}
              />
              <Select
                label={t.memberForm.bloodGroup}
                value={bloodGroup}
                onChange={(e) => setBloodGroup(e.target.value)}
              >
                <option value="">— Select Blood Group —</option>
                {BLOOD_GROUP_OPTIONS.map((bg) => (
                  <option key={bg} value={bg}>
                    {bg}
                  </option>
                ))}
                {bloodGroup && !BLOOD_GROUP_OPTIONS.includes(bloodGroup) && (
                  <option value={bloodGroup}>{bloodGroup}</option>
                )}
              </Select>
              <LocationSuggestInput
                label={t.memberForm.currentLocation}
                value={currentLocation}
                onChange={setCurrentLocation}
                suggestions={locationSuggestions}
                placeholder="e.g. Davangere"
              />
              <LocationSuggestInput
                label={t.memberForm.nativePlace}
                value={nativePlace}
                onChange={setNativePlace}
                suggestions={locationSuggestions}
                placeholder="e.g. Davangere"
              />
              <Input
                label={t.memberForm.occupation}
                value={occupation}
                onChange={(e) => setOccupation(e.target.value)}
              />
              <Input label={t.memberForm.phone} value={phone} onChange={(e) => setPhone(e.target.value)} />
              <Input label={t.memberForm.email} type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>

            <div className="flex flex-wrap gap-6 pt-1">
              <label className="flex items-center gap-2 text-sm font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={isLiving}
                  onChange={(e) => setIsLiving(e.target.checked)}
                  className="h-4 w-4 rounded accent-[#193D32]"
                />
                {t.memberForm.isLiving}
              </label>
              <label className="flex items-center gap-2 text-sm font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={isAdopted}
                  onChange={(e) => setIsAdopted(e.target.checked)}
                  className="h-4 w-4 rounded accent-[#193D32]"
                />
                {t.memberForm.isAdopted}
              </label>
            </div>

            <Textarea
              label={t.memberForm.biography}
              rows={3}
              value={biography}
              onChange={(e) => setBiography(e.target.value)}
              placeholder="Share life stories, milestones, or memories..."
            />
          </div>

          {/* Family Connections */}
          <div className="rounded-3xl border border-[#C1C8C3]/60 bg-white p-6 sm:p-7 space-y-5 dark:border-[#2A352E] dark:bg-[#171E1A]">
            <div>
              <h2 className="font-editorial text-2xl font-semibold text-[#252923] dark:text-white">
                {t.memberForm.familyInfo}
              </h2>
              <p className="mt-1 text-xs text-[#414845] dark:text-[#A5B9A5]">
                Connect existing relatives below to automatically establish parent-child, marriage, and sibling connections without duplicate profiles.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Select label={t.memberForm.father} value={fatherId} onChange={(e) => setFatherId(e.target.value)}>
                <option value="">— Unknown / Connect Later —</option>
                {selectableOthers
                  .filter((m) => m.gender === 'male' || m.gender === 'unknown')
                  .map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.fullName} {m.dateOfBirth ? `(${m.dateOfBirth.slice(0, 4)})` : ''}
                    </option>
                  ))}
              </Select>

              <Select label={t.memberForm.mother} value={motherId} onChange={(e) => setMotherId(e.target.value)}>
                <option value="">— Unknown / Connect Later —</option>
                {selectableOthers
                  .filter((m) => m.gender === 'female' || m.gender === 'unknown')
                  .map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.fullName} {m.dateOfBirth ? `(${m.dateOfBirth.slice(0, 4)})` : ''}
                    </option>
                  ))}
              </Select>

              <Select label={t.memberForm.spouse} value={spouseId} onChange={(e) => handleSpouseChange(e.target.value)}>
                <option value="">— None / Connect Later —</option>
                {selectableOthers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.fullName}
                  </option>
                ))}
              </Select>

              <Input
                label={t.memberForm.marriageDate}
                value={marriageDate}
                onChange={(e) => setMarriageDate(formatDmyInput(e.target.value))}
                placeholder="DD/MM/YYYY"
                inputMode="numeric"
                maxLength={10}
              />
            </div>

            {mode === 'add' && selectableOthers.length > 0 && (
              <div className="grid gap-4 sm:grid-cols-2 pt-2">
                <div>
                  <span className="block text-xs font-medium text-[#414845] dark:text-[#A5B9A5] mb-2">
                    {t.memberForm.children}
                  </span>
                  <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto rounded-2xl border border-[#C1C8C3]/60 bg-[#F5F4EF] p-3 dark:border-[#2E3A33] dark:bg-[#1E2722]">
                    {selectableOthers.map((m) => {
                      const active = childIds.includes(m.id);
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => toggleMultiId(setChildIds, m.id)}
                          className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium transition cursor-pointer ${
                            active
                              ? 'bg-[#193D32] text-white'
                              : 'border border-[#C1C8C3] bg-white text-[#252923] dark:border-[#2E3A33] dark:bg-[#171E1A] dark:text-white'
                          }`}
                        >
                          {active && <Check className="h-3 w-3" />}
                          {m.fullName}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-medium text-[#414845] dark:text-[#A5B9A5] mb-2">
                    {t.memberForm.siblings}
                  </span>
                  <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto rounded-2xl border border-[#C1C8C3]/60 bg-[#F5F4EF] p-3 dark:border-[#2E3A33] dark:bg-[#1E2722]">
                    {selectableOthers.map((m) => {
                      const active = siblingIds.includes(m.id);
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => toggleMultiId(setSiblingIds, m.id)}
                          className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium transition cursor-pointer ${
                            active
                              ? 'bg-[#193D32] text-white'
                              : 'border border-[#C1C8C3] bg-white text-[#252923] dark:border-[#2E3A33] dark:bg-[#171E1A] dark:text-white'
                          }`}
                        >
                          {active && <Check className="h-3 w-3" />}
                          {m.fullName}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Branch & Notes */}
          <div className="rounded-3xl border border-[#C1C8C3]/60 bg-white p-6 sm:p-7 space-y-4 dark:border-[#2A352E] dark:bg-[#171E1A]">
            <h2 className="font-editorial text-2xl font-semibold text-[#252923] dark:text-white">
              {t.memberForm.additionalInfo}
            </h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <Select label={t.memberForm.branch} value={branchId} onChange={(e) => setBranchId(e.target.value)}>
                <option value="">— Select Branch —</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </Select>
              <Input
                label={t.memberForm.generation}
                type="number"
                value={generation}
                onChange={(e) => setGeneration(e.target.value)}
                placeholder="Auto-calculated if left blank"
              />
            </div>
            <Textarea label={t.memberForm.notes} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
        </div>

        {/* Right Sticky Live Constellation Card Preview & Save */}
        <div className="lg:col-span-4 lg:sticky lg:top-24 space-y-4">
          <div className="rounded-3xl border border-[#C1C8C3]/70 bg-white p-6 space-y-5 shadow-[0_14px_40px_-20px_rgba(25,61,50,0.12)] dark:border-[#2A352E] dark:bg-[#171E1A]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#414845] dark:text-[#A5B9A5]">
                Constellation Card Preview
              </span>
              <span className="rounded-full bg-[#E2F6E1] px-2.5 py-0.5 text-[11px] font-medium text-[#12362C]">
                {isLiving && !dateOfDeath ? t.tree.living : t.tree.deceased}
              </span>
            </div>

            <div className="rounded-2xl border border-[#C1C8C3]/60 bg-[#F5F4EF] p-5 dark:border-[#2A352E] dark:bg-[#1E2722]">
              <div className="flex items-center gap-3.5">
                <div className="rounded-full p-0.5 ring-2 ring-[#C4A46A]">
                  <Avatar name={fullName || 'New Member'} src={photoUrl} gender={gender} size="lg" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-editorial truncate text-xl font-semibold text-[#252923] dark:text-white">
                    {fullName || 'Full Name'}
                  </div>
                  <div className="font-mono-heritage text-xs text-[#414845] dark:text-[#A5B9A5]">
                    {[nickname ? `“${nickname}”` : null, extractYearFromDate(dateOfBirth) || 'Year'].filter(Boolean).join(' • ')}
                  </div>
                  {(currentLocation || nativePlace) && (
                    <div className="truncate text-xs text-[#414845] dark:text-[#C1C8C3] mt-0.5">
                      {currentLocation || nativePlace}
                    </div>
                  )}
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-[#C1C8C3]/50 pt-3 text-xs text-[#414845] dark:border-[#2E3A33] dark:text-[#A5B9A5]">
                <span className="flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5" /> {linkedCount} connection(s) selected
                </span>
                <span className="capitalize">{gender}</span>
              </div>
            </div>

            <div className="flex flex-col gap-2.5">
              <Button type="submit" loading={saving} className="w-full" size="lg">
                {mode === 'add' ? <UserPlus className="h-4 w-4" /> : <Save className="h-4 w-4" />}
                {t.memberForm.saveMember}
              </Button>
              <Button type="button" variant="outline" className="w-full" onClick={() => navigate(-1)}>
                {t.memberForm.cancel}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </form>
  );
};
