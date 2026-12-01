import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '../../components/ui/Icon';
import { SeoHead } from '../../components/SeoHead';
import craftYourSoleLogo from '../../assets/craftyoursole_logo.svg';

export type AdminLoginView = 'signin' | 'signup' | 'reset' | 'new_password' | 'two_factor' | 'enroll_2fa';

interface AuthResult {
  error?: string;
}

interface AdminLoginPageProps {
  /** 'rbac' = per-person accounts; 'legacy' = old shared login; 'checking' = still detecting. */
  mode: 'rbac' | 'legacy' | 'checking';
  view: AdminLoginView;
  setView: (v: AdminLoginView) => void;
  onSignIn: (email: string, password: string, rememberMe: boolean) => Promise<AuthResult>;
  onVerify2FA: (code: string, trustDevice: boolean) => Promise<AuthResult>;
  /** Per-person mode: start authenticator setup (when 2FA is required for everyone). */
  onStartEnroll?: () => Promise<{ factorId: string; qrCode: string; secret: string; error?: string }>;
  onConfirmEnroll?: (factorId: string, code: string) => Promise<AuthResult>;
  onSignUp: (email: string, password: string) => Promise<AuthResult & { needsConfirmation?: boolean }>;
  onResetPassword: (email: string) => Promise<AuthResult>;
  onSetNewPassword: (password: string) => Promise<AuthResult>;
  onBack: () => void;
}

const inputBase =
  'w-full border border-gray-200 rounded-lg py-2.5 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition';

const primaryBtn =
  'w-full py-2.5 px-4 bg-primary hover:bg-[#5E0018] disabled:opacity-60 disabled:cursor-wait text-white font-bold text-sm rounded-lg transition-colors cursor-pointer shadow-sm';

