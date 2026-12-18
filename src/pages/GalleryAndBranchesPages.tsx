import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, Edit3, GitBranch, GitCompare, Image as ImageIcon, Plus, Tag, Trash2, Upload } from 'lucide-react';
import type { FamilyAlbum, FamilyBranch, FamilyMember, FamilyPhoto, Relationship } from '../../shared/types';
import { findCommonAncestors } from '../../shared/relationshipEngine';
import { useApp } from '../context/AppContext';
import { getT } from '../i18n/translations';
import { apiRequest, cachedGet, getCachedResponse, uploadImage } from '../lib/api';
import { extractYearFromDate, formatDmyInput, toDisplayDmy, toStorageIso } from '../lib/dateFormat';
import { optimizeMediaUrl } from '../lib/media';
import {
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  LocationSuggestInput,
  mergeLocationSuggestions,
  Modal,
  Select,
  Skeleton,
  Textarea,
} from '../components/ui';

const PRESET_CATEGORIES = [
  { key: 'historical', label: 'Historical Photographs', pill: 'Historical', pillStyle: 'bg-[#FFEFD7] text-[#412D00]' },
  { key: 'wedding', label: 'Wedding Memories', pill: 'Wedding Memories', pillStyle: 'bg-[#E2F6E1] text-[#12362C]' },
  { key: 'childhood', label: 'Childhood Memories', pill: 'Childhood Memories', pillStyle: 'bg-[#D3E8D3] text-[#233426]' },
  { key: 'celebration', label: 'Family Celebrations', pill: 'Family Celebrations', pillStyle: 'bg-[#FFEFD7] text-[#412D00]' },
] as const;

