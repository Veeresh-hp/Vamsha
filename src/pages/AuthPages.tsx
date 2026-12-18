import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, Network, Sparkles } from 'lucide-react';
import { useApp, type FamilySummary } from '../context/AppContext';
import { apiRequest } from '../lib/api';
import type { User } from '../../shared/types';
import { Button, Input, LocationSuggestInput, Select } from '../components/ui';

const GOOGLE_CLIENT_ID = (import.meta.env.VITE_GOOGLE_CLIENT_ID || '').trim();

const GoogleSignInButton: React.FC<{ onSuccess: () => void }> = ({ onSuccess }) => {
  const { loginWithToken, notify } = useApp();
  const btnRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID || !btnRef.current) return;

    const initGsi = () => {
      const g = (window as any).google;
      if (!g?.accounts?.id || !btnRef.current) return;
      g.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: async (resp: { credential?: string }) => {
          if (!resp.credential) return;
          try {
            const res = await apiRequest<{
              token: string;
              user: User;
              families?: FamilySummary[];
              defaultFamilyId?: string;
            }>('/api/auth/google', {
              method: 'POST',
              body: JSON.stringify({ credential: resp.credential }),
            });
            localStorage.setItem('vamsha_last_email', res.user.email);
            await loginWithToken(res.token, res.user, res.defaultFamilyId, res.families);
            notify(`Signed in with Google (${res.user.email})`);
            onSuccess();
          } catch (err: any) {
            notify(err.message, 'error');
          }
        },
      });
      g.accounts.id.renderButton(btnRef.current, {
        theme: 'outline',
        size: 'large',
        width: 340,
        shape: 'pill',
        text: 'continue_with',
      });
    };

    if ((window as any).google?.accounts?.id) {
      initGsi();
      return;
    }

    const scriptId = 'vamsha-gsi-client';
    let script = document.getElementById(scriptId) as HTMLScriptElement | null;
    if (!script) {
      script = document.createElement('script');
      script.id = scriptId;
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }
    script.addEventListener('load', initGsi);
    return () => script?.removeEventListener('load', initGsi);
  }, [loginWithToken, notify, onSuccess]);

  if (!GOOGLE_CLIENT_ID) return null;
  return (
    <div className="flex flex-col items-center gap-2">
      <div ref={btnRef} className="min-h-[42px] flex items-center justify-center" />
    </div>
  );
};