export function AdminLoginPage({
  mode,
  view,
  setView,
  onSignIn,
  onVerify2FA,
  onStartEnroll,
  onConfirmEnroll,
  onSignUp,
  onResetPassword,
  onSetNewPassword,
  onBack,
}: AdminLoginPageProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [twoFactorCode, setTwoFactorCode] = useState('');
  const [trustDevice, setTrustDevice] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [enrollment, setEnrollment] = useState<{ factorId: string; qrCode: string; secret: string } | null>(null);

  const isRbac = mode === 'rbac';

  const go = (next: AdminLoginView) => {
    setError(null);
    setNotice(null);
    setPassword('');
    setConfirmPassword('');
    setView(next);
  };

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  };

  const handleSignIn = (e: React.FormEvent) => {
    e.preventDefault();
    run(async () => {
      const res = await onSignIn(email, password, rememberMe);
      if (res.error) setError(res.error);
    });
  };

  const handleSignUp = (e: React.FormEvent) => {
    e.preventDefault();
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    run(async () => {
      const res = await onSignUp(email, password);
      if (res.error) {
        setError(res.error);
        return;
      }
      setPassword('');
      setConfirmPassword('');
      setView('signin');
      setNotice(
        res.needsConfirmation
          ? `Account created. We sent a confirmation link to ${email.trim()}. Open it, then sign in here.`
          : 'Account created. You can sign in now.'
      );
    });
  };

  const handleReset = (e: React.FormEvent) => {
    e.preventDefault();
    run(async () => {
      const res = await onResetPassword(email);
      if (res.error) {
        setError(res.error);
        return;
      }
      setView('signin');
      setNotice(`If ${email.trim()} has an account, a password reset link is on its way.`);
    });
  };

  const handleNewPassword = (e: React.FormEvent) => {
    e.preventDefault();
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    run(async () => {
      const res = await onSetNewPassword(password);
      if (res.error) setError(res.error);
    });
  };

  const handleStartEnroll = () => {
    if (!onStartEnroll) return;
    run(async () => {
      const res = await onStartEnroll();
      if (res.error) setError(res.error);
      else setEnrollment(res);
    });
  };

  const handleConfirmEnroll = (e: React.FormEvent) => {
    e.preventDefault();
    if (!enrollment || !onConfirmEnroll) return;
    run(async () => {
      const res = await onConfirmEnroll(enrollment.factorId, twoFactorCode);
      if (res.error) setError(res.error);
    });
  };

  const handleVerify2FA = (e: React.FormEvent) => {
    e.preventDefault();
    if (!twoFactorCode.trim()) return;
    run(async () => {
      const res = await onVerify2FA(twoFactorCode, trustDevice);
      if (res.error) setError(res.error);
    });
  };

  const passwordField = (
    value: string,
    onChange: (v: string) => void,
    placeholder: string,
    autoComplete: string
  ) => (
    <div className="relative">
      <Icon name="lock" className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
      <input
        type={showPassword ? 'text' : 'password'}
        required
        minLength={view === 'signin' ? undefined : 8}
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          setError(null);
        }}
        placeholder={placeholder}
        autoComplete={autoComplete}
        className={`${inputBase} pl-9 pr-10 font-mono`}
      />
      <button
        type="button"
        onClick={() => setShowPassword(!showPassword)}
        className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700 text-xs cursor-pointer select-none"
        aria-label={showPassword ? 'Hide password' : 'Show password'}
      >
        {showPassword ? '🙈' : '👁️'}
      </button>
    </div>
  );

  const emailField = (
    <div>
      <label className="block text-xs font-semibold text-gray-700 mb-1.5">
        {isRbac ? 'Work e-mail' : 'Username / Email'}
      </label>
      <div className="relative">
        <Icon name="person" className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type={isRbac ? 'email' : 'text'}
          required
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            setError(null);
          }}
          placeholder="you@craftyoursole.in"
          autoComplete="username"
          className={`${inputBase} pl-9 pr-4`}
        />
      </div>
    </div>
  );

  const messages = (
    <>
      {error && (
        <div className="mb-5 flex items-start gap-2 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
          <span className="mt-0.5">⚠</span>
          <span>{error}</span>
        </div>
      )}
      {notice && !error && (
        <div className="mb-5 flex items-start gap-2 p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-sm text-emerald-800">
          <span className="mt-0.5">✓</span>
          <span>{notice}</span>
        </div>
      )}
    </>
  );

  const linkBtn = 'text-xs font-semibold text-primary hover:underline cursor-pointer';

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4 font-sans">
      <SeoHead
        title="Admin Login | CraftYourSole"
        description="Restricted Administrator Operations Portal."
        canonicalPath="/admin"
        noindex
      />
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <Link to="/" className="inline-block hover:opacity-90 transition-opacity">
            <img src={craftYourSoleLogo} alt="CraftYourSole" className="h-8 sm:h-9 w-auto mx-auto" />
          </Link>
        </div>

        <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-8">
          {mode === 'checking' ? (
            <div className="py-8 text-center text-sm text-gray-500">Checking access…</div>
          ) : view === 'two_factor' ? (
            /* ──────────────── 2-FACTOR AUTHENTICATION CHALLENGE ──────────────── */
            <>
              <div className="text-center mb-5">
                <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mx-auto mb-2.5 text-xl font-bold">
                  🔐
                </div>
                <h2 className="text-lg font-bold text-gray-900">Two-Factor Authentication</h2>
                <p className="text-xs text-gray-500 mt-1">
                  {isRbac
                    ? 'Enter the 6-digit code from your authenticator app'
                    : 'Enter the 6-digit code from your authenticator app or an emergency backup key'}
                </p>
              </div>
              {messages}
              <form onSubmit={handleVerify2FA} className="space-y-4">
                <input
                  type="text"
                  required
                  autoFocus
                  maxLength={10}
                  value={twoFactorCode}
                  onChange={(e) => {
                    setTwoFactorCode(e.target.value);
                    setError(null);
                  }}
                  placeholder="000 000"
                  aria-label="Security passcode or backup code"
                  className="w-full border-2 border-gray-200 rounded-xl py-3 px-4 text-center text-xl tracking-widest font-mono font-bold text-gray-900 placeholder-gray-300 focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary transition"
                />
                {isRbac ? (
                  <p className="text-[11px] text-gray-500 text-center">
                    Lost your phone? Ask a Super Admin to reset your 2FA, then set it up again.
                  </p>
                ) : (
                  <label className="flex items-center gap-2 cursor-pointer select-none text-xs text-gray-600">
                    <input
                      type="checkbox"
                      checked={trustDevice}
                      onChange={(e) => setTrustDevice(e.target.checked)}
                      className="w-4 h-4 rounded accent-primary cursor-pointer"
                    />
                    <span>Trust this device for 30 days</span>
                  </label>
                )}
                <button type="submit" disabled={busy} className={primaryBtn}>
                  Verify &amp; Enter Portal →
                </button>
                <div className="text-center pt-2">
                  <button type="button" onClick={() => go('signin')} className="text-xs text-gray-500 hover:text-gray-800 transition cursor-pointer">
                    ← Back to sign-in
                  </button>
                </div>
              </form>
            </>
          ) : view === 'enroll_2fa' && isRbac ? (
            /* ──────────────── REQUIRED 2FA SETUP ──────────────── */
            <>
              <div className="text-center mb-5">
                <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mx-auto mb-2.5 text-xl font-bold">
                  📱
                </div>
                <h2 className="text-lg font-bold text-gray-900">Set up two-factor sign-in</h2>
                <p className="text-xs text-gray-500 mt-1">
                  Your store requires 2FA for every admin. You'll need an authenticator app such as Google
                  Authenticator, Microsoft Authenticator or Authy.
                </p>
              </div>
              {messages}
              {!enrollment ? (
                <button type="button" disabled={busy} onClick={handleStartEnroll} className={primaryBtn}>
                  {busy ? 'Preparing…' : 'Show my QR code'}
                </button>
              ) : (
                <form onSubmit={handleConfirmEnroll} className="space-y-4">
                  <ol className="text-xs text-gray-600 space-y-1 list-decimal pl-4">
                    <li>Open your authenticator app and scan this code.</li>
                    <li>Type the 6-digit code it shows below.</li>
                  </ol>
                  <img src={enrollment.qrCode} alt="2FA QR code" className="w-44 h-44 mx-auto border border-gray-200 rounded-xl p-2 bg-white" />
                  <p className="text-[11px] text-gray-500 text-center break-all">
                    Can't scan? Enter this key: <span className="font-mono font-semibold text-gray-800">{enrollment.secret}</span>
                  </p>
                  <input
                    type="text"
                    inputMode="numeric"
                    required
                    autoFocus
                    maxLength={7}
                    value={twoFactorCode}
                    onChange={(e) => {
                      setTwoFactorCode(e.target.value);
                      setError(null);
                    }}
                    placeholder="000000"
                    aria-label="6-digit code"
                    className="w-full border-2 border-gray-200 rounded-xl py-3 px-4 text-center text-xl tracking-widest font-mono font-bold text-gray-900 placeholder-gray-300 focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary transition"
                  />
                  <button type="submit" disabled={busy} className={primaryBtn}>
                    {busy ? 'Checking…' : 'Turn on 2FA & continue →'}
                  </button>
                </form>
              )}
              <div className="text-center pt-4">
                <button type="button" onClick={() => go('signin')} className="text-xs text-gray-500 hover:text-gray-800 transition cursor-pointer">
                  ← Back to sign-in
                </button>
              </div>
            </>
          ) : view === 'signup' && isRbac ? (
            /* ──────────────── FIRST-TIME ACCOUNT SETUP ──────────────── */
            <>
              <h2 className="text-lg font-bold text-gray-900 mb-1">Set up your admin account</h2>
              <p className="text-sm text-gray-500 mb-6">
                Use the e-mail a Super Admin invited. We'll send a link to confirm it.
              </p>
              {messages}
              <form onSubmit={handleSignUp} className="space-y-4">
                {emailField}
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1.5">Choose a password</label>
                  {passwordField(password, setPassword, 'At least 8 characters', 'new-password')}
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1.5">Confirm password</label>
                  {passwordField(confirmPassword, setConfirmPassword, 'Repeat password', 'new-password')}
                </div>
                <button type="submit" disabled={busy} className={primaryBtn}>
                  {busy ? 'Creating…' : 'Create account'}
                </button>
              </form>
              <p className="text-center mt-5 text-xs text-gray-500">
                Already set up?{' '}
                <button type="button" onClick={() => go('signin')} className={linkBtn}>
                  Sign in
                </button>
              </p>
            </>
          ) : view === 'reset' && isRbac ? (
            /* ──────────────── FORGOT PASSWORD ──────────────── */
            <>
              <h2 className="text-lg font-bold text-gray-900 mb-1">Reset password</h2>
              <p className="text-sm text-gray-500 mb-6">We'll e-mail you a link to choose a new password.</p>
              {messages}
              <form onSubmit={handleReset} className="space-y-4">
                {emailField}
                <button type="submit" disabled={busy} className={primaryBtn}>
                  {busy ? 'Sending…' : 'Send reset link'}
                </button>
              </form>
              <p className="text-center mt-5">
                <button type="button" onClick={() => go('signin')} className={linkBtn}>
                  ← Back to sign-in
                </button>
              </p>
            </>
          ) : view === 'new_password' && isRbac ? (
            /* ──────────────── CHOOSE NEW PASSWORD (from reset link) ──────────────── */
            <>
              <h2 className="text-lg font-bold text-gray-900 mb-1">Choose a new password</h2>
              <p className="text-sm text-gray-500 mb-6">You'll be signed in once it's saved.</p>
              {messages}
              <form onSubmit={handleNewPassword} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1.5">New password</label>
                  {passwordField(password, setPassword, 'At least 8 characters', 'new-password')}
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1.5">Confirm password</label>
                  {passwordField(confirmPassword, setConfirmPassword, 'Repeat password', 'new-password')}
                </div>
                <button type="submit" disabled={busy} className={primaryBtn}>
                  {busy ? 'Saving…' : 'Save password'}
                </button>
              </form>
            </>
          ) : (
            /* ──────────────── SIGN IN ──────────────── */
            <>
              <h2 className="text-lg font-bold text-gray-900 mb-1">Sign in</h2>
              <p className="text-sm text-gray-500 mb-6">
                {isRbac ? 'Sign in with your own admin account' : 'Enter your administrator credentials'}
              </p>
              {messages}
              <form onSubmit={handleSignIn} className="space-y-4">
                {emailField}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-semibold text-gray-700">Password</label>
                    {isRbac && (
                      <button type="button" onClick={() => go('reset')} className="text-[11px] text-gray-500 hover:text-primary cursor-pointer">
                        Forgot password?
                      </button>
                    )}
                  </div>
                  {passwordField(password, setPassword, 'Enter password', 'current-password')}
                </div>
                {!isRbac && (
                  <label className="flex items-center gap-2 cursor-pointer select-none text-sm text-gray-600">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="w-4 h-4 rounded accent-primary cursor-pointer"
                    />
                    Keep me signed in
                  </label>
                )}
                <button type="submit" disabled={busy} className={`${primaryBtn} mt-1`}>
                  {busy ? 'Signing in…' : 'Continue →'}
                </button>
              </form>
              {isRbac && (
                <p className="text-center mt-5 text-xs text-gray-500">
                  Invited to the team?{' '}
                  <button type="button" onClick={() => go('signup')} className={linkBtn}>
                    Set up your account
                  </button>
                </p>
              )}
            </>
          )}
        </div>

        <button
          onClick={onBack}
          className="mt-5 mx-auto flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-900 transition-colors cursor-pointer"
        >
          <Icon name="arrow_left" className="w-4 h-4" />
          Back to Storefront
        </button>
      </div>
    </div>
  );
}