export const GalleryPage: React.FC = () => {
  const { activeFamily, lang, notify } = useApp();
  const isKn = lang === 'kn';
  const [albums, setAlbums] = useState<FamilyAlbum[]>([]);
  const [photos, setPhotos] = useState<FamilyPhoto[]>([]);
  const [members, setMembers] = useState<FamilyMember[]>([]);
  const [branches, setBranches] = useState<FamilyBranch[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedFilter, setSelectedFilter] = useState<string>('all');
  const [albumModal, setAlbumModal] = useState(false);
  const [photoModal, setPhotoModal] = useState(false);
  const [editingPhotoId, setEditingPhotoId] = useState<string | null>(null);
  const [lightboxPhoto, setLightboxPhoto] = useState<FamilyPhoto | null>(null);

  const [uploadingFile, setUploadingFile] = useState(false);
  const [savingPhoto, setSavingPhoto] = useState(false);
  const [creatingAlbum, setCreatingAlbum] = useState(false);

  const [albumTitle, setAlbumTitle] = useState('');
  const [albumDesc, setAlbumDesc] = useState('');

  const [photoTitle, setPhotoTitle] = useState('');
  const [caption, setCaption] = useState('');
  const [takenDate, setTakenDate] = useState('');
  const [location, setLocation] = useState('');
  const [branchId, setBranchId] = useState('');
  const [generation, setGeneration] = useState('');
  const [uploadCategory, setUploadCategory] = useState('Historical Photographs');
  const [photoUrl, setPhotoUrl] = useState('');
  const [taggedIds, setTaggedIds] = useState<string[]>([]);

  const load = async () => {
    if (!activeFamily) return;
    const gPath = `/api/families/${activeFamily.id}/gallery`;
    const mPath = `/api/families/${activeFamily.id}/members`;
    const bPath = `/api/families/${activeFamily.id}/branches`;

    const cG = getCachedResponse<{ albums: FamilyAlbum[]; photos: FamilyPhoto[] }>(gPath);
    const cM = getCachedResponse<{ members: FamilyMember[] }>(mPath);
    const cB = getCachedResponse<{ branches: FamilyBranch[] }>(bPath);
    if (cG && cM && cB) {
      setAlbums(cG.albums);
      setPhotos(cG.photos);
      setMembers(cM.members);
      setBranches(cB.branches);
      setLoading(false);
    } else {
      setLoading(true);
    }

    try {
      const [gRes, mRes, bRes] = await Promise.all([
        cachedGet<{ albums: FamilyAlbum[]; photos: FamilyPhoto[] }>(gPath),
        cachedGet<{ members: FamilyMember[] }>(mPath),
        cachedGet<{ branches: FamilyBranch[] }>(bPath),
      ]);
      setAlbums(gRes.albums);
      setPhotos(gRes.photos);
      setMembers(mRes.members);
      setBranches(bRes.branches);
    } catch (err: any) {
      if (!cG) notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeFamily?.id]);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activeFamily) return;
    setUploadingFile(true);
    try {
      const url = await uploadImage(activeFamily.id, file);
      setPhotoUrl(url);
      notify('Photo ready');
    } catch (err: any) {
      notify(err.message, 'error');
    } finally {
      setUploadingFile(false);
    }
  };

  const createAlbum = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeFamily || creatingAlbum) return;
    setCreatingAlbum(true);
    try {
      await apiRequest(`/api/families/${activeFamily.id}/albums`, {
        method: 'POST',
        body: JSON.stringify({ title: albumTitle, description: albumDesc || null }),
      });
      setAlbumModal(false);
      setAlbumTitle('');
      setAlbumDesc('');
      notify('Album created');
      load();
    } catch (err: any) {
      notify(err.message, 'error');
    } finally {
      setCreatingAlbum(false);
    }
  };

  const openNewPhotoModal = () => {
    setEditingPhotoId(null);
    setPhotoTitle('');
    setCaption('');
    setTakenDate('');
    setLocation('');
    setBranchId('');
    setGeneration('');
    setUploadCategory('Historical Photographs');
    setPhotoUrl('');
    setTaggedIds([]);
    setPhotoModal(true);
  };

  const openEditPhotoModal = (p: FamilyPhoto) => {
    const albumTitleMatch = p.albumId ? albumById.get(p.albumId)?.title : undefined;
    setEditingPhotoId(p.id);
    setPhotoTitle(p.title);
    setCaption(p.caption || '');
    setTakenDate(toDisplayDmy(p.takenDate));
    setLocation(p.location || '');
    setBranchId(p.branchId || '');
    setGeneration(p.generation ? String(p.generation) : '');
    setUploadCategory(albumTitleMatch || inferCategory(p).label);
    setPhotoUrl(p.photoUrl);
    setTaggedIds(p.taggedMemberIds || []);
    setPhotoModal(true);
  };

  const savePhoto = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingPhoto) return;
    if (!activeFamily || !photoUrl) {
      notify('Please upload an image first', 'error');
      return;
    }

    setSavingPhoto(true);
    try {
      // Match or create an album for the chosen category so filter pills work directly from DB
      let targetAlbumId = albums.find((a) => a.title.toLowerCase() === uploadCategory.toLowerCase())?.id || null;
      if (!targetAlbumId && uploadCategory) {
        const created = await apiRequest<{ album: FamilyAlbum }>(`/api/families/${activeFamily.id}/albums`, {
          method: 'POST',
          body: JSON.stringify({ title: uploadCategory }),
        });
        targetAlbumId = created.album.id;
      }

      const payload = {
        albumId: targetAlbumId,
        title: photoTitle,
        caption: caption || null,
        photoUrl,
        takenDate: toStorageIso(takenDate),
        location: location || null,
        branchId: branchId || null,
        generation: generation ? Number(generation) : null,
        taggedMemberIds: taggedIds,
      };

      if (editingPhotoId) {
        const res = await apiRequest<{ photo: FamilyPhoto }>(
          `/api/families/${activeFamily.id}/photos/${editingPhotoId}`,
          { method: 'PATCH', body: JSON.stringify(payload) }
        );
        if (lightboxPhoto?.id === editingPhotoId) {
          setLightboxPhoto(res.photo);
        }
        notify('Memory details updated');
      } else {
        await apiRequest(`/api/families/${activeFamily.id}/photos`, {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        notify('Memory added to Family Heritage Gallery');
      }

      setPhotoModal(false);
      setEditingPhotoId(null);
      setPhotoTitle('');
      setCaption('');
      setPhotoUrl('');
      setTakenDate('');
      setLocation('');
      setTaggedIds([]);
      load();
    } catch (err: any) {
      notify(err.message, 'error');
    } finally {
      setSavingPhoto(false);
    }
  };

  const toggleTagInLightbox = async (memberId: string) => {
    if (!activeFamily || !lightboxPhoto) return;
    const exists = lightboxPhoto.taggedMemberIds.includes(memberId);
    const nextTags = exists
      ? lightboxPhoto.taggedMemberIds.filter((id) => id !== memberId)
      : [...lightboxPhoto.taggedMemberIds, memberId];
    const res = await apiRequest<{ photo: FamilyPhoto }>(
      `/api/families/${activeFamily.id}/photos/${lightboxPhoto.id}/tags`,
      { method: 'PATCH', body: JSON.stringify({ taggedMemberIds: nextTags }) }
    );
    setLightboxPhoto(res.photo);
    setPhotos((prev) => prev.map((p) => (p.id === res.photo.id ? res.photo : p)));
  };

  const deletePhoto = async (id: string) => {
    if (!activeFamily) return;
    await apiRequest(`/api/families/${activeFamily.id}/photos/${id}`, { method: 'DELETE' });
    setLightboxPhoto(null);
    notify('Photo removed');
    load();
  };

  const albumById = useMemo(() => new Map(albums.map((a) => [a.id, a])), [albums]);

  const locationSuggestions = useMemo(
    () => mergeLocationSuggestions(members.flatMap((m) => [m.currentLocation, m.nativePlace])),
    [members]
  );

  const inferCategory = (p: FamilyPhoto) => {
    const albumTitleLower = p.albumId ? albumById.get(p.albumId)?.title.toLowerCase() || '' : '';
    const text = `${albumTitleLower} ${p.title.toLowerCase()} ${(p.caption || '').toLowerCase()}`;
    if (text.includes('wedding') || text.includes('muhurtham') || text.includes('marriage')) return PRESET_CATEGORIES[1];
    if (text.includes('childhood') || text.includes('naming') || text.includes('kids')) return PRESET_CATEGORIES[2];
    if (text.includes('celebration') || text.includes('ugadi') || text.includes('reunion') || text.includes('gathering')) {
      return PRESET_CATEGORIES[3];
    }
    return PRESET_CATEGORIES[0];
  };

  const visiblePhotos = useMemo(() => {
    if (selectedFilter === 'all') return photos;
    const customAlbum = albums.find((a) => a.id === selectedFilter);
    if (customAlbum) {
      return photos.filter((p) => p.albumId === customAlbum.id);
    }
    return photos.filter((p) => inferCategory(p).key === selectedFilter);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photos, selectedFilter, albums, albumById]);

  const customAlbums = albums.filter(
    (a) => !PRESET_CATEGORIES.some((c) => c.label.toLowerCase() === a.title.toLowerCase())
  );

  if (loading) {
    return (
      <div className="w-full space-y-6">
        <Skeleton className="h-20 w-full rounded-2xl" />
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-80 w-full rounded-3xl" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="w-full space-y-6">
      {/* Stitch Editorial Header matching screenshot */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-medium text-[#414845] dark:text-[#A5B9A5]">
            {isKn ? 'ಕುಟುಂಬದ ನೆನಪುಗಳು • ಆರ್ಕೈವ್ ಗ್ಯಾಲರಿ' : 'ಕುಟುಂಬದ ನೆನಪುಗಳು • Archival Photo Vault'}
          </p>
          <h1 className="font-editorial mt-1 text-3xl font-semibold tracking-tight text-[#252923] sm:text-4xl dark:text-white">
            {isKn ? 'ಕುಟುಂಬ ಪರಂಪರೆ ಗ್ಯಾಲರಿ' : 'Family Heritage Gallery'}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            to="/timeline"
            className="inline-flex items-center gap-2 rounded-full border border-[#C1C8C3] bg-white px-4 py-2 text-xs font-semibold text-[#252923] hover:border-[#193D32] transition-colors dark:border-[#2E3A33] dark:bg-[#171E1A] dark:text-white"
          >
            <Activity className="h-3.5 w-3.5 text-[#193D32] dark:text-[#A5B9A5]" />
            <span>{isKn ? 'ಕುಟುಂಬದ ಕಾಲಾನುಕ್ರಮ ನೋಡಿ' : 'View Family Timeline'}</span>
          </Link>

          <button
            type="button"
            onClick={openNewPhotoModal}
            className="inline-flex items-center gap-2 rounded-full bg-[#193D32] px-5 py-2 text-xs font-semibold text-white hover:bg-[#12362C] transition-colors cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>{isKn ? 'ನೆನಪುಗಳನ್ನು ಸೇರಿಸಿ' : 'Upload Memories'}</span>
          </button>
        </div>
      </div>

      {/* Standalone Pill Filter Row (directly on #F8F7F2 canvas) */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setSelectedFilter('all')}
          className={`rounded-full px-4 py-1.5 text-xs font-semibold transition cursor-pointer ${
            selectedFilter === 'all'
              ? 'bg-[#193D32] text-white'
              : 'border border-[#C1C8C3]/80 bg-white text-[#252923] hover:border-[#193D32] dark:border-[#2E3A33] dark:bg-[#171E1A] dark:text-[#C1C8C3]'
          }`}
        >
          {isKn ? 'ಎಲ್ಲಾ ನೆನಪುಗಳು' : 'All Memories'} ({photos.length})
        </button>

        {PRESET_CATEGORIES.map((cat) => (
          <button
            key={cat.key}
            type="button"
            onClick={() => setSelectedFilter(cat.key)}
            className={`rounded-full px-4 py-1.5 text-xs font-medium transition cursor-pointer ${
              selectedFilter === cat.key
                ? 'bg-[#193D32] text-white font-semibold'
                : 'border border-[#C1C8C3]/80 bg-white text-[#252923] hover:border-[#193D32] dark:border-[#2E3A33] dark:bg-[#171E1A] dark:text-[#C1C8C3]'
            }`}
          >
            {cat.label}
          </button>
        ))}

        {customAlbums.map((a) => (
          <button
            key={a.id}
            type="button"
            onClick={() => setSelectedFilter(a.id)}
            className={`rounded-full px-4 py-1.5 text-xs font-medium transition cursor-pointer ${
              selectedFilter === a.id
                ? 'bg-[#193D32] text-white font-semibold'
                : 'border border-[#C1C8C3]/80 bg-white text-[#252923] hover:border-[#193D32] dark:border-[#2E3A33] dark:bg-[#171E1A] dark:text-[#C1C8C3]'
            }`}
          >
            {a.title}
          </button>
        ))}

        <button
          type="button"
          onClick={() => setAlbumModal(true)}
          className="inline-flex items-center gap-1 rounded-full border border-dashed border-[#C1C8C3] px-3 py-1.5 text-xs font-medium text-[#414845] hover:border-[#193D32] hover:text-[#193D32] cursor-pointer dark:border-[#2E3A33] dark:text-[#A5B9A5]"
        >
          <Plus className="h-3 w-3" /> New Album
        </button>
      </div>

      {/* Editorial Photo Grid */}
      {visiblePhotos.length === 0 ? (
        <EmptyState
          icon={<ImageIcon className="h-8 w-8" />}
          title={isKn ? 'ಈ ವಿಭಾಗದಲ್ಲಿ ಇನ್ನೂ ಫೋಟೋಗಳಿಲ್ಲ' : 'No memories in this collection yet'}
          description="Upload cherished family portraits, wedding albums, and tag relatives who appear in them."
          action={<Button onClick={openNewPhotoModal}>Upload Memories</Button>}
        />
      ) : (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 items-start">
          {visiblePhotos.map((p) => {
            const cat = inferCategory(p);
            const yearText = extractYearFromDate(p.takenDate);
            const metaLeft = [yearText || toDisplayDmy(p.takenDate), p.location].filter(Boolean).join(' • ') || 'Archived';
            return (
              <figure
                key={p.id}
                onClick={() => setLightboxPhoto(p)}
                className="group relative cursor-pointer overflow-hidden rounded-3xl border border-[#C1C8C3]/60 bg-white shadow-2xs transition-all hover:shadow-md dark:border-[#2A352E] dark:bg-[#171E1A]"
              >
                <div className="relative aspect-[16/10] overflow-hidden bg-[#EFEEE9] dark:bg-[#1E2722]">
                  <img
                    src={optimizeMediaUrl(p.photoUrl) || p.photoUrl}
                    alt={p.title}
                    loading="lazy"
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                  {activeFamily?.role !== 'viewer' && (
                    <button
                      type="button"
                      title="Edit memory details"
                      onClick={(e) => {
                        e.stopPropagation();
                        openEditPhotoModal(p);
                      }}
                      className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full border border-[#C1C8C3]/80 bg-white/90 text-[#193D32] shadow-sm opacity-0 group-hover:opacity-100 hover:bg-white transition cursor-pointer"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <figcaption className="p-5 space-y-2.5">
                  <span className={`inline-block rounded-full px-3 py-0.5 text-[11px] font-medium ${cat.pillStyle}`}>
                    {cat.pill}
                  </span>

                  <h3 className="font-editorial text-2xl font-semibold leading-snug text-[#252923] dark:text-white">
                    {p.title}
                  </h3>

                  {p.caption && (
                    <p className="line-clamp-2 text-xs leading-relaxed text-[#414845] dark:text-[#C1C8C3]">
                      {p.caption}
                    </p>
                  )}

                  <div className="flex items-center justify-between border-t border-[#C1C8C3]/40 pt-3 text-xs text-[#414845] dark:border-[#2A352E] dark:text-[#A5B9A5]">
                    <span className="font-mono-heritage">{metaLeft}</span>
                    <span className="font-medium">
                      {p.taggedMemberIds.length > 0 ? `${p.taggedMemberIds.length} Tagged` : 'Tag members'}
                    </span>
                  </div>
                </figcaption>
              </figure>
            );
          })}
        </div>
      )}

      <Modal open={albumModal} onClose={() => setAlbumModal(false)} title="Create Family Album">
        <form onSubmit={createAlbum} className="space-y-4">
          <Input label="Album Title *" required value={albumTitle} onChange={(e) => setAlbumTitle(e.target.value)} />
          <Textarea label="Description" value={albumDesc} onChange={(e) => setAlbumDesc(e.target.value)} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setAlbumModal(false)}>Cancel</Button>
            <Button type="submit" loading={creatingAlbum}>Create Album</Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={photoModal}
        onClose={() => !savingPhoto && setPhotoModal(false)}
        title={editingPhotoId ? 'Edit Family Memory' : 'Upload Family Memory'}
      >
        <form onSubmit={savePhoto} className="space-y-4">
          <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#C1C8C3] bg-[#F5F4EF] p-6 hover:border-[#193D32] dark:border-[#2E3A33] dark:bg-[#1E2722]">
            {uploadingFile ? (
              <span className="text-xs font-semibold text-[#193D32] dark:text-[#E2F6E1]">
                Uploading image...
              </span>
            ) : photoUrl ? (
              <div className="space-y-2 text-center">
                <img src={photoUrl} alt="Preview" className="max-h-40 rounded-xl object-contain mx-auto" />
                <span className="block text-[11px] font-medium text-[#414845] dark:text-[#A5B9A5]">
                  Click to replace photograph
                </span>
              </div>
            ) : (
              <span className="text-xs font-semibold text-[#193D32] dark:text-[#E2F6E1]">
                Click to select JPEG / PNG / WEBP image
              </span>
            )}
            <input type="file" accept="image/*" className="hidden" onChange={handleFile} />
          </label>
          <Input label="Title *" required value={photoTitle} onChange={(e) => setPhotoTitle(e.target.value)} placeholder="e.g. First Family Portrait in Mysuru" />
          <Input label="Caption" value={caption} onChange={(e) => setCaption(e.target.value)} />
          <Select label="Collection / Album" value={uploadCategory} onChange={(e) => setUploadCategory(e.target.value)}>
            {PRESET_CATEGORIES.map((c) => (
              <option key={c.key} value={c.label}>{c.label}</option>
            ))}
            {customAlbums.map((a) => (
              <option key={a.id} value={a.title}>{a.title}</option>
            ))}
          </Select>
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Date Taken (DD/MM/YYYY)"
              value={takenDate}
              onChange={(e) => setTakenDate(formatDmyInput(e.target.value))}
              placeholder="DD/MM/YYYY"
              inputMode="numeric"
              maxLength={10}
            />
            <LocationSuggestInput
              label="Location"
              value={location}
              onChange={setLocation}
              suggestions={locationSuggestions}
              placeholder="e.g. Davangere"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Select label="Branch" value={branchId} onChange={(e) => setBranchId(e.target.value)}>
              <option value="">All / None</option>
              {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </Select>
            <Input label="Generation" type="number" value={generation} onChange={(e) => setGeneration(e.target.value)} />
          </div>
          <div>
            <span className="block text-xs font-medium text-[#414845] mb-1">Tag Family Members</span>
            <div className="max-h-32 overflow-y-auto rounded-xl border border-[#C1C8C3]/80 p-2 space-y-1 dark:border-[#2E3A33]">
              {members.map((m) => (
                <label key={m.id} className="flex items-center gap-2 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={taggedIds.includes(m.id)}
                    onChange={() =>
                      setTaggedIds((prev) => (prev.includes(m.id) ? prev.filter((x) => x !== m.id) : [...prev, m.id]))
                    }
                  />
                  {m.fullName}
                </label>
              ))}
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" disabled={savingPhoto} onClick={() => setPhotoModal(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={savingPhoto} disabled={savingPhoto || uploadingFile || !photoUrl}>
              {editingPhotoId ? 'Save Changes' : 'Save Memory'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(lightboxPhoto)} onClose={() => setLightboxPhoto(null)} title={lightboxPhoto?.title || ''} maxWidth="max-w-2xl">
        {lightboxPhoto && (
          <div className="space-y-4">
            <img src={lightboxPhoto.photoUrl} alt={lightboxPhoto.title} className="w-full rounded-2xl object-contain max-h-[55vh] bg-[#F5F4EF]" />
            {lightboxPhoto.caption && <p className="text-sm text-[#414845] dark:text-[#C1C8C3]">{lightboxPhoto.caption}</p>}

            <div className="rounded-xl border border-[#C1C8C3]/60 bg-[#F5F4EF] p-3 dark:border-[#2A352E] dark:bg-[#1E2722]">
              <div className="mb-2 text-xs font-semibold text-[#252923] dark:text-white flex items-center gap-1.5">
                <Tag className="h-3.5 w-3.5 text-[#193D32] dark:text-[#A5B9A5]" /> Tag Family Members in This Photo
              </div>
              <div className="flex flex-wrap gap-1.5">
                {members.map((m) => {
                  const tagged = lightboxPhoto.taggedMemberIds.includes(m.id);
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => toggleTagInLightbox(m.id)}
                      className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition cursor-pointer ${
                        tagged
                          ? 'bg-[#193D32] text-white'
                          : 'border border-[#C1C8C3] bg-white text-[#414845] hover:border-[#193D32] dark:border-[#2E3A33] dark:bg-[#171E1A] dark:text-[#C1C8C3]'
                      }`}
                    >
                      {tagged ? '✓ ' : '+ '}
                      {m.fullName}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap justify-between items-center gap-2 pt-1">
              <span className="font-mono-heritage text-xs text-[#414845] dark:text-[#A5B9A5]">
                {[toDisplayDmy(lightboxPhoto.takenDate), lightboxPhoto.location].filter(Boolean).join(' • ')}
              </span>
              <div className="flex items-center gap-2">
                {activeFamily?.role !== 'viewer' && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => openEditPhotoModal(lightboxPhoto)}
                  >
                    <Edit3 className="h-3.5 w-3.5" /> Edit Details
                  </Button>
                )}
                <Button variant="danger" size="sm" onClick={() => deletePhoto(lightboxPhoto.id)}>
                  <Trash2 className="h-3.5 w-3.5" /> Delete Photo
                </Button>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

export const BranchesPage: React.FC = () => {
  const { activeFamily, lang, notify } = useApp();
  const t = getT(lang);
  const [branches, setBranches] = useState<FamilyBranch[]>([]);
  const [members, setMembers] = useState<FamilyMember[]>([]);
  const [relationships, setRelationships] = useState<Relationship[]>([]);
  const [loading, setLoading] = useState(true);

  const [name, setName] = useState('');
  const [nameKn, setNameKn] = useState('');
  const [color, setColor] = useState('#4338ca');
  const [description, setDescription] = useState('');

  // Branch comparison
  const [branchA, setBranchA] = useState('');
  const [branchB, setBranchB] = useState('');
  const [comparison, setComparison] = useState<string | null>(null);

  const load = async () => {
    if (!activeFamily) return;
    setLoading(true);
    try {
      const [bRes, mRes] = await Promise.all([
        apiRequest<{ branches: FamilyBranch[] }>(`/api/families/${activeFamily.id}/branches`),
        apiRequest<{ members: FamilyMember[]; relationships: Relationship[] }>(`/api/families/${activeFamily.id}/members`),
      ]);
      setBranches(bRes.branches);
      setMembers(mRes.members);
      setRelationships(mRes.relationships);
      if (bRes.branches.length >= 2) {
        setBranchA((prev) => prev || bRes.branches[0].id);
        setBranchB((prev) => prev || bRes.branches[1].id);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeFamily?.id]);

  const createBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeFamily) return;
    await apiRequest(`/api/families/${activeFamily.id}/branches`, {
      method: 'POST',
      body: JSON.stringify({ name, nameKn: nameKn || null, color, description: description || null }),
    });
    setName('');
    setNameKn('');
    setDescription('');
    notify('Family branch created');
    load();
  };

  const compareBranches = () => {
    const mA = members.filter((m) => m.branchId === branchA);
    const mB = members.filter((m) => m.branchId === branchB);
    if (mA.length === 0 || mB.length === 0) {
      setComparison('Both branches need assigned members to detect connection points.');
      return;
    }
    const commonNames = new Set<string>();
    for (const a of mA) {
      for (const b of mB) {
        const anc = findCommonAncestors(a.id, b.id, members, relationships);
        anc.forEach((c) => commonNames.add(c.member.fullName));
      }
    }
    // Also check marriages across branches
    const mAIds = new Set(mA.map((m) => m.id));
    const mBIds = new Set(mB.map((m) => m.id));
    const marriages = relationships.filter(
      (r) =>
        r.type === 'spouse' &&
        ((mAIds.has(r.memberAId) && mBIds.has(r.memberBId)) || (mBIds.has(r.memberAId) && mAIds.has(r.memberBId)))
    );

    const parts: string[] = [];
    if (commonNames.size > 0) parts.push(`Shared ancestor(s): ${Array.from(commonNames).join(', ')}`);
    if (marriages.length > 0) parts.push(`Connected via ${marriages.length} marriage link(s) between the branches.`);
    if (parts.length === 0) parts.push('No direct ancestor or marriage bridge found between these two branches yet.');
    setComparison(parts.join(' • '));
  };

  if (loading) return <Skeleton className="h-96 w-full" />;

  return (
    <div className="space-y-6">
      <h1 className="font-display text-2xl font-bold flex items-center gap-2">
        <GitBranch className="h-6 w-6 text-indigo-600" /> {t.nav.branches}
      </h1>

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="p-5 lg:col-span-5">
          <h2 className="font-display text-base font-bold mb-3">Create Family Branch</h2>
          <form onSubmit={createBranch} className="space-y-3">
            <Input label="Branch Name (English) *" required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Grandfather's Family" />
            <Input label="Branch Name (Kannada)" value={nameKn} onChange={(e) => setNameKn(e.target.value)} placeholder="ಉದಾ: ತಾತನ ಕುಟುಂಬ" />
            <Input label="Accent Color" type="color" value={color} onChange={(e) => setColor(e.target.value)} />
            <Textarea label="Description" value={description} onChange={(e) => setDescription(e.target.value)} rows={2} />
            <Button type="submit" className="w-full">Create Branch</Button>
          </form>
        </Card>

        <div className="space-y-4 lg:col-span-7">
          {branches.map((b) => {
            const count = members.filter((m) => m.branchId === b.id).length;
            return (
              <Card key={b.id} className="p-4 flex items-center justify-between" style={{ borderLeft: `5px solid ${b.color}` }}>
                <div>
                  <div className="font-display text-base font-bold">{lang === 'kn' && b.nameKn ? b.nameKn : b.name}</div>
                  {b.description && <p className="text-xs text-slate-500 mt-0.5">{b.description}</p>}
                </div>
                <Badge color="indigo">{count} members</Badge>
              </Card>
            );
          })}

          {branches.length >= 2 && (
            <Card className="p-5 space-y-3">
              <h3 className="font-display text-sm font-bold flex items-center gap-2">
                <GitCompare className="h-4 w-4 text-purple-600" /> Family Tree Branch Comparison
              </h3>
              <div className="grid gap-3 sm:grid-cols-3 items-end">
                <Select label="Branch A" value={branchA} onChange={(e) => setBranchA(e.target.value)}>
                  {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </Select>
                <Select label="Branch B" value={branchB} onChange={(e) => setBranchB(e.target.value)}>
                  {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </Select>
                <Button variant="secondary" onClick={compareBranches}>Compare Branches</Button>
              </div>
              {comparison && (
                <div className="rounded-xl bg-indigo-50 p-3 text-xs font-medium text-indigo-900 dark:bg-indigo-950/40 dark:text-indigo-200">
                  {comparison}
                </div>
              )}
            </Card>
          )}
        </div>
      </div>
    </div>
  );
};
