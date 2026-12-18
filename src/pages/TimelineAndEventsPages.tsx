import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Cake, CalendarHeart, Clock, Edit3, Heart, MapPin, MessageCircle, Plus, Sparkles, Trash2, Upload } from 'lucide-react';
import type { EventType, FamilyEvent, FamilyMember, Relationship } from '../../shared/types';
import { useApp } from '../context/AppContext';
import { apiRequest, cachedGet, getCachedResponse, uploadImage } from '../lib/api';
import { buildAnniversaryWishUrl, buildBirthdayWishUrl } from '../lib/whatsapp';
import { extractYearFromDate, formatDmyInput, toDisplayDmy, toStorageIso } from '../lib/dateFormat';
import {
  Avatar,
  Button,
  EmptyState,
  Input,
  LocationSuggestInput,
  mergeLocationSuggestions,
  Modal,
  Select,
  Skeleton,
  Textarea,
} from '../components/ui';

export const TimelinePage: React.FC = () => {
  const { activeFamily, lang, notify } = useApp();
  const isKn = lang === 'kn';
  const [events, setEvents] = useState<FamilyEvent[]>([]);
  const [members, setMembers] = useState<FamilyMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterType, setFilterType] = useState<string>('');
  const [filterGen, setFilterGen] = useState<string>('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [savingEvent, setSavingEvent] = useState(false);

  const [title, setTitle] = useState('');
  const [titleKn, setTitleKn] = useState('');
  const [eventType, setEventType] = useState<EventType>('historical');
  const [eventDate, setEventDate] = useState('');
  const [generation, setGeneration] = useState('');
  const [location, setLocation] = useState('');
  const [description, setDescription] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [memberIds, setMemberIds] = useState<string[]>([]);

  const load = async () => {
    if (!activeFamily) return;
    const ePath = `/api/families/${activeFamily.id}/events`;
    const mPath = `/api/families/${activeFamily.id}/members`;
    const cE = getCachedResponse<{ events: FamilyEvent[] }>(ePath);
    const cM = getCachedResponse<{ members: FamilyMember[] }>(mPath);
    if (cE && cM) {
      setEvents(cE.events);
      setMembers(cM.members);
      setLoading(false);
    } else {
      setLoading(true);
    }
    try {
      const [eRes, mRes] = await Promise.all([
        cachedGet<{ events: FamilyEvent[] }>(ePath),
        cachedGet<{ members: FamilyMember[] }>(mPath),
      ]);
      setEvents(eRes.events);
      setMembers(mRes.members);
    } catch (err: any) {
      if (!cE) notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeFamily?.id]);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activeFamily) return;
    const url = await uploadImage(activeFamily.id, file);
    setPhotoUrl(url);
  };

  const openNewModal = () => {
    setEditingEventId(null);
    setTitle('');
    setTitleKn('');
    setEventType('historical');
    setEventDate('');
    setLocation('');
    setGeneration('');
    setDescription('');
    setPhotoUrl('');
    setMemberIds([]);
    setModalOpen(true);
  };

  const openEditModal = (ev: FamilyEvent) => {
    setEditingEventId(ev.id);
    setTitle(ev.title);
    setTitleKn(ev.titleKn || '');
    setEventType(ev.eventType);
    setEventDate(toDisplayDmy(ev.eventDate));
    setLocation(ev.location || '');
    setGeneration(ev.generation ? String(ev.generation) : '');
    setDescription(ev.description || '');
    setPhotoUrl(ev.photoUrl || '');
    setMemberIds(ev.memberIds || []);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeFamily || savingEvent) return;
    setSavingEvent(true);
    try {
      const payload = {
        title,
        titleKn: titleKn || null,
        eventType,
        eventDate: toStorageIso(eventDate) || eventDate,
        generation: generation ? Number(generation) : null,
        location: location || null,
        description: description || null,
        photoUrl: photoUrl || null,
        memberIds,
        reminderEnabled: true,
      };
      if (editingEventId) {
        await apiRequest(`/api/families/${activeFamily.id}/events/${editingEventId}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        notify('Timeline milestone updated');
      } else {
        await apiRequest(`/api/families/${activeFamily.id}/events`, {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        notify('Timeline milestone added');
      }
      setModalOpen(false);
      setEditingEventId(null);
      setTitle('');
      setTitleKn('');
      setEventDate('');
      setLocation('');
      setGeneration('');
      setDescription('');
      setPhotoUrl('');
      setMemberIds([]);
      load();
    } catch (err: any) {
      notify(err.message, 'error');
    } finally {
      setSavingEvent(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!activeFamily) return;
    await apiRequest(`/api/families/${activeFamily.id}/events/${id}`, { method: 'DELETE' });
    notify('Event deleted');
    load();
  };

  const visibleEvents = useMemo(() => {
    return events.filter((e) => {
      if (filterType && e.eventType !== filterType) return false;
      if (filterGen && String(e.generation || '') !== filterGen) return false;
      return true;
    });
  }, [events, filterType, filterGen]);

  const availableGens = Array.from(
    new Set(events.map((e) => e.generation).filter((g): g is number => Boolean(g)))
  ).sort((a, b) => a - b);

  const memberById = new Map(members.map((m) => [m.id, m]));

  const locationSuggestions = useMemo(
    () => mergeLocationSuggestions(members.flatMap((m) => [m.currentLocation, m.nativePlace])),
    [members]
  );

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl space-y-6">
        <Skeleton className="h-24 w-full rounded-2xl" />
        <Skeleton className="h-80 w-full rounded-2xl" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {/* Stitch Editorial Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FFEFD7] px-3 py-0.5 text-xs font-medium text-[#412D00]">
            <Sparkles className="h-3.5 w-3.5 text-[#9A7A3E]" />
            {isKn ? 'ಪರಂಪರೆ ಕಾಲಾನುಕ್ರಮ' : 'Chronological Heritage'}
          </span>
          <h1 className="font-editorial mt-2 text-3xl font-semibold tracking-tight text-[#252923] sm:text-4xl dark:text-white">
            {isKn ? 'ಕುಟುಂಬದ ಕಾಲಾನುಕ್ರಮ' : 'Family Timeline'}
          </h1>
          <p className="mt-1 text-sm text-[#414845] dark:text-[#C1C8C3]">
            {isKn
              ? 'ತಲೆಮಾರುಗಳು ಮತ್ತು ವರ್ಷಗಳಾದ್ಯಂತ ಕುಟುಂಬದ ಪ್ರಮುಖ ಘಟನೆಗಳು.'
              : 'Every birth, marriage, migration, and milestone preserved across generations.'}
          </p>
        </div>

        <Button onClick={openNewModal}>
          <Plus className="h-4 w-4" /> {isKn ? 'ಘಟನೆ ಸೇರಿಸಿ' : 'Add Milestone'}
        </Button>
      </div>

      {/* Category & Generation Pill Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#C1C8C3]/60 bg-white p-3.5 dark:border-[#2A352E] dark:bg-[#171E1A]">
        <div className="flex flex-wrap gap-1.5">
          {[
            { value: '', label: isKn ? 'ಎಲ್ಲಾ' : 'All Milestones' },
            { value: 'historical', label: 'Historical' },
            { value: 'birth', label: 'Births' },
            { value: 'marriage', label: 'Marriages' },
            { value: 'migration', label: 'Migrations' },
            { value: 'achievement', label: 'Achievements' },
            { value: 'reunion', label: 'Reunions' },
            { value: 'death', label: 'Remembrance' },
          ].map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setFilterType(opt.value)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                filterType === opt.value
                  ? 'bg-[#193D32] text-white'
                  : 'bg-[#F5F4EF] text-[#414845] hover:bg-[#E2F6E1]/70 dark:bg-[#1E2722] dark:text-[#C1C8C3]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {availableGens.length > 0 && (
          <select
            value={filterGen}
            onChange={(e) => setFilterGen(e.target.value)}
            className="rounded-full border border-[#C1C8C3]/80 bg-[#F8F7F2] px-3.5 py-1.5 text-xs font-medium dark:border-[#2E3A33] dark:bg-[#1E2722]"
          >
            <option value="">All Generations</option>
            {availableGens.map((g) => (
              <option key={g} value={String(g)}>
                Gen {g}
              </option>
            ))}
          </select>
        )}
      </div>

      {visibleEvents.length === 0 ? (
        <EmptyState
          icon={<Clock className="h-8 w-8" />}
          title="No timeline milestones yet"
          description="Record important births, marriages, migrations, reunions, and historical milestones."
          action={<Button onClick={openNewModal}>Add First Milestone</Button>}
        />
      ) : (
        <div className="relative space-y-6 pl-8 sm:pl-24 before:absolute before:left-3 sm:before:left-[72px] before:top-3 before:bottom-3 before:w-0.5 before:bg-[#C1C8C3]/80 dark:before:bg-[#2E3A33]">
          {visibleEvents.map((ev) => {
            const year = extractYearFromDate(ev.eventDate) || ev.eventDate.slice(0, 4);
            return (
              <div key={ev.id} className="relative">
                {/* Year Anchor Badge on Desktop */}
                <span className="font-mono-heritage hidden sm:inline-block absolute -left-24 top-5 w-14 text-right text-sm font-semibold text-[#193D32] dark:text-[#A5B9A5]">
                  {year}
                </span>

                {/* Timeline Dot */}
                <div className="absolute -left-[25px] sm:-left-[29px] top-5 h-3.5 w-3.5 rounded-full border-[3px] border-[#F8F7F2] bg-[#193D32] ring-2 ring-[#C4A46A]/60 dark:border-[#101613]" />

                {/* Editorial Milestone Card */}
                <article className="rounded-2xl border border-[#C1C8C3]/70 bg-white p-6 shadow-2xs transition-shadow hover:shadow-md dark:border-[#2A352E] dark:bg-[#171E1A]">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono-heritage rounded-full bg-[#E2F6E1] px-3 py-0.5 text-xs font-medium text-[#12362C]">
                          {toDisplayDmy(ev.eventDate)}
                        </span>
                        <span className="rounded-full bg-[#FFEFD7] px-3 py-0.5 text-xs font-medium capitalize text-[#412D00]">
                          {ev.eventType}
                        </span>
                        {ev.generation && (
                          <span className="font-mono-heritage rounded-full border border-[#C1C8C3] bg-[#F5F4EF] px-2.5 py-0.5 text-xs font-medium text-[#252923] dark:border-[#2E3A33] dark:bg-[#1E2722] dark:text-white">
                            Gen {ev.generation}
                          </span>
                        )}
                      </div>

                      <h3 className="font-editorial mt-3 text-2xl font-semibold text-[#252923] dark:text-white">
                        {isKn && ev.titleKn ? ev.titleKn : ev.title}
                      </h3>

                      {ev.location && (
                        <div className="mt-1 flex items-center gap-1.5 text-xs text-[#414845] dark:text-[#A5B9A5]">
                          <MapPin className="h-3.5 w-3.5 text-[#193D32] dark:text-[#A5B9A5]" /> {ev.location}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditModal(ev)}
                        title="Edit event"
                        className="rounded-full p-2 text-[#717975] hover:bg-[#E2F6E1] hover:text-[#193D32] cursor-pointer"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(ev.id)}
                        title="Delete event"
                        className="rounded-full p-2 text-[#717975] hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {(ev.description || ev.descriptionKn) && (
                    <p className="mt-3 text-sm leading-relaxed text-[#414845] dark:text-[#C1C8C3]">
                      {isKn && ev.descriptionKn ? ev.descriptionKn : ev.description}
                    </p>
                  )}

                  {ev.photoUrl && (
                    <img
                      src={ev.photoUrl}
                      alt={ev.title}
                      className="mt-4 max-h-64 w-full rounded-xl object-cover bg-[#F5F4EF]"
                    />
                  )}

                  {ev.memberIds.length > 0 && (
                    <div className="mt-4 flex flex-wrap gap-1.5 border-t border-[#C1C8C3]/40 pt-3 dark:border-[#2A352E]">
                      {ev.memberIds.map((mid) => {
                        const m = memberById.get(mid);
                        if (!m) return null;
                        return (
                          <Link
                            key={mid}
                            to={`/members/${mid}`}
                            className="rounded-full bg-[#F5F4EF] px-3 py-1 text-xs font-medium text-[#252923] hover:bg-[#E2F6E1] dark:bg-[#1E2722] dark:text-white"
                          >
                            {m.fullName}
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </article>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => !savingEvent && setModalOpen(false)}
        title={editingEventId ? 'Edit Family Timeline Milestone' : 'Add Family Timeline Milestone'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <Input label="Event Title (English) *" required value={title} onChange={(e) => setTitle(e.target.value)} />
          <Input label="Event Title (Kannada, optional)" value={titleKn} onChange={(e) => setTitleKn(e.target.value)} />
          <div className="grid grid-cols-2 gap-3">
            <Select label="Event Type" value={eventType} onChange={(e) => setEventType(e.target.value as EventType)}>
              <option value="historical">Historical</option>
              <option value="birth">Birth</option>
              <option value="marriage">Marriage</option>
              <option value="death">Death</option>
              <option value="migration">Migration</option>
              <option value="achievement">Achievement</option>
              <option value="reunion">Family Reunion</option>
              <option value="custom">Custom</option>
            </Select>
            <Input
              label="Date (DD/MM/YYYY) *"
              required
              value={eventDate}
              onChange={(e) => setEventDate(formatDmyInput(e.target.value))}
              placeholder="DD/MM/YYYY"
              inputMode="numeric"
              maxLength={10}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <LocationSuggestInput
              label="Location"
              value={location}
              onChange={setLocation}
              suggestions={locationSuggestions}
              placeholder="e.g. Davangere"
            />
            <Input label="Generation" type="number" value={generation} onChange={(e) => setGeneration(e.target.value)} />
          </div>
          <Textarea label="Description" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} />
          <div>
            <span className="block text-xs font-medium text-[#414845] mb-1">Tag Involved Members</span>
            <div className="max-h-28 overflow-y-auto rounded-xl border border-[#C1C8C3]/80 p-2 space-y-1 dark:border-[#2E3A33]">
              {members.map((m) => (
                <label key={m.id} className="flex items-center gap-2 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={memberIds.includes(m.id)}
                    onChange={() =>
                      setMemberIds((prev) => (prev.includes(m.id) ? prev.filter((x) => x !== m.id) : [...prev, m.id]))
                    }
                  />
                  {m.fullName}
                </label>
              ))}
            </div>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#C1C8C3] px-4 py-2 text-xs font-medium hover:border-[#193D32]">
            <Upload className="h-4 w-4 text-[#193D32]" /> Attach Event Photograph
            <input type="file" accept="image/*" className="hidden" onChange={handlePhotoUpload} />
          </label>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" disabled={savingEvent} onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" loading={savingEvent} disabled={savingEvent}>
              {editingEventId ? 'Save Changes' : 'Save Milestone'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export const EventsRemindersPage: React.FC = () => {
  const { activeFamily, lang, notify } = useApp();
  const isKn = lang === 'kn';
  const [members, setMembers] = useState<FamilyMember[]>([]);
  const [relationships, setRelationships] = useState<Relationship[]>([]);
  const [events, setEvents] = useState<FamilyEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [remindersEnabled, setRemindersEnabled] = useState(
    () => localStorage.getItem('vamsha_reminders') !== 'off'
  );

  useEffect(() => {
    if (!activeFamily) return;
    const mPath = `/api/families/${activeFamily.id}/members`;
    const ePath = `/api/families/${activeFamily.id}/events`;
    const cM = getCachedResponse<{ members: FamilyMember[]; relationships: Relationship[] }>(mPath);
    const cE = getCachedResponse<{ events: FamilyEvent[] }>(ePath);
    if (cM && cE) {
      setMembers(cM.members);
      setRelationships(cM.relationships);
      setEvents(cE.events);
      setLoading(false);
    } else {
      setLoading(true);
    }
    Promise.all([
      cachedGet<{ members: FamilyMember[]; relationships: Relationship[] }>(mPath),
      cachedGet<{ events: FamilyEvent[] }>(ePath),
    ])
      .then(([mRes, eRes]) => {
        setMembers(mRes.members);
        setRelationships(mRes.relationships);
        setEvents(eRes.events);
      })
      .catch((err) => {
        if (!cM) notify(err.message, 'error');
      })
      .finally(() => setLoading(false));
  }, [activeFamily, notify]);

  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const calcDays = (dateStr?: string | null) => {
    if (!dateStr) return null;
    const m = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return null;
    let d = new Date(now.getFullYear(), Number(m[2]) - 1, Number(m[3]));
    if (d < todayStart) d = new Date(now.getFullYear() + 1, Number(m[2]) - 1, Number(m[3]));
    return {
      daysUntil: Math.round((d.getTime() - todayStart.getTime()) / 86400000),
      nextDate: d.toISOString().slice(0, 10),
      years: d.getFullYear() - Number(m[1]),
    };
  };

  const birthdays = members
    .filter((m) => m.isLiving && m.dateOfBirth)
    .map((m) => ({ m, info: calcDays(m.dateOfBirth) }))
    .filter((x): x is { m: FamilyMember; info: NonNullable<ReturnType<typeof calcDays>> } => Boolean(x.info))
    .sort((a, b) => a.info.daysUntil - b.info.daysUntil);

  const deathAnniversaries = members
    .filter((m) => !m.isLiving && m.dateOfDeath)
    .map((m) => ({ m, info: calcDays(m.dateOfDeath) }))
    .filter((x): x is { m: FamilyMember; info: NonNullable<ReturnType<typeof calcDays>> } => Boolean(x.info))
    .sort((a, b) => a.info.daysUntil - b.info.daysUntil);

  const byId = new Map(members.map((m) => [m.id, m]));
  const anniversaries = relationships
    .filter((r) => r.type === 'spouse' && r.subtype === 'married' && r.startDate)
    .map((r) => ({
      r,
      a: byId.get(r.memberAId),
      b: byId.get(r.memberBId),
      info: calcDays(r.startDate),
    }))
    .filter((x) => x.a && x.b && x.info)
    .sort((a, b) => a.info!.daysUntil - b.info!.daysUntil);

  if (loading) {
    return (
      <div className="w-full space-y-6">
        <Skeleton className="h-24 w-full rounded-2xl" />
        <Skeleton className="h-80 w-full rounded-2xl" />
      </div>
    );
  }

  return (
    <div className="w-full space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E2F6E1] px-3 py-0.5 text-xs font-medium text-[#12362C]">
            <CalendarHeart className="h-3.5 w-3.5" />
            {isKn ? 'ಕುಟುಂಬದ ಆಚರಣೆಗಳು' : 'Celebrations & Remembrance'}
          </span>
          <h1 className="font-editorial mt-2 text-3xl font-semibold text-[#252923] sm:text-4xl dark:text-white">
            {isKn ? 'ಕಾರ್ಯಕ್ರಮಗಳು ಮತ್ತು ಜ್ಞಾಪನೆಗಳು' : 'Family Events & Reminders'}
          </h1>
          <p className="mt-1 text-sm text-[#414845] dark:text-[#C1C8C3]">
            Birthdays, wedding anniversaries, remembrance days, and family reunions.
          </p>
        </div>

        <label className="flex items-center gap-2 rounded-full border border-[#C1C8C3] bg-white px-4 py-2 text-xs font-semibold dark:border-[#2E3A33] dark:bg-[#171E1A] cursor-pointer">
          <input
            type="checkbox"
            checked={remindersEnabled}
            onChange={(e) => {
              setRemindersEnabled(e.target.checked);
              localStorage.setItem('vamsha_reminders', e.target.checked ? 'on' : 'off');
              notify(e.target.checked ? 'Reminders enabled' : 'Reminders paused');
            }}
          />
          Enable Event Reminders
        </label>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-[#C1C8C3]/60 bg-white p-6 space-y-3 dark:border-[#2A352E] dark:bg-[#171E1A]">
          <h2 className="font-editorial text-2xl font-semibold flex items-center gap-2">
            <Cake className="h-4.5 w-4.5 text-[#193D32] dark:text-[#A5B9A5]" /> Birthdays
          </h2>
          {birthdays.length === 0 ? (
            <p className="text-xs text-[#717975]">No birth dates recorded.</p>
          ) : (
            birthdays.map(({ m, info }) => (
              <div
                key={m.id}
                className="flex items-center justify-between gap-2 rounded-xl bg-[#F5F4EF] p-3 hover:bg-[#E2F6E1]/60 dark:bg-[#1E2722]"
              >
                <Link to={`/members/${m.id}`} className="flex items-center gap-2.5 min-w-0 flex-1">
                  <Avatar name={m.fullName} src={m.photoUrl} size="sm" />
                  <div className="min-w-0">
                    <div className="text-xs font-bold truncate">{m.fullName}</div>
                    <div className="font-mono-heritage text-[11px] text-[#414845] dark:text-[#A5B9A5]">
                      {toDisplayDmy(info.nextDate)} (Turns {info.years})
                    </div>
                  </div>
                </Link>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="font-mono-heritage rounded-full bg-[#E2F6E1] px-2.5 py-0.5 text-[11px] font-medium text-[#12362C]">
                    {info.daysUntil === 0 ? 'Today' : `${info.daysUntil}d`}
                  </span>
                  <a
                    href={buildBirthdayWishUrl(m.fullName, info.years, m.phone)}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Send Birthday Wish on WhatsApp"
                    className="inline-flex items-center gap-1 rounded-full bg-[#193D32] px-2.5 py-1 text-[10px] font-semibold text-white hover:bg-[#12362C] transition-colors"
                  >
                    <MessageCircle className="h-3 w-3" /> Wish
                  </a>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="rounded-2xl border border-[#C1C8C3]/60 bg-white p-6 space-y-3 dark:border-[#2A352E] dark:bg-[#171E1A]">
          <h2 className="font-editorial text-2xl font-semibold flex items-center gap-2">
            <Heart className="h-4.5 w-4.5 text-[#C4A46A]" /> Wedding Anniversaries
          </h2>
          {anniversaries.length === 0 ? (
            <p className="text-xs text-[#717975]">No marriage dates recorded.</p>
          ) : (
            anniversaries.map(({ r, a, b, info }) => (
              <div
                key={r.id}
                className="flex items-center justify-between gap-2 rounded-xl bg-[#F5F4EF] p-3 dark:bg-[#1E2722]"
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold truncate">
                    {a!.fullName} &amp; {b!.fullName}
                  </div>
                  <div className="font-mono-heritage text-[11px] text-[#414845] dark:text-[#A5B9A5]">
                    {toDisplayDmy(info!.nextDate)} ({info!.years} yrs)
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="font-mono-heritage rounded-full bg-[#FFEFD7] px-2.5 py-0.5 text-[11px] font-medium text-[#412D00]">
                    {info!.daysUntil === 0 ? 'Today' : `${info!.daysUntil}d`}
                  </span>
                  <a
                    href={buildAnniversaryWishUrl(a!.fullName, b!.fullName, info!.years, a!.phone || b!.phone)}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Send Anniversary Wish on WhatsApp"
                    className="inline-flex items-center gap-1 rounded-full bg-[#C4A46A] px-2.5 py-1 text-[10px] font-semibold text-[#252923] hover:opacity-90 transition-opacity"
                  >
                    <MessageCircle className="h-3 w-3" /> Wish
                  </a>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="rounded-2xl border border-[#C1C8C3]/60 bg-white p-6 space-y-3 dark:border-[#2A352E] dark:bg-[#171E1A]">
          <h2 className="font-editorial text-2xl font-semibold">Remembrance &amp; Reunions</h2>
          {deathAnniversaries.map(({ m, info }) => (
            <div
              key={m.id}
              className="flex items-center justify-between rounded-xl bg-[#F5F4EF] p-3 dark:bg-[#1E2722]"
            >
              <div>
                <div className="text-xs font-bold">{m.fullName} (Smruti)</div>
                <div className="font-mono-heritage text-[11px] text-[#414845] dark:text-[#A5B9A5]">
                  {info.nextDate}
                </div>
              </div>
              <span className="font-mono-heritage rounded-full bg-[#EFEEE9] px-2.5 py-0.5 text-[11px] font-medium text-[#414845]">
                {info.daysUntil}d
              </span>
            </div>
          ))}
          {events
            .filter((e) => e.eventType === 'reunion')
            .map((e) => (
              <div key={e.id} className="rounded-xl bg-[#E2F6E1]/60 p-3 dark:bg-[#193D32]/50">
                <div className="text-xs font-bold text-[#12362C] dark:text-white">{e.title}</div>
                <div className="font-mono-heritage text-[11px] text-[#233426] dark:text-[#E2F6E1]">
                  {e.eventDate} • {e.location}
                </div>
              </div>
            ))}
          {deathAnniversaries.length === 0 && events.filter((e) => e.eventType === 'reunion').length === 0 && (
            <p className="text-xs text-[#717975]">No remembrance dates or reunions scheduled yet.</p>
          )}
        </div>
      </div>
    </div>
  );
};
