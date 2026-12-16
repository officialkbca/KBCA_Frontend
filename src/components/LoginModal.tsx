import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useGoogleLogin } from '@react-oauth/google';
import useScrollReveal from '../hooks/useScrollReveal';
import './LoginModal.css';

type View = 'login' | 'register' | 'otp' | 'forgot' | 'forgot-sent' | 'reset';

interface LoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialView?: View;
  resetToken?: string;
  googleClientId?: string;
}


/* Reusable inline link-style button */
function LinkButton({
  onClick,
  children,
}: {
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        background: 'none',
        border: 'none',
        color: 'var(--gold)',
        cursor: 'pointer',
        fontFamily: 'inherit',
        fontSize: '0.85rem',
        letterSpacing: '0.05em',
        borderBottom: '1px solid var(--gold-dim)',
        paddingBottom: '4px',
        transition: 'all 0.3s',
      }}
      onMouseEnter={(e) => {
        (e.currentTarget as HTMLButtonElement).style.color = 'var(--cream)';
        (e.currentTarget as HTMLButtonElement).style.borderBottomColor = 'var(--gold)';
      }}
      onMouseLeave={(e) => {
        (e.currentTarget as HTMLButtonElement).style.color = 'var(--gold)';
        (e.currentTarget as HTMLButtonElement).style.borderBottomColor = 'var(--gold-dim)';
      }}
    >
      {children}
    </button>
  );
}

/* Section label divider shared across all views */
function SectionDivider({ label }: { label: string }) {
  return (
    <div className="section-label" style={{ justifyContent: 'center', marginBottom: '24px' }}>
      <span style={{ width: '40px', height: '1px', background: 'var(--gold-dim)' }} />
      {label}
      <span style={{ width: '40px', height: '1px', background: 'var(--gold-dim)' }} />
    </div>
  );
}

function SubmitBtn({ label, isLoading }: { label: string, isLoading: boolean }) {
  return (
    <button
      type="submit"
      className="btn-primary"
      disabled={isLoading}
      style={{ marginTop: '32px', width: '100%', opacity: isLoading ? 0.7 : 1 }}
    >
      {isLoading ? 'Please wait…' : label}
    </button>
  );
}

