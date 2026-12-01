import { useRef, useState } from 'react';
import BrandMark from './BrandMark';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function AlertIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
      <path
        fillRule="evenodd"
        d="M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16ZM9 6a1 1 0 1 1 2 0v4a1 1 0 1 1-2 0V6Zm1 8a1.25 1.25 0 1 0 0-2.5 1.25 1.25 0 0 0 0 2.5Z"
        clipRule="evenodd"
      />
    </svg>
  );
}

function EyeIcon({ open }) {
  if (open) {
    return (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
        <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
        <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
        <line x1="1" y1="1" x2="23" y2="23" />
      </svg>
    );
  }
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

export default function AuthScreen({ authMode, onModeChange, onSubmit, authError, submitting }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});

  const emailRef = useRef(null);
  const passwordRef = useRef(null);
  const submitRef = useRef(null);

  function switchMode(nextMode) {
    if (nextMode === authMode) return;
    setFieldErrors({});
    onModeChange(nextMode);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const errs = {};
    const trimmedEmail = email.trim();

    if (!trimmedEmail) {
      errs.email = 'Email is required.';
    } else if (!EMAIL_RE.test(trimmedEmail)) {
      errs.email = 'Please enter a valid email address.';
    }

    if (!password) {
      errs.password = 'Password is required.';
    } else if (authMode === 'signup' && password.length < 8) {
      errs.password = 'Password must be at least 8 characters.';
    }

    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) {
      if (errs.email) emailRef.current?.focus();
      else if (errs.password) passwordRef.current?.focus();
      return;
    }

    await onSubmit(authMode, trimmedEmail, password);
  }

  const passwordDescribedBy = [
    authMode === 'signup' ? 'auth-password-hint' : null,
    fieldErrors.password ? 'auth-password-error' : null,
  ]
    .filter(Boolean)
    .join(' ') || undefined;

  return (
    <main className="auth-shell">
      <section className="card auth-card">
        <header>
          <div className="brand-lockup">
            <BrandMark size="md" />
            <div>
              <h1 id="auth-heading" className="auth-title">Sweety</h1>
            </div>
          </div>
          <p className="auth-subtitle">Track your blood glucose — up to 4 readings a day.</p>
        </header>

        <div className="segmented-control" role="group" aria-label="Authentication mode">
          <button
            type="button"
            className="segmented-btn"
            aria-pressed={authMode === 'login'}
            onClick={() => switchMode('login')}
          >
            Login
          </button>
          <button
            type="button"
            className="segmented-btn"
            aria-pressed={authMode === 'signup'}
            onClick={() => switchMode('signup')}
          >
            Sign up
          </button>
        </div>

        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          <div className="field">
            <label htmlFor="auth-email" className="field-label">
              Email
            </label>
            <input
              ref={emailRef}
              id="auth-email"
              name="email"
              type="email"
              className="input-control"
              autoComplete="email"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              enterKeyHint="next"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (fieldErrors.email) {
                  setFieldErrors((prev) => ({ ...prev, email: '' }));
                }
              }}
              aria-invalid={fieldErrors.email ? 'true' : 'false'}
              aria-describedby={fieldErrors.email ? 'auth-email-error' : undefined}
              required
            />
            {fieldErrors.email && (
              <span id="auth-email-error" className="field-error">
                <AlertIcon />
                <span>{fieldErrors.email}</span>
              </span>
            )}
          </div>

          <div className="field">
            <div className="field-header">
              <label htmlFor="auth-password" className="field-label">
                Password
              </label>
              {authMode === 'signup' && (
                <span id="auth-password-hint" className="field-hint">
                  Minimum 8 characters
                </span>
              )}
            </div>
            <div className="password-field-wrap">
              <input
                ref={passwordRef}
                id="auth-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                className="input-control"
                autoComplete={authMode === 'login' ? 'current-password' : 'new-password'}
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                minLength={authMode === 'signup' ? 8 : undefined}
                enterKeyHint="done"
                placeholder={authMode === 'signup' ? 'Create a password (min 8 chars)' : 'Enter your password'}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (fieldErrors.password) {
                    setFieldErrors((prev) => ({ ...prev, password: '' }));
                  }
                }}
                aria-invalid={fieldErrors.password ? 'true' : 'false'}
                aria-describedby={passwordDescribedBy}
                required
              />
              <button
                type="button"
                className="password-toggle"
                aria-pressed={showPassword}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword((prev) => !prev)}
              >
                <EyeIcon open={showPassword} />
                <span>{showPassword ? 'Hide' : 'Show'}</span>
              </button>
            </div>
            {fieldErrors.password && (
              <span id="auth-password-error" className="field-error">
                <AlertIcon />
                <span>{fieldErrors.password}</span>
              </span>
            )}
          </div>

          {authError && (
            <div role="alert" className="alert alert-error">
              <div className="alert-body">
                <span className="alert-icon">
                  <AlertIcon />
                </span>
                <span>{authError}</span>
              </div>
            </div>
          )}

          <button ref={submitRef} type="submit" className="btn btn-primary btn-full" disabled={submitting}>
            {submitting
              ? authMode === 'login'
                ? 'Logging in…'
                : 'Creating account…'
              : authMode === 'login'
                ? 'Log in'
                : 'Create account'}
          </button>
        </form>
      </section>
    </main>
  );
}
