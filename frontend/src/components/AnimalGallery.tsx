import { useCallback, useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { ChevronLeft, ChevronRight, Download, ImagePlus, Images, Trash2, X } from 'lucide-react';
import api from '@/lib/api';
import Dialog from './ui/Dialog';
import './AnimalGallery.css';

type Photo = { id: number; caption: string; created_at: string; thumbnail: string };
type Gallery = { photos: Photo[]; limit: number };
const previewCount = 6;
const formatDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });

// Resize one file at a time so phone photos fit the API's 1 MiB request limit.
async function preparePhoto(file: File) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new Error('Choose a JPEG, PNG or WebP photo.');
  }
  if (file.size > 15 * 1024 * 1024) throw new Error('Choose a file up to 15 MB.');
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error('This image could not be read.');
  });
  try {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('This browser could not prepare the photo.');
    for (const maxSize of [1920, 1440, 1024]) {
      const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      ctx.fillStyle = 'white';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.88));
      if (blob && blob.size <= 1024 * 1024) return blob;
    }
    throw new Error('Try a smaller photo.');
  } finally {
    bitmap.close();
  }
}

type GalleryProps = {
  animalId: number;
  uid: string;
  onThumbnailChange: (thumbnail: string | null) => void;
};

export default function AnimalGallery({ animalId, uid, onThumbnailChange }: GalleryProps) {
  const path = `/animals/${animalId}/photos`;
  const picker = useRef<HTMLInputElement>(null);
  const uploads = useRef<AbortController | null>(null);
  const [gallery, setGallery] = useState<Gallery | null>(null);
  const [retry, setRetry] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const [progress, setProgress] = useState('');
  const [error, setError] = useState('');
  const [dragging, setDragging] = useState(false);
  const photos = gallery?.photos ?? [];
  const thumbnail = photos[0]?.thumbnail ?? null;
  const full = gallery && photos.length >= gallery.limit;
  const disabled = !gallery || !!progress || !!full;

  useEffect(() => {
    onThumbnailChange(thumbnail);
  }, [thumbnail, onThumbnailChange]);

  useEffect(() => {
    const controller = new AbortController();
    api.get<Gallery>(path, { signal: controller.signal })
      .then(result => setGallery(result.data))
      .catch(() => {
        if (!controller.signal.aborted) setError('Could not load photos.');
      });
    return () => {
      controller.abort();
      uploads.current?.abort();
    };
  }, [path, retry]);

  async function upload(files: File[]) {
    if (!gallery || disabled || !files.length) return;
    const remaining = gallery.limit - photos.length;
    if (files.length > remaining) {
      setError(`Select up to ${remaining} more photos. Each animal can have ${gallery.limit}.`);
      return;
    }
    setError('');
    const controller = new AbortController();
    uploads.current = controller;
    const failures: string[] = [];
    for (const [index, file] of files.entries()) {
      setProgress(`Uploading ${index + 1} of ${files.length}…`);
      try {
        const image = await preparePhoto(file);
        const result = await api.post<Photo>(path, image, {
          headers: { 'Content-Type': 'image/jpeg' }, signal: controller.signal,
        });
        setGallery(current => current && { ...current, photos: [result.data, ...current.photos] });
      } catch (err) {
        if (controller.signal.aborted) return;
        const reason = axios.isAxiosError(err) ? err.response?.data?.detail : err instanceof Error && err.message;
        failures.push(`${file.name} — ${typeof reason === 'string' ? reason : 'Upload failed. Please try again.'}`);
      }
    }
    uploads.current = null;
    setError(failures.join(' '));
    setProgress('');
  }

  return (
    <>
      <section
        className={`glass-card animal-gallery${dragging ? ' is-dragging' : ''}`}
        aria-label="Photo gallery"
        onDragOver={event => { event.preventDefault(); if (!disabled) setDragging(true); }}
        onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setDragging(false); }}
        onDrop={event => {
          event.preventDefault();
          setDragging(false);
          void upload(Array.from(event.dataTransfer.files));
        }}
      >
        <div className="gallery-header">
          <div>
            <h2 className="detail-section-title">
              <Images size={20} /> Photo Gallery
              {gallery && <span className="gallery-count" title={`Up to ${gallery.limit} photos per animal`}>{photos.length}</span>}
            </h2>
            <p role="status">
              {progress || (full ? `Photo limit reached (${gallery.limit}).` :
                !gallery && !error ? 'Loading photos…' : 'Drop photos here or choose files. JPEG, PNG or WebP up to 15 MB each.')}
            </p>
            <p>Anyone with the QR link can see a thumbnail of the newest photo.</p>
          </div>
          <input
            ref={picker} type="file" multiple hidden accept="image/jpeg,image/png,image/webp"
            aria-label="Choose animal photos"
            onChange={event => {
              const files = Array.from(event.target.files ?? []);
              event.target.value = '';
              void upload(files);
            }}
          />
          <button type="button" className="btn btn-primary" disabled={disabled} onClick={() => picker.current?.click()}>
            <ImagePlus size={17} /> Add Photos
          </button>
        </div>
        {error && (
          <div className="form-error" role="alert">
            {error} {!gallery && <button className="btn btn-secondary btn-sm" onClick={() => { setError(''); setRetry(retry + 1); }}>Retry</button>}
          </div>
        )}
        {photos.length > 0 && (
          <div className="gallery-grid">
            {photos.slice(0, expanded ? photos.length : previewCount).map((photo, index) => (
              <button
                key={photo.id} type="button" className="gallery-tile" disabled={!!progress}
                onClick={() => setSelected(index)} aria-haspopup="dialog"
                aria-label={`View photo ${index + 1} of ${photos.length} for ${uid} ${photo.caption}`}
              >
                <img src={`data:image/jpeg;base64,${photo.thumbnail}`} alt="" loading="lazy" />
                <span>{photo.caption || formatDate.format(new Date(photo.created_at))}</span>
              </button>
            ))}
          </div>
        )}
        {photos.length > previewCount && (
          <button className="btn btn-secondary btn-sm gallery-expand" onClick={() => setExpanded(!expanded)} aria-expanded={expanded}>
            {expanded ? 'Show fewer' : `Show all ${photos.length} photos`}
          </button>
        )}
      </section>
      {gallery && selected !== null && (
        <PhotoViewer
          key={photos[selected].id} photo={photos[selected]} index={selected} count={photos.length}
          path={path} uid={uid} onSelect={setSelected}
          onChange={updated => {
            const items = [...photos];
            if (updated) items[selected] = updated;
            else {
              items.splice(selected, 1);
              setSelected(null);
            }
            setGallery({ ...gallery, photos: items });
          }}
        />
      )}
    </>
  );
}

