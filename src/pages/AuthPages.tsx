import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Network, ShieldCheck, Sparkles } from 'lucide-react';
import { useApp, type FamilySummary } from '../context/AppContext';
import { apiRequest } from '../lib/api';
import type { User } from '../../shared/types';
import { Button, Input, LocationSuggestInput, Select } from '../components/ui';

const QUICK_FAMILY_EMAILS = [
  { email: 'veereshhp2004@gmail.com', label: 'Veeresh H P', badge: 'Admin • Owner' },
  { email: 'veereshhp04@gmail.com', label: 'Veeresh H P', badge: 'Auto Sign-In' },
  { email: 'suprithahp04@gmail.com', label: 'Supritha H P', badge: 'Auto Sign-In' },
];

export const LoginPage: React.FC = () => {
  const { loginWithToken, quickSignIn, notify } = useApp();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirect = searchParams.get('redirect') || '/dashboard';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [quickLoadingEmail, setQuickLoadingEmail] = useState<string | null>(null);
  const [demoLoading, setDemoLoading] = useState(false);
  const [forgotMode, setForgotMode] = useState(false);
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [devTokenHint, setDevTokenHint] = useState<string | null>(null);

  const isAutoEmail = QUICK_FAMILY_EMAILS.some(
    (item) => item.email.toLowerCase() === email.trim().toLowerCase()
  );

  const handleQuickFamilySignIn = async (targetEmail: string) => {
    setQuickLoadingEmail(targetEmail);
    try {
      await quickSignIn(targetEmail);
      notify(`Signed in automatically as ${targetEmail}`);
      navigate(redirect);
    } catch (err: any) {
      notify(err.message, 'error');
    } finally {
      setQuickLoadingEmail(null);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await apiRequest<{
        token: string;
        user: User;
        families?: FamilySummary[];
        defaultFamilyId?: string;
        autoSignedIn?: boolean;
      }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password: password || undefined }),
      });
      await loginWithToken(res.token, res.user, res.defaultFamilyId, res.families);
      notify(res.autoSignedIn ? `Signed in automatically as ${res.user.email}` : 'Welcome back to Vamsha!');
      navigate(redirect);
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
            Instant 1-click access for family emails or sign in with your account.
          </p>
        </div>

        {/* Instant Auto Sign-In Cards for Authorized Family Emails */}
        {!forgotMode && (
          <div className="rounded-2xl border border-[#C1C8C3]/60 bg-[#F5F4EF] p-3.5 space-y-2 dark:border-[#2E3A33] dark:bg-[#1E2722]">
            <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[#414845] dark:text-[#A5B9A5]">
              <span>Instant Family Sign-In</span>
              <ShieldCheck className="h-3.5 w-3.5 text-[#193D32] dark:text-[#A5B9A5]" />
            </div>
            <div className="space-y-1.5">
              {QUICK_FAMILY_EMAILS.map((item) => {
                const isBusy = quickLoadingEmail === item.email;
                return (
                  <button
                    key={item.email}
                    type="button"
                    disabled={Boolean(quickLoadingEmail)}
                    onClick={() => handleQuickFamilySignIn(item.email)}
                    className="flex w-full items-center justify-between rounded-xl border border-[#C1C8C3]/70 bg-white px-3 py-2 text-left transition hover:border-[#193D32] hover:bg-[#E2F6E1]/40 cursor-pointer disabled:opacity-60 dark:border-[#2E3A33] dark:bg-[#171E1A] dark:hover:bg-[#193D32]/40"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold text-[#252923] dark:text-white">
                        {item.email}
                      </div>
                      <div className="text-[11px] text-[#717975]">{item.label}</div>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                        item.email === 'veereshhp2004@gmail.com'
                          ? 'bg-[#193D32] text-white'
                          : 'bg-[#E2F6E1] text-[#12362C]'
                      }`}
                    >
                      {isBusy ? 'Signing in...' : item.badge}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {!forgotMode ? (
          <form onSubmit={handleLogin} className="space-y-4">
            <Input
              label="Email Address"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
            />
            {isAutoEmail ? (
              <div className="flex items-center gap-2 rounded-xl bg-[#E2F6E1]/80 px-3 py-2 text-xs font-medium text-[#12362C] dark:bg-[#193D32]/40 dark:text-[#E2F6E1]">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>Automatic sign-in enabled — no password needed.</span>
              </div>
            ) : (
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
              {isAutoEmail ? 'Sign In Automatically' : 'Sign In'}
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

        <p className="text-center text-xs text-[#414845] dark:text-[#A5B9A5]">
          Already have an account or auto sign-in email?{' '}
          <Link to="/login" className="font-semibold text-[#193D32] hover:underline dark:text-[#E2F6E1]">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
};
