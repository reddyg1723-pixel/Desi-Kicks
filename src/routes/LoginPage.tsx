import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { usePageHeroSlides } from '../context/HeroContext';
import { SeoHead } from '../components/SeoHead';
import { Icon, type IconName } from '../components/ui/Icon';
import craftYourSoleLogo from '../assets/craftyoursole_logo.svg';

/** Only allow in-app paths ("/cart"), never "//other-site.com" or full URLs. */
function safeRedirect(raw: string | null): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//')) return '/profile';
  return raw;
}

/** Turn Firebase error codes into short, human messages. `null` = stay silent. */
function friendlyAuthError(err: unknown): string | null {
  const code = (err as { code?: string } | null)?.code ?? '';
  if (import.meta.env.DEV) {
    const e = err as { message?: string; customData?: unknown } | null;
    console.warn('[Auth] sign-in failed:', code, '|', e?.message, e?.customData ?? '');
  }
  switch (code) {
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
    case 'auth/user-cancelled':
      return null; // The shopper closed the window — not an error.
    case 'auth/popup-blocked':
      return 'Your browser blocked the sign-in window. Allow pop-ups for this site and try again.';
    case 'auth/network-request-failed':
      return 'No internet connection. Check your network and try again.';
    case 'auth/too-many-requests':
    case 'auth/quota-exceeded':
      return 'Too many attempts. Please wait a few minutes and try again.';
    case 'auth/invalid-phone-number':
      return 'That mobile number doesn’t look right. Please check it.';
    case 'auth/invalid-verification-code':
      return 'That code isn’t right. Please check the SMS and try again.';
    case 'auth/code-expired':
    case 'auth/missing-verification-id':
      return 'This code has expired. Tap “Resend code” to get a new one.';
    case 'auth/captcha-check-failed':
      return 'We couldn’t verify this request. Please refresh the page and try again.';
    case 'auth/operation-not-allowed':
      return 'Phone sign-in isn’t available right now. Please use Google or continue as guest.';
    default:
      return 'We couldn’t sign you in. Please try again.';
  }
}

const RESEND_SECONDS = 30;
const RECAPTCHA_CONTAINER_ID = 'phone-signin-recaptcha';

const PERKS: { icon: IconName; label: string }[] = [
  { icon: 'package', label: 'Track your orders' },
  { icon: 'map_pin', label: 'Faster checkout' },
  { icon: 'favorite', label: 'Save your favourites' },
];

function GoogleMark() {
  return (
    <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
    </svg>
  );
}

