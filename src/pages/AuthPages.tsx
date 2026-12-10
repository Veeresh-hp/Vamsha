import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Network, Sparkles } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiRequest } from '../lib/api';
import type { User } from '../../shared/types';
import { Button, Card, Input, LocationSuggestInput, Select } from '../components/ui';

export const LoginPage: React.FC = () => {
  const { loginWithToken, notify } = useApp();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirect = searchParams.get('redirect') || '/dashboard';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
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
      const res = await apiRequest<{ token: string; user: User }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      await loginWithToken(res.token, res.user);
      notify('Welcome back to Vamsha!');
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
      const res = await apiRequest<{ token: string; user: User; defaultFamilyId: string }>('/api/auth/demo-login', {
        method: 'POST',
      });
      await loginWithToken(res.token, res.user, res.defaultFamilyId);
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
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12 dark:bg-slate-950">
      <Card className="w-full max-w-md p-8 space-y-6">
        <div className="text-center">
          <Link to="/" className="inline-flex items-center gap-2 text-indigo-700 dark:text-indigo-400">
            <Network className="h-7 w-7" />
            <span className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">Vamsha</span>
          </Link>
          <h1 className="mt-3 font-display text-xl font-bold">
            {forgotMode ? 'Reset Your Password' : 'Sign In to Your Family Heritage'}
          </h1>
        </div>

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
                className="text-xs font-medium text-indigo-600 hover:underline cursor-pointer"
              >
                Forgot password?
              </button>
            </div>
            <Button type="submit" loading={loading} className="w-full">
              Sign In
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
            <Button type="button" variant="outline" className="w-full" onClick={handleRequestReset}>
              Generate Reset Code
            </Button>
            {devTokenHint && (
              <div className="rounded-xl bg-amber-50 p-2.5 text-xs font-medium text-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
                Dev Reset Code: <strong>{devTokenHint}</strong>
              </div>
            )}
            <Input
              label="Reset Code"
              value={resetCode}
              onChange={(e) => setResetCode(e.target.value)}
              required
            />
            <Input
              label="New Password"
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
            />
            <div className="flex gap-2">
              <Button type="button" variant="ghost" onClick={() => setForgotMode(false)}>
                Back
              </Button>
              <Button type="submit" className="flex-1">
                Update Password
              </Button>
            </div>
          </form>
        )}

        <div className="relative flex items-center py-1">
          <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
          <span className="mx-3 text-xs text-slate-400">or test instantly</span>
          <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
        </div>

        <Button variant="gold" className="w-full" loading={demoLoading} onClick={handleDemoLogin}>
          <Sparkles className="h-4 w-4" /> Explore Sample 4-Gen Demo Tree
        </Button>

        <p className="text-center text-xs text-slate-500">
          New to Vamsha?{' '}
          <Link to="/signup" className="font-semibold text-indigo-600 hover:underline">
            Create an account
          </Link>
        </p>
      </Card>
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
      const res = await apiRequest<{ token: string; user: User; defaultFamilyId: string }>('/api/auth/signup', {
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
      await loginWithToken(res.token, res.user, res.defaultFamilyId);
      notify('Your Vamsha family tree has been created!');
      navigate('/dashboard');
    } catch (err: any) {
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12 dark:bg-slate-950">
      <Card className="w-full max-w-md p-8 space-y-6">
        <div className="text-center">
          <Link to="/" className="inline-flex items-center gap-2 text-indigo-700 dark:text-indigo-400">
            <Network className="h-7 w-7" />
            <span className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">Vamsha</span>
          </Link>
          <h1 className="mt-3 font-display text-xl font-bold">Create Your Family Heritage Account</h1>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            label="Your Full Name"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="e.g. Veeresh Kulkarni"
          />
          <Input
            label="Email Address"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@example.com"
          />
          <Input
            label="Password (min 6 characters)"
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
          <Button type="submit" loading={loading} className="w-full">
            Create My Family Tree
          </Button>
        </form>

        <p className="text-center text-xs text-slate-500">
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-indigo-600 hover:underline">
            Sign in
          </Link>
        </p>
      </Card>
    </div>
  );
};