export const LoginPage: React.FC = () => {
  const { loginWithToken, notify } = useApp();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirect = searchParams.get('redirect') || '/dashboard';

  const [email, setEmail] = useState(() => localStorage.getItem('vamsha_last_email') || '');
  const [password, setPassword] = useState('');
  const [needsPassword, setNeedsPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);
  const [forgotMode, setForgotMode] = useState(false);
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [devTokenHint, setDevTokenHint] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await apiRequest<{
        token?: string;
        user?: User;
        families?: FamilySummary[];
        defaultFamilyId?: string;
        autoSignedIn?: boolean;
        requiresPassword?: boolean;
      }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim(), password: password || undefined }),
      });

      if (res.requiresPassword) {
        setNeedsPassword(true);
        return;
      }

      if (res.token && res.user) {
        localStorage.setItem('vamsha_last_email', res.user.email);
        await loginWithToken(res.token, res.user, res.defaultFamilyId, res.families);
        notify(res.autoSignedIn ? `Signed in automatically as ${res.user.email}` : 'Welcome back to Vamsha!');
        navigate(redirect);
      }
    } catch (err: any) {
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleDemoLogin = async () => {
    setDemoLoading(true);
    try {
      const res = await apiRequest<{
        token: string;
        user: User;
        families?: FamilySummary[];
        defaultFamilyId: string;
      }>('/api/auth/demo-login', { method: 'POST' });
      await loginWithToken(res.token, res.user, res.defaultFamilyId, res.families);
      notify('Signed into Sample Kulkarni Demo Tree');
      navigate('/dashboard');
    } catch (err: any) {
      notify(err.message, 'error');
    } finally {
      setDemoLoading(false);
    }
  };

  const handleRequestReset = async () => {
    try {
      const res = await apiRequest<{ message: string; devResetToken?: string }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      notify(res.message);
      if (res.devResetToken) setDevTokenHint(res.devResetToken);
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  const handleCompleteReset = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{ message: string }>('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ email, token: resetCode, newPassword }),
      });
      notify(res.message);
      setForgotMode(false);
      setDevTokenHint(null);
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  return (
    <div className="font-commissioner flex min-h-screen items-center justify-center bg-[#F8F7F2] px-4 py-12 dark:bg-[#101613]">
      <div className="w-full max-w-md rounded-3xl border border-[#C1C8C3]/70 bg-white p-7 sm:p-8 shadow-[0_20px_50px_-20px_rgba(25,61,50,0.12)] space-y-6 dark:border-[#2A352E] dark:bg-[#171E1A]">
        <div className="text-center">
          <Link to="/" className="inline-flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#193D32] text-white">
              <Network className="h-4.5 w-4.5" />
            </div>
            <span className="font-editorial text-2xl font-semibold text-[#252923] dark:text-white">
              Vamsha
            </span>
            <span className="rounded-full bg-[#FFEFD7] px-2 py-0.5 text-xs font-medium text-[#412D00]">
              ವಂಶ
            </span>
          </Link>
          <h1 className="font-editorial mt-3 text-2xl font-semibold text-[#252923] dark:text-white">
            {forgotMode ? 'Reset Your Password' : 'Sign In to Your Family Heritage'}
          </h1>
          <p className="mt-1 text-xs text-[#414845] dark:text-[#A5B9A5]">
            Enter your email to sign in automatically or access your private family tree.
          </p>
        </div>

        {!forgotMode ? (
          <form onSubmit={handleLogin} className="space-y-4">
            <Input
              label="Email Address"
              type="email"
              required
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setNeedsPassword(false);
                setPassword('');
              }}
              placeholder="Enter your email"
            />
            {needsPassword && (
              <>
                <Input
                  label="Password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                />
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setForgotMode(true)}
                    className="text-xs font-medium text-[#193D32] hover:underline cursor-pointer dark:text-[#A5B9A5]"
                  >
                    Forgot password?
                  </button>
                </div>
              </>
            )}
            <Button type="submit" loading={loading} className="w-full" size="lg">
              {needsPassword ? 'Sign In' : 'Continue'}
              <ArrowRight className="h-4 w-4" />
            </Button>
          </form>
        ) : (
          <form onSubmit={handleCompleteReset} className="space-y-4">
            <Input
              label="Account Email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <Button type="button" variant="outline" size="sm" className="w-full" onClick={handleRequestReset}>
              Send Reset Code
            </Button>
            {devTokenHint && (
              <div className="rounded-xl bg-[#FFEFD7] p-3 text-xs text-[#412D00]">
                Dev Reset Code: <strong className="font-mono">{devTokenHint}</strong>
              </div>
            )}
            <Input
              label="Reset Code"
              required
              value={resetCode}
              onChange={(e) => setResetCode(e.target.value)}
              placeholder="8-character code"
            />
            <Input
              label="New Password"
              type="password"
              required
              minLength={6}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
            <div className="flex gap-2">
              <Button type="button" variant="outline" className="flex-1" onClick={() => setForgotMode(false)}>
                Back
              </Button>
              <Button type="submit" className="flex-1">
                Update Password
              </Button>
            </div>
          </form>
        )}

        <div className="relative">
          <div className="absolute inset-0 flex items-center">
            <span className="w-full border-t border-[#C1C8C3]/60 dark:border-[#2A352E]" />
          </div>
          <div className="relative flex justify-center text-xs uppercase">
            <span className="bg-white px-2 text-[#717975] dark:bg-[#171E1A]">or</span>
          </div>
        </div>

        <Button variant="gold" className="w-full" loading={demoLoading} onClick={handleDemoLogin}>
          <Sparkles className="h-4 w-4" /> Explore Sample 4-Gen Demo Tree
        </Button>

        <GoogleSignInButton onSuccess={() => navigate(redirect)} />

        <p className="text-center text-xs text-[#414845] dark:text-[#A5B9A5]">
          Creating a new family tree?{' '}
          <Link to="/signup" className="font-semibold text-[#193D32] hover:underline dark:text-[#E2F6E1]">
            Sign up here
          </Link>
        </p>
      </div>
    </div>
  );
};