export function LoginPage() {
  const loginBanner = usePageHeroSlides('login')[0];
  const navigate = useNavigate();
  const location = useLocation();
  const { currentUser, loading, isFirebaseConfigured, signInWithGoogle, sendPhoneCode, verifyPhoneCode } =
    useAuth();
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Phone sign-in
  const [phoneStep, setPhoneStep] = useState<'number' | 'code'>('number');
  const [mobile, setMobile] = useState('');
  const [code, setCode] = useState('');
  const [isSendingCode, setIsSendingCode] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [resendIn, setResendIn] = useState(0);

  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendIn]);

  const redirectTo = safeRedirect(new URLSearchParams(location.search).get('redirect'));
  const cameFromCheckout = redirectTo.startsWith('/cart');

  if (currentUser) {
    return <Navigate to={redirectTo} replace />;
  }

  const handleGoogleSignIn = async () => {
    try {
      setIsSigningIn(true);
      setAuthError(null);
      await signInWithGoogle();
      navigate(redirectTo, { replace: true });
    } catch (err: unknown) {
      setAuthError(friendlyAuthError(err));
    } finally {
      setIsSigningIn(false);
    }
  };

  const isValidMobile = /^[6-9]\d{9}$/.test(mobile);
  const formattedMobile = `+91 ${mobile.slice(0, 5)} ${mobile.slice(5)}`;

  const handleSendCode = async () => {
    if (!isValidMobile || isSendingCode) return;
    try {
      setIsSendingCode(true);
      setAuthError(null);
      await sendPhoneCode(mobile, RECAPTCHA_CONTAINER_ID);
      setCode('');
      setPhoneStep('code');
      setResendIn(RESEND_SECONDS);
    } catch (err: unknown) {
      setAuthError(friendlyAuthError(err));
    } finally {
      setIsSendingCode(false);
    }
  };

  const handleVerifyCode = async (value = code) => {
    if (value.length !== 6 || isVerifying) return;
    try {
      setIsVerifying(true);
      setAuthError(null);
      await verifyPhoneCode(value);
      navigate(redirectTo, { replace: true });
    } catch (err: unknown) {
      setAuthError(friendlyAuthError(err));
      setCode('');
    } finally {
      setIsVerifying(false);
    }
  };

  const spinner = (
    <span className="h-5 w-5 animate-spin rounded-full border-2 border-white/30 border-t-white" />
  );

  return (
    <div className="bg-white">
      <SeoHead
        title="Sign In | CraftYourSole"
        description="Sign in to CraftYourSole to track your orders and check out faster."
        canonicalPath="/login"
        noindex
      />

      <div className="mx-auto grid min-h-[calc(100vh-4rem)] max-w-6xl lg:grid-cols-2 lg:gap-12 lg:px-8 lg:py-10">
        {/* ---------- Image panel ---------- */}
        <div className="relative h-44 overflow-hidden sm:h-56 lg:h-auto lg:rounded-3xl">
          <picture className="block h-full w-full">
            {loginBanner.mobileImgWebp && (
              <source media="(max-width: 1023px)" srcSet={loginBanner.mobileImgWebp} type="image/webp" />
            )}
            {loginBanner.mobileImg && <source media="(max-width: 1023px)" srcSet={loginBanner.mobileImg} />}
            {loginBanner.imgWebp && <source srcSet={loginBanner.imgWebp} type="image/webp" />}
            <img
              src={loginBanner.img}
              alt={loginBanner.title ? '' : loginBanner.alt}
              fetchPriority="high"
              className="h-full w-full object-cover"
            />
          </picture>
          {(loginBanner.title || loginBanner.subtitle) && (
            <>
              <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-black/10 to-transparent" />
              <div className="absolute bottom-5 left-5 right-5 text-white lg:bottom-8 lg:left-8">
                {loginBanner.title && (
                  <p className="text-lg font-semibold sm:text-xl lg:text-2xl">{loginBanner.title}</p>
                )}
                {loginBanner.subtitle && (
                  <p className="mt-1 text-sm text-white/85 lg:text-base">{loginBanner.subtitle}</p>
                )}
              </div>
            </>
          )}
        </div>

        {/* ---------- Sign-in panel ---------- */}
        <div className="flex items-center justify-center px-5 py-10 sm:px-8 lg:px-0">
          <div className="w-full max-w-sm">
            <Link to="/" className="inline-block transition-opacity hover:opacity-80">
              <img src={craftYourSoleLogo} alt="CraftYourSole home" className="h-7 w-auto" />
            </Link>

            <h1 className="mt-8 text-3xl font-bold tracking-tight text-gray-900">
              {cameFromCheckout ? 'Sign in to check out' : 'Welcome'}
            </h1>
            <p className="mt-2 text-sm text-gray-500">
              {cameFromCheckout
                ? 'We’ll fill in your details so checkout takes seconds.'
                : 'Sign in or create an account with your mobile number.'}
            </p>

            {loading ? (
              <div className="mt-8 flex h-12 items-center justify-center" role="status" aria-label="Checking sign-in">
                <span className="h-5 w-5 animate-spin rounded-full border-2 border-gray-200 border-t-gray-900" />
              </div>
            ) : phoneStep === 'number' ? (
              <>
                {/* ---------- Phone: enter number ---------- */}
                <form
                  className="mt-8"
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleSendCode();
                  }}
                >
                  <label htmlFor="login-mobile" className="mb-1.5 block text-xs font-medium text-gray-700">
                    Mobile number
                  </label>
                  <div className="relative">
                    <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-gray-500">
                      +91
                    </span>
                    <input
                      id="login-mobile"
                      type="tel"
                      inputMode="numeric"
                      autoComplete="tel-national"
                      maxLength={10}
                      placeholder="10-digit number"
                      value={mobile}
                      disabled={!isFirebaseConfigured}
                      onChange={(e) => {
                        setMobile(e.target.value.replace(/\D/g, ''));
                        setAuthError(null);
                      }}
                      className="h-12 w-full rounded-xl border border-gray-300 bg-white pl-12 pr-3.5 text-base tracking-wide text-gray-900 placeholder:text-sm placeholder:tracking-normal placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-gray-900 disabled:bg-gray-50"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={!isValidMobile || isSendingCode || !isFirebaseConfigured}
                    className="mt-3 flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-gray-900 text-sm font-semibold text-white transition-colors hover:bg-black disabled:cursor-not-allowed disabled:bg-gray-300"
                  >
                    {isSendingCode ? spinner : null}
                    {isSendingCode ? 'Sending code…' : 'Get code'}
                  </button>
                </form>

                <div className="my-5 flex items-center gap-3 text-xs text-gray-400">
                  <span className="h-px flex-1 bg-gray-200" />
                  or
                  <span className="h-px flex-1 bg-gray-200" />
                </div>

                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  disabled={isSigningIn || !isFirebaseConfigured}
                  className="flex h-12 w-full cursor-pointer items-center justify-center gap-3 rounded-xl border border-gray-300 bg-white text-sm font-semibold text-gray-900 transition-colors hover:border-gray-900 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isSigningIn ? (
                    <span className="h-5 w-5 animate-spin rounded-full border-2 border-gray-200 border-t-gray-900" />
                  ) : (
                    <GoogleMark />
                  )}
                  {isSigningIn ? 'Signing in…' : 'Continue with Google'}
                </button>
              </>
            ) : (
              /* ---------- Phone: enter code ---------- */
              <form
                className="mt-8"
                onSubmit={(e) => {
                  e.preventDefault();
                  handleVerifyCode();
                }}
              >
                <p className="text-sm text-gray-600">
                  Enter the 6-digit code sent to{' '}
                  <span className="font-semibold text-gray-900">{formattedMobile}</span>{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setPhoneStep('number');
                      setAuthError(null);
                    }}
                    className="cursor-pointer font-medium text-gray-900 underline underline-offset-2"
                  >
                    Change
                  </button>
                </p>
                <label htmlFor="login-otp" className="sr-only">6-digit code</label>
                <input
                  id="login-otp"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  autoFocus
                  placeholder="••••••"
                  value={code}
                  onChange={(e) => {
                    const value = e.target.value.replace(/\D/g, '').slice(0, 6);
                    setCode(value);
                    setAuthError(null);
                    if (value.length === 6) handleVerifyCode(value); // auto-submit (also works with SMS autofill)
                  }}
                  className="mt-4 h-14 w-full rounded-xl border border-gray-300 bg-white text-center font-mono text-2xl tracking-[0.6em] text-gray-900 placeholder:text-gray-300 focus:outline-none focus:ring-2 focus:ring-gray-900"
                />
                <button
                  type="submit"
                  disabled={code.length !== 6 || isVerifying}
                  className="mt-3 flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-gray-900 text-sm font-semibold text-white transition-colors hover:bg-black disabled:cursor-not-allowed disabled:bg-gray-300"
                >
                  {isVerifying ? spinner : null}
                  {isVerifying ? 'Verifying…' : 'Verify & continue'}
                </button>
                <p className="mt-4 text-center text-xs text-gray-500">
                  {resendIn > 0 ? (
                    <>Didn’t get it? Resend in {resendIn}s</>
                  ) : (
                    <button
                      type="button"
                      onClick={handleSendCode}
                      disabled={isSendingCode}
                      className="cursor-pointer font-medium text-gray-900 underline underline-offset-2 disabled:opacity-50"
                    >
                      {isSendingCode ? 'Sending…' : 'Resend code'}
                    </button>
                  )}
                </p>
              </form>
            )}

            {!isFirebaseConfigured && !loading && (
              <p className="mt-3 text-xs text-gray-500">
                Sign-in is temporarily unavailable. You can still shop and check out as a guest.
              </p>
            )}
            {authError && (
              <p role="alert" className="mt-3 rounded-xl bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
                {authError}
              </p>
            )}

            {/* Invisible reCAPTCHA required by Firebase phone auth — must stay mounted */}
            <div id={RECAPTCHA_CONTAINER_ID} />

            {phoneStep === 'number' && (
              <ul className="mt-6 flex flex-wrap gap-x-4 gap-y-2 text-xs text-gray-600">
                {PERKS.map((perk) => (
                  <li key={perk.label} className="flex items-center gap-1.5">
                    <Icon name={perk.icon} className="h-3.5 w-3.5 text-gray-400" />
                    {perk.label}
                  </li>
                ))}
              </ul>
            )}

            <Link
              to={cameFromCheckout ? redirectTo : '/collections'}
              className="mt-8 block text-center text-sm font-medium text-gray-600 underline-offset-4 hover:text-gray-900 hover:underline"
            >
              {cameFromCheckout ? 'Check out as guest' : 'Continue as guest'}
            </Link>

            <p className="mt-8 text-[11px] leading-relaxed text-gray-400">
              By continuing, you agree to our{' '}
              <Link to="/terms" className="underline hover:text-gray-600">Terms</Link> and{' '}
              <Link to="/privacy-policy" className="underline hover:text-gray-600">Privacy Policy</Link>.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
