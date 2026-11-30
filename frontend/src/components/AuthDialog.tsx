import { useEffect, useRef, useState } from 'react';
import { KeyRound, X } from 'lucide-react';
import { ApiError, devLogin, getMe, googleLogin, setStoredToken } from '../api/client';
import type { UserProfile } from '../types/api';

interface AuthDialogProps {
  open: boolean;
  onClose: () => void;
  onAuthenticated: (user: UserProfile, token: string) => void;
}

type AuthMode = 'dev' | 'google' | 'token';

export function AuthDialog({ open, onClose, onAuthenticated }: AuthDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const firstInputRef = useRef<HTMLInputElement | null>(null);

  const [mode, setMode] = useState<AuthMode>('dev');
  const [email, setEmail] = useState('researcher@documind.local');
  const [name, setName] = useState('Prototype Researcher');
  const [googleToken, setGoogleToken] = useState('');
  const [bearerToken, setBearerToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }
    if (open && !dialog.open) {
      dialog.showModal();
      firstInputRef.current?.focus();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const handleBackdropClick = (e: React.MouseEvent<HTMLDialogElement>) => {
    if (e.target === dialogRef.current) {
      onClose();
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);

    try {
      if (mode === 'dev') {
        const cleanEmail = email.trim();
        if (!cleanEmail || !cleanEmail.includes('@')) {
          setError('Enter a valid email address so Qdrant vectors stay scoped to your user ID.');
          setBusy(false);
          return;
        }
        const res = await devLogin(cleanEmail, name.trim() || 'Prototype Researcher');
        setStoredToken(res.access_token);
        const profile = res.user ?? (await getMe());
        onAuthenticated(profile, res.access_token);
        onClose();
      } else if (mode === 'google') {
        const token = googleToken.trim();
        if (!token) {
          setError('Paste a Google OAuth ID token from Google Identity Services.');
          setBusy(false);
          return;
        }
        const res = await googleLogin(token);
        setStoredToken(res.access_token);
        const profile = res.user ?? (await getMe());
        onAuthenticated(profile, res.access_token);
        onClose();
      } else {
        const token = bearerToken.trim().replace(/^Bearer\s+/i, '');
        if (!token) {
          setError('Paste a valid JWT issued by the DocuMind backend.');
          setBusy(false);
          return;
        }
        setStoredToken(token);
        const profile = await getMe();
        onAuthenticated(profile, token);
        onClose();
      }
    } catch (err) {
      if (mode === 'token') {
        setStoredToken(null);
      }
      if (err instanceof ApiError) {
        setError(err.detail);
      } else {
        setError('Authentication failed. Check that the FastAPI server is running.');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      className="rim-dialog"
      aria-labelledby="auth-dialog-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={handleBackdropClick}
    >
      <div className="rim-dialog__head">
        <div>
          <h2 id="auth-dialog-title" className="view-head__title">
            Workspace authentication
          </h2>
        </div>
        <button
          type="button"
          className="btn btn--quiet"
          onClick={onClose}
          aria-label="Close authentication dialog"
        >
          <X size={16} strokeWidth={1.75} aria-hidden="true" />
        </button>
      </div>

      <div className="rim-dialog__body">
        <div className="seg" role="group" aria-label="Authentication method">
          <button
            type="button"
            className="seg__btn"
            aria-pressed={mode === 'dev'}
            onClick={() => {
              setMode('dev');
              setError(null);
            }}
          >
            Development login
          </button>
          <button
            type="button"
            className="seg__btn"
            aria-pressed={mode === 'google'}
            onClick={() => {
              setMode('google');
              setError(null);
            }}
          >
            Google ID token
          </button>
          <button
            type="button"
            className="seg__btn"
            aria-pressed={mode === 'token'}
            onClick={() => {
              setMode('token');
              setError(null);
            }}
          >
            Bearer JWT
          </button>
        </div>

        <form className="rim-dialog__body" onSubmit={handleSubmit} noValidate>
          {mode === 'dev' && (
            <>
              <p className="label-text">
                Issues a local JWT via POST /auth/dev-login when ENV=development is active on FastAPI.
              </p>
              <div className="field">
                <label htmlFor="dev-email" className="field__label">
                  Workspace email
                </label>
                <input
                  ref={firstInputRef}
                  id="dev-email"
                  name="email"
                  type="email"
                  className="field__input"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  aria-invalid={Boolean(error)}
                  aria-describedby="auth-help"
                />
              </div>
              <div className="field">
                <label htmlFor="dev-name" className="field__label">
                  Display name
                </label>
                <input
                  id="dev-name"
                  name="name"
                  type="text"
                  className="field__input"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
            </>
          )}

          {mode === 'google' && (
            <div className="field">
              <label htmlFor="google-token" className="field__label">
                Google OAuth ID token
              </label>
              <textarea
                id="google-token"
                name="googleToken"
                className="field__textarea field__input--mono"
                placeholder="eyJhbGciOiJSUzI1NiIs..."
                value={googleToken}
                onChange={(e) => setGoogleToken(e.target.value)}
                aria-invalid={Boolean(error)}
                aria-describedby="auth-help"
              />
            </div>
          )}

          {mode === 'token' && (
            <div className="field">
              <label htmlFor="bearer-token" className="field__label">
                Existing Bearer JWT
              </label>
              <textarea
                id="bearer-token"
                name="bearerToken"
                className="field__textarea field__input--mono"
                placeholder="eyJhbGciOiJIUzI1NiIs..."
                value={bearerToken}
                onChange={(e) => setBearerToken(e.target.value)}
                aria-invalid={Boolean(error)}
                aria-describedby="auth-help"
              />
            </div>
          )}

          <p
            id="auth-help"
            className={error ? 'field__help field__help--error' : 'field__help'}
            aria-live="polite"
          >
            {error || 'Your JWT scopes uploads, vector search, and citation resolution to your account.'}
          </p>

          <div className="inline-flex-gap">
            <button
              type="submit"
              className="btn btn--primary"
              disabled={busy}
              aria-busy={busy}
            >
              {busy ? <span className="spinner" aria-hidden="true" /> : <KeyRound size={16} strokeWidth={1.75} aria-hidden="true" />}
              <span>{busy ? 'Authenticating' : 'Authenticate session'}</span>
            </button>
            <button type="button" className="btn btn--quiet" onClick={onClose}>
              Cancel
            </button>
          </div>
        </form>
      </div>
    </dialog>
  );
}
