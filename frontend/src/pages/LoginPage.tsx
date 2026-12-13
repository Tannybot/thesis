import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AxiosError } from 'axios';
import { Eye, EyeOff, LogIn, Target } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import AppLogo from '@/components/ui/AppLogo';
import api from '@/lib/api';
import cowsPhoto from '@/assets/login-farm/cows.webp';
import sheepPhoto from '@/assets/login-farm/sheep.webp';
import horsePhoto from '@/assets/login-farm/horse.webp';
import goatsPhoto from '@/assets/login-farm/goats.webp';
import chickensPhoto from '@/assets/login-farm/chickens.webp';

function getErrorMessage(error: unknown) {
  if (error instanceof AxiosError) {
    if (error.response?.status === 429) return 'Too many attempts. Please try again later.';
    if (error.response?.status === 401 || error.response?.status === 403) {
      return 'Invalid credentials or temporarily locked account.';
    }
    if (!error.response) return 'Cannot reach the backend API. Please try again shortly.';
  }
  if (error instanceof Error && error.message.startsWith('Unable to load your account')) return error.message;
  return 'Login failed. Please try again.';
}

function PasswordRecovery({ token }: { token: string | null }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError('');
    if (token && password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setIsSubmitting(true);
    try {
      if (token) {
        await api.post('/auth/password-reset/confirm', { token, password, confirm_password: confirmPassword });
        setNotice('Password updated. You can now sign in.');
      } else {
        const response = await api.post<{ message: string }>('/auth/password-reset/request', { email: email.trim() });
        setNotice(response.data.message);
      }
    } catch (err) {
      if (err instanceof AxiosError && typeof err.response?.data?.detail === 'string') {
        setError(err.response.data.detail);
      } else {
        setError('Unable to reset your password. Please try again.');
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <>
      <div className="login-form-intro">
        <h2 className="auth-form-title">{token ? 'Choose a new password' : 'Reset your password'}</h2>
        <p className="text-sm mt-2" style={{ color: 'var(--muted)' }}>
          {token ? 'Enter a new password of at least 12 characters.' : 'Enter your account email and we will send you a reset link.'}
        </p>
      </div>
      {error && <p role="alert" className="mb-5 text-sm" style={{ color: 'var(--rose)' }}>{error}</p>}
      {notice ? (
        <p role="status" className="text-sm" style={{ color: 'var(--text)' }}>{notice}</p>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-5">
          {token ? (
            <>
              <div>
                <label className="input-label" htmlFor="reset-password">New password</label>
                <input id="reset-password" type="password" className="input-field" value={password} onChange={(event) => setPassword(event.target.value)} minLength={12} maxLength={256} autoComplete="new-password" required />
              </div>
              <div>
                <label className="input-label" htmlFor="reset-confirm-password">Confirm new password</label>
                <input id="reset-confirm-password" type="password" className="input-field" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} minLength={12} maxLength={256} autoComplete="new-password" required />
              </div>
            </>
          ) : (
            <div>
              <label className="input-label" htmlFor="reset-email">Email</label>
              <input id="reset-email" type="email" className="input-field" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" required />
            </div>
          )}
          <button type="submit" className="btn btn-primary w-full" disabled={isSubmitting}>
            {isSubmitting ? <div className="spinner w-5 h-5 border-2 border-black/20 border-t-black" /> : token ? 'Reset password' : 'Send reset link'}
          </button>
        </form>
      )}
      <div className="mt-6 text-center">
        <Link to="/login" className="text-sm font-bold" style={{ color: 'var(--cyan)' }}>Back to sign in</Link>
      </div>
    </>
  );
}

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(false);
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const resetToken = new URLSearchParams(location.hash.slice(1)).get('reset')
    ?? new URLSearchParams(location.search).get('reset');
  useEffect(() => {
    if (resetToken) window.history.replaceState(window.history.state, '', '/login');
  }, [resetToken]);
  const isRecovering = Boolean(resetToken) || new URLSearchParams(location.search).has('forgot');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setIsSubmitting(true);

    try {
      await login(email, password, remember);
      const from = location.state?.from || '/';
      navigate(typeof from === 'string' && /^\/(?:animals(?:\/\d+)?|health-records|treatments|vaccinations|supply-chain|users)?$/.test(from) ? from : '/');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="auth-screen login-screen">
      <section className="auth-hero">
        <div className="login-farm-collage" aria-hidden="true">
          <img src={cowsPhoto} alt="" />
          <img src={sheepPhoto} alt="" />
          <img src={horsePhoto} alt="" />
          <img src={goatsPhoto} alt="" />
          <img src={chickensPhoto} alt="" />
        </div>
        <div className="flex items-center gap-3">
          <div className="brand-mark"><AppLogo /></div>
          <div>
            <h1 className="brand-title">HerdScan</h1>
          </div>
        </div>
        <div className="max-w-3xl">
          <h2 className="hero-title">Livestock records, together.</h2>
          <p className="hero-copy">Identity, health, and traceability in one place.</p>
        </div>
      </section>

      <section className="auth-panel">
        <div className="auth-card animate-in">
          <div className="mobile-only auth-brand-lockup">
            <div className="auth-logo-container"><AppLogo size={160} /></div>
            <h1 className="auth-logo-title">HerdScan</h1>
          </div>

          {isRecovering ? <PasswordRecovery key={location.search} token={resetToken} /> : <>
          <div className="login-form-intro">
            <h2 className="auth-form-title">Sign in</h2>
          </div>

          {error && (
            <div className="mb-5 p-4 rounded-xl text-sm font-semibold flex items-start gap-3" style={{ background: 'rgba(251, 113, 133, 0.12)', border: '1px solid rgba(251, 113, 133, 0.25)', color: 'var(--rose)' }}>
              <Target size={18} className="shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label className="input-label" htmlFor="email-input">Email</label>
              <input
                id="email-input"
                type="email"
                className="input-field"
                placeholder="Email address"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <div>
              <label className="input-label" htmlFor="password-input">Password</label>
              <div className="relative">
                <input
                  id="password-input"
                  type={showPassword ? 'text' : 'password'}
                  className="input-field pr-12"
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={8}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-4 top-1/2 -translate-y-1/2"
                  style={{ color: 'var(--muted)' }}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            <div className="login-options flex items-center justify-between gap-4 pt-1">
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" className="w-4 h-4 rounded" style={{ accentColor: 'var(--emerald)' }} checked={remember} onChange={(event) => setRemember(event.target.checked)} />
                <span className="text-sm font-semibold" style={{ color: 'var(--muted)' }}>Remember me</span>
              </label>
              <Link to="/login?forgot=1" className="text-sm font-semibold" style={{ color: 'var(--cyan)' }}>Forgot password?</Link>
            </div>

            <button type="submit" className="btn btn-primary w-full" disabled={isSubmitting} id="login-submit">
              {isSubmitting ? <div className="spinner w-5 h-5 border-2 border-black/20 border-t-black" /> : <><LogIn size={18} /> Sign In</>}
            </button>
          </form>

          <div className="mt-6 text-center">
            <span className="text-sm" style={{ color: 'var(--muted)' }}>Need a user account? </span>
            <Link to="/register" className="text-sm font-bold" style={{ color: 'var(--cyan)' }}>Create one</Link>
          </div>
          </>}
        </div>
      </section>
    </div>
  );
}