export default function LoginModal({
  isOpen,
  onClose,
  initialView = 'login',
  resetToken = '',
  googleClientId = '',
}: LoginModalProps) {
  const { refs, isVisible } = useScrollReveal(5);

  const [view, setView] = useState<View>(initialView);
  const [registrationEmail, setRegistrationEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  // When navigating to the login/register view mid-session (from forgot, reset, otp, etc.)
  // the IntersectionObserver won't re-fire for already-mounted elements, so we bypass
  // scroll-reveal animations to keep everything visible.
  const [bypassAnimation, setBypassAnimation] = useState(false);

  // Helper: navigate to login with animation bypass
  const goToLogin = () => {
    setBypassAnimation(true);
    setView('login');
    clearMessages();
  };

  // If the modal was opened with a reset token, the login/register elements
  // aren't mounted initially, so useScrollReveal won't observe them. We bypass the animation.
  // Also bypass when transitioning back to login mid-session.
  const bypassReveal = !!resetToken || bypassAnimation;

  // When the modal opens with a reset token, jump straight to the reset view
  useEffect(() => {
    if (isOpen && resetToken) {
      setView('reset');
      setError(null);
      setSuccess(null);
    }
  }, [isOpen, resetToken]);

  // When modal opens fresh (no reset token), start at the initialView and clear bypassAnimation
  useEffect(() => {
    if (isOpen && !resetToken) {
      setView(initialView);
      setError(null);
      setSuccess(null);
      setBypassAnimation(false);
    }
  }, [isOpen, initialView]);

  const apiUrl = import.meta.env.VITE_API_URL?.trim().replace(/\/$/, '') || '';

  const clearMessages = () => { setError(null); setSuccess(null); };

  /* ─── GOOGLE LOGIN ──────────────────────────────────────────────── */
  const googleLogin = useGoogleLogin({
    flow: 'implicit',
    onSuccess: async (tokenResponse) => {
      clearMessages();
      setIsLoading(true);
      try {
        // Exchange the Google access token for user info, then send to backend
        const userInfoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
          headers: { Authorization: `Bearer ${tokenResponse.access_token}` },
        });
        if (!userInfoRes.ok) throw new Error('Failed to fetch Google profile.');
        const userInfo = await userInfoRes.json();

        // Build a credential-like object the backend expects: send sub + email as a signed payload
        // We use the access token to get a Google ID token via the tokeninfo endpoint
        const tokenInfoRes = await fetch(
          `https://oauth2.googleapis.com/tokeninfo?access_token=${tokenResponse.access_token}`
        );
        if (!tokenInfoRes.ok) throw new Error('Failed to validate Google token.');
        const tokenInfo = await tokenInfoRes.json();

        // Send the access_token to our backend — backend will use google-auth to verify
        // We pass user info directly since implicit flow doesn't return an id_token
        const response = await fetch(`${apiUrl}/auth/google`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            credential: tokenResponse.access_token,
            email: userInfo.email ? userInfo.email.trim().toLowerCase() : '',
            name: userInfo.name,
            sub: tokenInfo.sub,
            picture: userInfo.picture || '',
          }),
        });
        const contentType = response.headers.get('content-type') || '';
        if (!response.ok) {
          const payload = contentType.includes('application/json')
            ? await response.json()
            : { detail: await response.text() };
          throw new Error(payload.detail || 'Google login failed');
        }
        const data = contentType.includes('application/json') ? await response.json() : null;
        if (!data?.access_token || !data?.refresh_token) {
          throw new Error('Google login response was invalid. Please try again.');
        }
        localStorage.setItem('access_token', data.access_token);
        localStorage.setItem('refresh_token', data.refresh_token);
        if (userInfo.picture) {
          localStorage.setItem('user_picture', userInfo.picture);
        }
        setSuccess('Signed in with Google!');
        setTimeout(() => onClose(), 1500);
      } catch (err: any) {
        setError(err.message);
      } finally {
        setIsLoading(false);
      }
    },
    onError: () => {
      setError('Google sign-in was cancelled or failed. Please try again.');
    },
  });

  // Auto-clear messages after 2 seconds (unless it's the special register nudge)
  useEffect(() => {
    if (error === 'Email not verified. Please register to get an OTP.') return;

    let timer: ReturnType<typeof setTimeout>;
    if (error || success) {
      timer = setTimeout(() => {
        clearMessages();
      }, 2000);
    }
    return () => clearTimeout(timer);
  }, [error, success]);

  /* ─── LOGIN ─────────────────────────────────────────────────────── */
  const handleLogin = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    clearMessages();
    setIsLoading(true);
    const formData = new FormData(e.currentTarget);
    const rawEmail = formData.get('email') as string;
    const cleanEmail = rawEmail ? rawEmail.trim().toLowerCase() : '';
    try {
      const response = await fetch(`${apiUrl}/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          username: cleanEmail,
          password: formData.get('password') as string,
        }),
      });
      const contentType = response.headers.get('content-type') || '';
      if (!response.ok) {
        const payload = contentType.includes('application/json') ? await response.json() : { detail: await response.text() };
        throw new Error(payload.detail || payload.message || 'Login failed');
      }
      const data = contentType.includes('application/json') ? await response.json() : null;
      if (!data?.access_token || !data?.refresh_token) {
        throw new Error('Login response was invalid. Please try again.');
      }
      localStorage.setItem('access_token', data.access_token);
      localStorage.setItem('refresh_token', data.refresh_token);
      setSuccess('Successfully logged in!');
      setTimeout(() => onClose(), 1500);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  /* ─── REGISTER ───────────────────────────────────────────────────── */
  const handleRegister = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    clearMessages();
    setIsLoading(true);
    const formData = new FormData(e.currentTarget);
    const rawEmail = formData.get('email') as string;
    const email = rawEmail ? rawEmail.trim().toLowerCase() : '';
    try {
      const response = await fetch(`${apiUrl}/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          password: formData.get('password') as string,
          full_name: formData.get('name') as string,
          phone: formData.get('phone') || null,
          address: formData.get('address') || null,
        }),
      });
      if (!response.ok) {
        const contentType = response.headers.get('content-type') || '';
        const payload = contentType.includes('application/json') ? await response.json() : { detail: await response.text() };
        throw new Error(payload.detail || payload.message || 'Registration failed');
      }
      setSuccess('OTP sent to your email. Please verify.');
      setRegistrationEmail(email);
      setView('otp');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  /* ─── OTP ────────────────────────────────────────────────────────── */
  const handleOtp = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    clearMessages();
    setIsLoading(true);
    const otp = (new FormData(e.currentTarget).get('otp') as string);
    const cleanEmail = registrationEmail ? registrationEmail.trim().toLowerCase() : '';
    try {
      const response = await fetch(`${apiUrl}/verify-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail, otp }),
      });
      const contentType = response.headers.get('content-type') || '';
      if (!response.ok) {
        const payload = contentType.includes('application/json') ? await response.json() : { detail: await response.text() };
        throw new Error(payload.detail || payload.message || 'OTP verification failed');
      }
      const data = contentType.includes('application/json') ? await response.json() : null;
      if (!data?.access_token || !data?.refresh_token) {
        throw new Error('Verification response was invalid. Please try again.');
      }
      localStorage.setItem('access_token', data.access_token);
      localStorage.setItem('refresh_token', data.refresh_token);
      setSuccess('Verification successful! Logging you in…');
      setTimeout(() => { setBypassAnimation(true); setView('login'); onClose(); }, 1500);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  /* ─── FORGOT PASSWORD ────────────────────────────────────────────── */
  const handleForgotPassword = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    clearMessages();
    setIsLoading(true);
    const rawEmail = new FormData(e.currentTarget).get('email') as string;
    const email = rawEmail ? rawEmail.trim().toLowerCase() : '';
    try {
      const response = await fetch(`${apiUrl}/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      if (!response.ok) {
        const contentType = response.headers.get('content-type') || '';
        const payload = contentType.includes('application/json') ? await response.json() : { detail: await response.text() };
        throw new Error(payload.detail || payload.message || 'Request failed. Please try again.');
      }
      setView('forgot-sent');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  /* ─── RESET PASSWORD ─────────────────────────────────────────────── */
  const handleResetPassword = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    clearMessages();
    setIsLoading(true);
    const formData = new FormData(e.currentTarget);
    const tokenValue = formData.get('token') as string || resetToken;
    const newPassword = formData.get('new_password') as string;
    const confirmPassword = formData.get('confirm_password') as string;

    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      setIsLoading(false);
      return;
    }

    if (!tokenValue) {
      setError('Please enter the reset token from your email.');
      setIsLoading(false);
      return;
    }

    try {
      const response = await fetch(`${apiUrl}/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: tokenValue, new_password: newPassword }),
      });
      if (!response.ok) {
        const contentType = response.headers.get('content-type') || '';
        const payload = contentType.includes('application/json') ? await response.json() : { detail: await response.text() };
        throw new Error(payload.detail || payload.message || 'Reset failed. The token may be invalid or expired.');
      }
      setSuccess('Password updated! Redirecting to login…');
      setTimeout(() => {
        window.history.replaceState({}, document.title, window.location.pathname);
        goToLogin();
      }, 2000);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  /* ─── SHARED FEEDBACK ────────────────────────────────────────────── */
  const renderMessages = () => {
    if (!error && !success) return null;

    const isRegisterNudge = error === 'Email not verified. Please register to get an OTP.';
    const isDuplicateEmail = error === 'An account with this email already exists. Please log in instead.';

    return (
      <div style={{
        position: 'fixed',
        top: 'max(16px, env(safe-area-inset-top, 0px))',
        right: 'max(16px, env(safe-area-inset-right, 0px))',
        zIndex: 40001,
        minWidth: '280px',
        maxWidth: 'min(360px, calc(100vw - 32px))',
        padding: '16px 24px',
        borderRadius: '8px',
        background: 'var(--bg-dark, #13001F)',
        border: `1px solid ${error ? 'var(--red-bindi)' : 'var(--gold)'}`,
        boxShadow: '0 8px 32px rgba(0,0,0,0.6)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: '12px',
        animation: 'toastFadeIn 0.3s ease-out forwards',
        pointerEvents: 'auto',
        willChange: 'transform',
      }}>
        <style>{`
          @keyframes toastFadeIn {
            from { opacity: 0; transform: translateX(20px); }
            to { opacity: 1; transform: translateX(0); }
          }
        `}</style>
        <div style={{
          color: error ? 'var(--red-bindi)' : 'var(--gold)',
          textAlign: 'center',
          fontSize: '0.9rem',
          fontWeight: 500,
          lineHeight: '1.5',
        }}>
          {error || success}
        </div>

        {isRegisterNudge && (
          <button
            type="button"
            onClick={() => { clearMessages(); setView('register'); }}
            className="btn-ghost"
            style={{ fontSize: '0.75rem', padding: '8px 20px', borderColor: 'var(--gold-dim)', color: 'var(--cream)' }}
          >
            Switch to Register
          </button>
        )}

        {isDuplicateEmail && (
          <button
            type="button"
            onClick={() => { clearMessages(); goToLogin(); }}
            className="btn-ghost"
            style={{ fontSize: '0.75rem', padding: '8px 20px', borderColor: 'var(--gold-dim)', color: 'var(--cream)' }}
          >
            Switch to Login
          </button>
        )}
      </div>
    );
  };

  /* ─── RENDER ─────────────────────────────────────────────────────── */
  return (
    <section className={`become-member ${isOpen ? 'open' : ''}`}>
      <div className="become-member-content">
        <button className="close-btn" onClick={onClose} aria-label="Close form">
        </button>

        <div className="become-member-inner">

          {createPortal(renderMessages(), document.body)}

          {/* ── OTP ── */}
          {view === 'otp' && (
            <>
              <SectionDivider label="যাচাই · Verify" />
              <h2 className="reveal visible" style={{ transform: 'none', opacity: 1 }}>
                Enter OTP<br /><em>Code.</em>
              </h2>
              <p className="reveal visible" style={{ transform: 'none', opacity: 1 }}>
                We've sent a 6-digit code to <strong style={{ color: 'var(--gold)' }}>{registrationEmail}</strong>.
              </p>
              <form onSubmit={handleOtp} className="membership-form reveal visible" style={{ transform: 'none', opacity: 1 }}>
                <div className="form-group">
                  <label htmlFor="otp">Verification Code *</label>
                  <input
                    type="text"
                    id="otp"
                    name="otp"
                    required
                    placeholder="123456"
                    maxLength={6}
                    style={{ textAlign: 'center', letterSpacing: '4px', fontSize: '1.2rem' }}
                  />
                </div>
                <SubmitBtn label="Verify & Login" isLoading={isLoading} />
              </form>
              <div className="form-note reveal visible" style={{ marginTop: '24px', textAlign: 'center', transform: 'none', opacity: 1 }}>
                <LinkButton onClick={() => { setView('register'); clearMessages(); }}>
                  Back to Registration
                </LinkButton>
              </div>
            </>
          )}

          {/* ── FORGOT PASSWORD — email entry ── */}
          {view === 'forgot' && (
            <>
              <SectionDivider label="পুনরুদ্ধার · Recover" />
              <h2 className="reveal visible" style={{ transform: 'none', opacity: 1 }}>
                Forgot Your<br /><em>Password?</em>
              </h2>
              <p className="reveal visible" style={{ transform: 'none', opacity: 1, marginBottom: '8px' }}>
                Enter your registered email address and we'll send you a secure reset link, valid for 15 minutes.
              </p>
              <form onSubmit={handleForgotPassword} className="membership-form reveal visible" style={{ transform: 'none', opacity: 1 }}>
                <div className="form-group">
                  <label htmlFor="forgot-email">Email *</label>
                  <input
                    type="email"
                    id="forgot-email"
                    name="email"
                    required
                    placeholder="your@email.com"
                    autoComplete="email"
                  />
                </div>
                <SubmitBtn label="Send Reset Link" isLoading={isLoading} />
              </form>
              <div className="form-note reveal visible" style={{ marginTop: '24px', textAlign: 'center', transform: 'none', opacity: 1 }}>
                <LinkButton onClick={goToLogin}>
                  Back to Login
                </LinkButton>
              </div>
            </>
          )}

          {/* ── FORGOT PASSWORD — check email confirmation ── */}
          {view === 'forgot-sent' && (
            <>
              <SectionDivider label="পরীক্ষা করুন · Check Email" />
              {/* Envelope icon */}
              <div style={{
                width: '64px', height: '64px',
                border: '1px solid var(--border-strong)',
                borderRadius: '50%',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: '1.6rem',
                margin: '0 auto 28px',
                background: 'rgba(201,168,76,0.06)',
              }}>
                ✉
              </div>
              <h2 className="reveal visible" style={{ transform: 'none', opacity: 1 }}>
                Check Your<br /><em>Inbox.</em>
              </h2>
              <p className="reveal visible" style={{ transform: 'none', opacity: 1, marginBottom: '8px' }}>
                If your email is registered with KBCA, you'll receive a password reset link shortly.
                The link expires in <strong style={{ color: 'var(--gold)' }}>15 minutes</strong>.
              </p>
              <p className="reveal visible" style={{ transform: 'none', opacity: 1 }}>
                Don't see it? Check your spam or promotions folder.
              </p>
              <div style={{ marginTop: '40px', textAlign: 'center' }}>
                <LinkButton onClick={() => { setView('forgot'); clearMessages(); }}>
                  Try a different email
                </LinkButton>
                <span style={{ color: 'var(--muted)', margin: '0 16px', fontSize: '0.8rem' }}>or</span>
                <LinkButton onClick={goToLogin}>
                  Back to Login
                </LinkButton>
              </div>
            </>
          )}

          {/* ── RESET PASSWORD — set new password ── */}
          {view === 'reset' && (
            <>
              <SectionDivider label="পুনর্নির্ধারণ · Reset" />
              <h2 className="reveal visible" style={{ transform: 'none', opacity: 1 }}>
                Set New<br /><em>Password.</em>
              </h2>
              <p className="reveal visible" style={{ transform: 'none', opacity: 1, marginBottom: '8px' }}>
                Choose a strong new password for your KBCA account.
              </p>
              <form onSubmit={handleResetPassword} className="membership-form reveal visible" style={{ transform: 'none', opacity: 1 }}>
                {resetToken ? (
                  /* Token came from the URL — keep it hidden, never show it on screen */
                  <input
                    type="hidden"
                    name="token"
                    value={resetToken}
                  />
                ) : (
                  /* No URL token — let the user paste the token from their email */
                  <div className="form-group">
                    <label htmlFor="token">Reset Token *</label>
                    <input
                      type="password"
                      id="token"
                      name="token"
                      required
                      placeholder="Paste token from your email"
                      autoComplete="one-time-code"
                    />
                  </div>
                )}
                <div className="form-group">
                  <label htmlFor="new_password">New Password *</label>
                  <input
                    type="password"
                    id="new_password"
                    name="new_password"
                    required
                    minLength={8}
                    placeholder="Min 8 chars, 1 uppercase, 1 number, 1 special"
                    autoComplete="new-password"
                    pattern="^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&#])[A-Za-z\d@$!%*?&#]{8,}$"
                    title="Password must contain at least 8 characters, one uppercase, one lowercase, one number and one special character."
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="confirm_password">Confirm Password *</label>
                  <input
                    type="password"
                    id="confirm_password"
                    name="confirm_password"
                    required
                    minLength={8}
                    placeholder="Repeat your new password"
                    autoComplete="new-password"
                  />
                </div>
                <SubmitBtn label="Update Password" isLoading={isLoading} />
              </form>
            </>
          )}

          {/* ── LOGIN / REGISTER ── */}
          {(view === 'login' || view === 'register') && (
            <>
              <SectionDivider label={view === 'login' ? 'প্রবেশ · Login' : 'নিবন্ধন · Register'} />

              <h2 className={`reveal ${isVisible[0] || bypassReveal ? 'visible' : ''}`} ref={refs[0]} style={bypassReveal ? { transform: 'none', opacity: 1 } : undefined}>
                {view === 'login' ? <><>Welcome</><br /><em>Back.</em></> : <><>Join Our</><br /><em>Family.</em></>}
              </h2>

              <p className={`reveal reveal-delay-1 ${isVisible[1] || bypassReveal ? 'visible' : ''}`} ref={refs[1]} style={bypassReveal ? { transform: 'none', opacity: 1 } : undefined}>
                {view === 'login'
                  ? 'Please log in to access your KBCA account.'
                  : 'Create an account to become a member of KBCA.'}
              </p>

              {/* ── Google sign-in button ── */}
              {!!googleClientId && (
                <div ref={refs[2]} className={`reveal reveal-delay-2 ${isVisible[2] || bypassReveal ? 'visible' : ''}`} style={bypassReveal ? { transform: 'none', opacity: 1 } : undefined}>
                  <button
                    type="button"
                    id="google-signin-btn"
                    className="google-btn"
                    disabled={isLoading}
                    onClick={() => { clearMessages(); googleLogin(); }}
                  >
                    {/* Official Google 'G' logo */}
                    <svg className="google-btn__icon" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                      <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                      <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                      <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" fill="#FBBC05"/>
                      <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
                    </svg>
                    Continue with Google
                  </button>

                  <div className="or-divider">or</div>
                </div>
              )}

              <form
                onSubmit={view === 'login' ? handleLogin : handleRegister}
                className={`membership-form reveal reveal-delay-3 ${isVisible[3] || bypassReveal ? 'visible' : ''}`}
                ref={refs[3]}
                style={bypassReveal ? { transform: 'none', opacity: 1 } : undefined}
              >

                {view === 'register' && (
                  <>
                    <div className="form-group">
                      <label htmlFor="name">Full Name *</label>
                      <input type="text" id="name" name="name" required placeholder="Your full name" />
                    </div>
                    <div className="form-group">
                      <label htmlFor="phone">Phone *</label>
                      <input
                        type="tel"
                        id="phone"
                        name="phone"
                        required
                        pattern="[0-9]{10}"
                        title="Please enter a valid 10-digit phone number"
                        placeholder="Your 10-digit phone number"
                      />
                    </div>
                    <div className="form-group">
                      <label htmlFor="address">Address (Optional)</label>
                      <input type="text" id="address" name="address" placeholder="City, State/Country" />
                    </div>
                  </>
                )}

                <div className="form-group">
                  <label htmlFor="email">Email *</label>
                  <input type="email" id="email" name="email" required placeholder="your@email.com" />
                </div>

                <div className="form-group">
                  <label htmlFor="password">Password *</label>
                  <input
                    type="password"
                    id="password"
                    name="password"
                    required
                    placeholder={view === 'register' ? "Min 8 chars, 1 uppercase, 1 number, 1 special" : "••••••••"}
                    pattern={view === 'register' ? "^(?=.*[a-z])(?=.*[A-Z])(?=.*\\d)(?=.*[@$!%*?&#])[A-Za-z\\d@$!%*?&#]{8,}$" : undefined}
                    title={view === 'register' ? "Password must contain at least 8 characters, one uppercase, one lowercase, one number and one special character." : undefined}
                  />
                </div>

                {/* Forgot password link — only in login view */}
                {view === 'login' && (
                  <div style={{ textAlign: 'right', marginTop: '-12px' }}>
                    <LinkButton onClick={() => { setView('forgot'); clearMessages(); }}>
                      Forgot password?
                    </LinkButton>
                  </div>
                )}

                <SubmitBtn label={view === 'login' ? 'Login' : 'Register'} isLoading={isLoading} />
              </form>

              <div
                className={`form-note reveal reveal-delay-3 ${isVisible[4] || bypassReveal ? 'visible' : ''}`}
                ref={refs[4]}
                style={{ marginTop: '24px', textAlign: 'center', ...(bypassReveal ? { transform: 'none', opacity: 1 } : {}) }}
              >
                <LinkButton onClick={() => { setView(view === 'login' ? 'register' : 'login'); clearMessages(); }}>
                  {view === 'login'
                    ? 'First time user? Click here to register.'
                    : 'Already have an account? Click here to login.'}
                </LinkButton>
              </div>
            </>
          )}

        </div>
      </div>
    </section>
  );
}