export const SignUpPage: React.FC = () => {
  const { loginWithToken, notify } = useApp();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [familyName, setFamilyName] = useState('');
  const [originVillage, setOriginVillage] = useState('');
  const [preferredLang, setPreferredLang] = useState<'en' | 'kn'>('en');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await apiRequest<{
        token: string;
        user: User;
        families?: FamilySummary[];
        defaultFamilyId: string;
      }>('/api/auth/signup', {
        method: 'POST',
        body: JSON.stringify({
          fullName,
          email,
          password,
          familyName,
          originVillage,
          preferredLang,
        }),
      });
      localStorage.setItem('vamsha_last_email', res.user.email);
      await loginWithToken(res.token, res.user, res.defaultFamilyId, res.families);
      notify('Your Vamsha family tree has been created!');
      navigate('/dashboard');
    } catch (err: any) {
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="font-commissioner flex min-h-screen items-center justify-center bg-[#F8F7F2] px-4 py-12 dark:bg-[#101613]">
      <div className="w-full max-w-md rounded-3xl border border-[#C1C8C3]/70 bg-white p-7 sm:p-8 shadow-[0_20px_50px_-20px_rgba(25,61,50,0.12)] space-y-6 dark:border-[#2A352E] dark:bg-[#171E1A]">
        <div className="text-center">
          <Link to="/" className="inline-flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#193D32] text-white">
              <Network className="h-4.5 w-4.5" />
            </div>
            <span className="font-editorial text-2xl font-semibold text-[#252923] dark:text-white">
              Vamsha
            </span>
            <span className="rounded-full bg-[#FFEFD7] px-2 py-0.5 text-xs font-medium text-[#412D00]">
              ವಂಶ
            </span>
          </Link>
          <h1 className="font-editorial mt-3 text-2xl font-semibold text-[#252923] dark:text-white">
            Create Your Family Heritage Account
          </h1>
          <p className="mt-1 text-xs text-[#414845] dark:text-[#A5B9A5]">
            Start your own multi-generational family tree in English &amp; ಕನ್ನಡ.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            label="Your Full Name *"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="e.g. Veeresh Kulkarni"
          />
          <Input
            label="Email Address *"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@example.com"
          />
          <Input
            label="Password (min 6 characters) *"
            type="password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <Input
            label="Family Tree Name (optional)"
            value={familyName}
            onChange={(e) => setFamilyName(e.target.value)}
            placeholder="e.g. Kulkarni Family Heritage"
          />
          <div className="grid grid-cols-2 gap-3">
            <LocationSuggestInput
              label="Origin Village / City"
              value={originVillage}
              onChange={setOriginVillage}
              placeholder="e.g. Davangere"
            />
            <Select
              label="Preferred Language"
              value={preferredLang}
              onChange={(e) => setPreferredLang(e.target.value as 'en' | 'kn')}
            >
              <option value="en">English</option>
              <option value="kn">ಕನ್ನಡ (Kannada)</option>
            </Select>
          </div>
          <Button type="submit" loading={loading} className="w-full" size="lg">
            Create My Family Tree
          </Button>
        </form>

        <GoogleSignInButton onSuccess={() => navigate('/dashboard')} />

        <p className="text-center text-xs text-[#414845] dark:text-[#A5B9A5]">
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-[#193D32] hover:underline dark:text-[#E2F6E1]">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
};
