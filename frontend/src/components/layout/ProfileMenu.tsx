import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import {
  Camera,
  ChevronDown,
  HelpCircle,
  LogOut,
  Moon,
  Settings,
  Sun,
  UserCircle,
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';

type ThemeMode = 'dark' | 'light';

function getInitialTheme(): ThemeMode {
  const stored = localStorage.getItem('herdscan-theme');
  return stored === 'dark' ? 'dark' : 'light';
}

export default function ProfileMenu() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);
  const [panel, setPanel] = useState<'profile' | 'settings' | 'help' | null>(null);
  const [photo, setPhoto] = useState<string | null>(() =>
    user ? localStorage.getItem(`herdscan-profile-photo-${user.id}`) || localStorage.getItem('herdscan-profile-photo') : null
  );
  const [photoError, setPhotoError] = useState('');
  const menuRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const photoKey = user ? `herdscan-profile-photo-${user.id}` : null;

  useEffect(() => {
    if (!photoKey) return;
    const previous = localStorage.getItem('herdscan-profile-photo');
    localStorage.removeItem('herdscan-profile-photo');
    if (previous && !localStorage.getItem(photoKey)) {
      try { localStorage.setItem(photoKey, previous); }
      catch { localStorage.setItem('herdscan-profile-photo', previous); }
    }
  }, [photoKey]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('herdscan-theme', theme);
  }, [theme]);

  useEffect(() => {
    function closeOnOutside(event: MouseEvent) {
      if (!menuRef.current?.contains(event.target as Node)) setOpen(false);
    }

    if (open) document.addEventListener('mousedown', closeOnOutside);
    return () => document.removeEventListener('mousedown', closeOnOutside);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false);
    }
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [open]);

  function toggleTheme() {
    setTheme((current) => (current === 'dark' ? 'light' : 'dark'));
  }

  function handlePhotoChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file || !photoKey) return;
    setPhotoError('');
    if (file.size > 1_000_000) {
      setPhotoError('Choose an image under 1 MB.');
      event.target.value = '';
      return;
    }

    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setPhotoError('Choose a PNG, JPEG or WebP image.');
      return;
    }

    async function storePhoto(file: File, key: string) {
      try {
        const decoded = await createImageBitmap(file);
        const scale = Math.min(1, 512 / Math.max(decoded.width, decoded.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(decoded.width * scale));
        canvas.height = Math.max(1, Math.round(decoded.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Image conversion failed');
        ctx.drawImage(decoded, 0, 0, canvas.width, canvas.height);
        decoded.close();
        const value = canvas.toDataURL('image/png');
        localStorage.setItem(key, value);
        setPhoto(value);
      } catch {
        setPhotoError('Could not save photo on this device.');
      }
    }
    void storePhoto(file, photoKey);
    event.target.value = '';
  }

  const initial = user?.full_name?.charAt(0).toUpperCase() || 'H';
  const avatarContent = photo ? <img src={photo} alt="" /> : initial;

  return (
    <div className="profile-menu" ref={menuRef}>
      <button
        type="button"
        className="profile-trigger"
        onClick={() => setOpen((current) => !current)}
        aria-expanded={open}
        aria-label="Open profile menu"
      >
        <span className="avatar">{avatarContent}</span>
        <Settings size={18} className="mobile-settings-icon" aria-hidden="true" />
        <span className="profile-trigger-copy">
          <span>{user?.full_name}</span>
          <small>{user?.role_name}</small>
        </span>
        <ChevronDown size={16} className={open ? 'rotate-180' : ''} />
      </button>

      {open && (
        <section className="profile-dropdown" aria-label="Profile menu">
          <div className="profile-card-header">
            <span className="avatar avatar-lg">{avatarContent}</span>
            <div className="min-w-0">
              <p className="profile-name">{user?.full_name}</p>
              <p className="profile-email">{user?.email}</p>
            </div>
          </div>

          <div className="profile-menu-list">
            <button type="button" onClick={() => setPanel(panel === 'profile' ? null : 'profile')}><UserCircle size={17} /> View Profile</button>
            <button type="button" onClick={() => setPanel(panel === 'settings' ? null : 'settings')}><Settings size={17} /> Account Settings</button>
            <button type="button" onClick={() => setPanel(panel === 'help' ? null : 'help')}><HelpCircle size={17} /> Help / Support</button>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={handlePhotoChange}
          />

          {panel && (
            <div className="profile-detail-panel">
              {panel === 'profile' && (
                <>
                  <strong>Profile</strong>
                  <span>{user?.full_name}</span>
                  <span>{user?.email}</span>
                  <span className="capitalize">{user?.role_name}</span>
                </>
              )}
              {panel === 'settings' && (
                <>
                  <strong>Account Settings</strong>
                  <button type="button" onClick={toggleTheme}>
                    {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
                    {theme === 'dark' ? 'Light Mode' : 'Dark Mode'}
                  </button>
                  <button type="button" onClick={() => fileInputRef.current?.click()}><Camera size={17} /> Change Photo</button>
                  {photoError && <span role="alert">{photoError}</span>}
                  <span>Preferences are saved on this device.</span>
                </>
              )}
              {panel === 'help' && (
                <>
                  <strong>Help / Support</strong>
                  <span>Contact your administrator for account or access help.</span>
                </>
              )}
            </div>
          )}

          <button type="button" className="profile-logout" onClick={logout}>
            <LogOut size={17} />
            Logout
          </button>
        </section>
      )}
    </div>
  );
}