type ViewerProps = {
  photo: Photo;
  index: number;
  count: number;
  path: string;
  uid: string;
  onSelect: (index: number | null) => void;
  onChange: (photo: Photo | null) => void;
};

function PhotoViewer({ photo, index, count, path, uid, onSelect, onChange }: ViewerProps) {
  const endpoint = `${path}/${photo.id}`;
  const [caption, setCaption] = useState(photo.caption);
  const [deleting, setDeleting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [broken, setBroken] = useState(false);
  const changed = caption.trim() !== photo.caption;
  const locked = busy || deleting || changed;
  const close = useCallback(() => {
    if (busy) return;
    if (deleting) setDeleting(false);
    else if (!changed || window.confirm('Discard your unsaved caption?')) onSelect(null);
  }, [busy, changed, deleting, onSelect]);

  useEffect(() => {
    function navigate(event: KeyboardEvent) {
      if (locked || event.target instanceof HTMLInputElement) return;
      if (event.key === 'ArrowLeft' && index > 0) onSelect(index - 1);
      if (event.key === 'ArrowRight' && index + 1 < count) onSelect(index + 1);
    }
    document.addEventListener('keydown', navigate);
    return () => document.removeEventListener('keydown', navigate);
  }, [locked, index, count, onSelect]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy || (!changed && !deleting)) return;
    setBusy(true);
    setError('');
    try {
      if (deleting) {
        await api.delete(endpoint);
        onChange(null);
      } else {
        const updated = await api.put<Photo>(endpoint, { caption: caption.trim() });
        setCaption(updated.data.caption);
        onChange(updated.data);
      }
    } catch {
      setError(deleting ? 'Could not delete this photo. Try again.' : 'Could not save the caption. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog label="Animal photo" onClose={close}>
      <div className="modal-header gallery-viewer-header">
        <div>
          <h2 className="font-semibold">Photo {index + 1} of {count}</h2>
          <p>Added {formatDate.format(new Date(photo.created_at))}</p>
        </div>
        <button type="button" className="btn btn-ghost btn-sm" aria-label="Close viewer" disabled={busy} onClick={close}>
          <X size={20} />
        </button>
      </div>
      <form onSubmit={submit}>
        <div className="modal-body">
          <div className="gallery-stage">
            {broken ? <p role="alert">Photo unavailable</p> : (
              <img src={`/api${endpoint}`} alt={photo.caption || `Photo of ${uid}`} onError={() => setBroken(true)} />
            )}
            {count > 1 && (
              <>
                <button type="button" className="btn btn-secondary" aria-label="Previous photo"
                  disabled={locked || index === 0} onClick={() => onSelect(index - 1)}><ChevronLeft size={18} /></button>
                <button type="button" className="btn btn-secondary" aria-label="Next photo"
                  disabled={locked || index === count - 1} onClick={() => onSelect(index + 1)}><ChevronRight size={18} /></button>
              </>
            )}
          </div>
          {deleting ? <p role="alert">Permanently delete this photo and its caption? This cannot be undone.</p> : (
            <div>
              <label className="input-label" htmlFor="animal-photo-caption">Caption</label>
              <input id="animal-photo-caption" className="input-field" maxLength={200} disabled={busy}
                placeholder="Add a note about this photo" value={caption} onChange={event => setCaption(event.target.value)} />
            </div>
          )}
          {error && <div className="form-error" role="alert">{error}</div>}
        </div>
        <div className="modal-footer gallery-viewer-actions">
          {deleting ? (
            <>
              <button type="button" className="btn btn-secondary" disabled={busy} onClick={close}>Cancel</button>
              <button type="submit" className="btn btn-danger" disabled={busy}>Delete Photo</button>
            </>
          ) : (
            <>
              <button type="button" className="btn btn-danger" disabled={busy} onClick={() => { setError(''); setDeleting(true); }}>
                <Trash2 size={16} /> Delete
              </button>
              {!broken && <a className="btn btn-secondary" href={`/api${endpoint}`} download={`${uid}-${photo.id}.jpg`}>
                <Download size={16} /> Download
              </a>}
              <button type="submit" className="btn btn-primary" disabled={!changed || busy}>Save Caption</button>
            </>
          )}
        </div>
      </form>
    </Dialog>
  );
}
