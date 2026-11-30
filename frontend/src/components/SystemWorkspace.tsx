import { useEffect, useState } from 'react';
import { LogOut, RefreshCw, Server, Sparkles } from 'lucide-react';
import {
  ApiError,
  getApiBaseUrl,
  getHealth,
  getLlmHealth,
  getQdrantHealth,
  getStoredToken,
  setApiBaseUrl,
  setStoredToken,
} from '../api/client';
import type { UserProfile } from '../types/api';
import { formatUtcTime } from '../utils/format';

interface SystemWorkspaceProps {
  user: UserProfile | null;
  onOpenAuth: () => void;
  onSignOut: () => void;
  onHealthUpdate: (healthy: boolean) => void;
}

interface ProbeState {
  status: 'idle' | 'loading' | 'ok' | 'error';
  detail: string;
  latencyMs?: number;
  checkedUtc?: string;
}

export function SystemWorkspace({
  user,
  onOpenAuth,
  onSignOut,
  onHealthUpdate,
}: SystemWorkspaceProps) {
  const [apiOrigin, setApiOrigin] = useState(() => getApiBaseUrl());
  const [originSaved, setOriginSaved] = useState<string | null>(null);

  const [apiProbe, setApiProbe] = useState<ProbeState>({
    status: 'idle',
    detail: 'Not probed yet',
  });
  const [qdrantProbe, setQdrantProbe] = useState<ProbeState>({
    status: 'idle',
    detail: 'Not probed yet',
  });
  const [llmProbe, setLlmProbe] = useState<ProbeState>({
    status: 'idle',
    detail: 'Run manually to verify Groq completion',
  });
  const [collections, setCollections] = useState<string[]>([]);

  const runCoreProbes = async () => {
    setApiProbe({ status: 'loading', detail: 'Checking /health' });
    setQdrantProbe({ status: 'loading', detail: 'Checking /health/qdrant' });

    const t0 = performance.now();
    try {
      const res = await getHealth();
      const ms = Math.round(performance.now() - t0);
      setApiProbe({
        status: 'ok',
        detail: `${res.message} (env=${res.env})`,
        latencyMs: ms,
        checkedUtc: formatUtcTime(),
      });
      onHealthUpdate(true);
    } catch (err) {
      onHealthUpdate(false);
      setApiProbe({
        status: 'error',
        detail: err instanceof ApiError ? err.detail : 'Backend unreachable',
        checkedUtc: formatUtcTime(),
      });
    }

    const t1 = performance.now();
    try {
      const qRes = await getQdrantHealth();
      const ms = Math.round(performance.now() - t1);
      setCollections(qRes.collections || []);
      setQdrantProbe({
        status: 'ok',
        detail: `${qRes.collections.length} collections reachable`,
        latencyMs: ms,
        checkedUtc: formatUtcTime(),
      });
    } catch (err) {
      setCollections([]);
      setQdrantProbe({
        status: 'error',
        detail: err instanceof ApiError ? err.detail : 'Qdrant health probe failed',
        checkedUtc: formatUtcTime(),
      });
    }
  };

  const runLlmProbe = async () => {
    setLlmProbe({ status: 'loading', detail: 'Calling Groq completion via /health/llm' });
    const t0 = performance.now();
    try {
      const res = await getLlmHealth();
      const ms = Math.round(performance.now() - t0);
      if (res.status === 'ok') {
        setLlmProbe({
          status: 'ok',
          detail: res.reply || 'Groq responded',
          latencyMs: ms,
          checkedUtc: formatUtcTime(),
        });
      } else {
        setLlmProbe({
          status: 'error',
          detail: res.message || 'LLM health returned error',
          latencyMs: ms,
          checkedUtc: formatUtcTime(),
        });
      }
    } catch (err) {
      setLlmProbe({
        status: 'error',
        detail: err instanceof ApiError ? err.detail : 'LLM probe failed',
        checkedUtc: formatUtcTime(),
      });
    }
  };

  useEffect(() => {
    void runCoreProbes();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleOriginSave = (e: React.FormEvent) => {
    e.preventDefault();
    setApiBaseUrl(apiOrigin);
    setOriginSaved(
      apiOrigin.trim()
        ? `API origin set to ${apiOrigin.trim()}`
        : 'Reset to Vite dev proxy (same origin)',
    );
    void runCoreProbes();
  };

  const token = getStoredToken();

  return (
    <section aria-labelledby="system-heading">
      <div className="view-head">
        <div className="view-head__copy">
          <h1 id="system-heading" className="view-head__title">
            Backend telemetry and session
          </h1>
          <p className="view-head__lead">
            Inspect FastAPI health, active Qdrant collections, Groq LLM readiness, and your workspace JWT configuration.
          </p>
        </div>

        <div className="view-head__meta">
          <button type="button" className="btn btn--quiet" onClick={runCoreProbes}>
            <RefreshCw size={16} strokeWidth={1.75} aria-hidden="true" />
            <span>Re-run health probes</span>
          </button>
        </div>
      </div>

      <div className="system-grid">
        <div className="well ticks" style={{ display: 'grid', gap: 'var(--space-md)' }}>
          <div className="inline-flex-gap" style={{ justifyContent: 'space-between' }}>
            <h2>Service probes</h2>
            <Server size={18} strokeWidth={1.75} aria-hidden="true" />
          </div>

          <div className="probe-list">
            <div className="probe-row">
              <div>
                <div style={{ fontWeight: 500 }}>FastAPI core</div>
                <div className="label-text">GET /health</div>
                <p style={{ marginTop: 'var(--space-2xs)', fontSize: 'var(--text-sm)', color: 'var(--color-ink-2)' }}>
                  {apiProbe.detail}
                </p>
              </div>
              <div style={{ textAlign: 'right' }}>
                <span className="measure" style={{ color: apiProbe.status === 'ok' ? 'var(--color-success)' : apiProbe.status === 'error' ? 'var(--color-error)' : 'var(--color-muted)' }}>
                  {apiProbe.status.toUpperCase()}
                </span>
                {apiProbe.latencyMs !== undefined && (
                  <div className="measure label-text">{apiProbe.latencyMs}&nbsp;ms</div>
                )}
                {apiProbe.checkedUtc && (
                  <div className="measure label-text">{apiProbe.checkedUtc}</div>
                )}
              </div>
            </div>

            <div className="probe-row">
              <div>
                <div style={{ fontWeight: 500 }}>Qdrant vector store</div>
                <div className="label-text">GET /health/qdrant</div>
                <p style={{ marginTop: 'var(--space-2xs)', fontSize: 'var(--text-sm)', color: 'var(--color-ink-2)' }}>
                  {qdrantProbe.detail}
                </p>
                {collections.length > 0 && (
                  <div className="turn-row__attachments" style={{ marginTop: 'var(--space-xs)' }}>
                    {collections.map((c) => (
                      <span key={c} className="attachment-tag measure">
                        {c}
                      </span>
                    ))}
                  </div>
                )}
              </div>
              <div style={{ textAlign: 'right' }}>
                <span className="measure" style={{ color: qdrantProbe.status === 'ok' ? 'var(--color-success)' : qdrantProbe.status === 'error' ? 'var(--color-error)' : 'var(--color-muted)' }}>
                  {qdrantProbe.status.toUpperCase()}
                </span>
                {qdrantProbe.latencyMs !== undefined && (
                  <div className="measure label-text">{qdrantProbe.latencyMs}&nbsp;ms</div>
                )}
              </div>
            </div>

            <div className="probe-row">
              <div>
                <div style={{ fontWeight: 500 }}>Groq LLM</div>
                <div className="label-text">GET /health/llm</div>
                <p style={{ marginTop: 'var(--space-2xs)', fontSize: 'var(--text-sm)', color: 'var(--color-ink-2)' }}>
                  {llmProbe.detail}
                </p>
              </div>
              <div style={{ display: 'grid', justifyItems: 'end', gap: 'var(--space-xs)' }}>
                <button
                  type="button"
                  className="btn btn--quiet"
                  onClick={runLlmProbe}
                  disabled={llmProbe.status === 'loading'}
                  aria-busy={llmProbe.status === 'loading'}
                >
                  <Sparkles size={14} strokeWidth={1.75} aria-hidden="true" />
                  <span>Test LLM</span>
                </button>
                {llmProbe.latencyMs !== undefined && (
                  <span className="measure label-text">{llmProbe.latencyMs}&nbsp;ms</span>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="panel" style={{ display: 'grid', gap: 'var(--space-lg)' }}>
          <div>
            <h2>Backend origin</h2>
            <p className="label-text" style={{ marginTop: 'var(--space-2xs)' }}>
              Leave blank to use the Vite dev proxy to http://127.0.0.1:8000, or specify a deployed FastAPI URL.
            </p>
          </div>

          <form onSubmit={handleOriginSave} style={{ display: 'grid', gap: 'var(--space-sm)' }} noValidate>
            <div className="field">
              <label htmlFor="api-origin" className="field__label">
                API base URL
              </label>
              <div className="inline-flex-gap">
                <input
                  id="api-origin"
                  type="url"
                  className="field__input field__input--mono"
                  placeholder="http://127.0.0.1:8000"
                  value={apiOrigin}
                  onChange={(e) => setApiOrigin(e.target.value)}
                  style={{ flex: 1 }}
                />
                <button type="submit" className="btn btn--primary">
                  Apply origin
                </button>
              </div>
            </div>
            <p className="field__help" aria-live="polite">
              {originSaved || ''}
            </p>
          </form>

          <hr className="divider-rule" />

          <div style={{ display: 'grid', gap: 'var(--space-sm)' }}>
            <h2>Authenticated account</h2>
            {user ? (
              <>
                <dl style={{ margin: 0, display: 'grid', gap: 'var(--space-xs)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 'var(--space-sm)' }}>
                    <dt className="label-text">Name</dt>
                    <dd style={{ margin: 0 }}>{user.name || 'Unnamed'}</dd>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 'var(--space-sm)' }}>
                    <dt className="label-text">Email</dt>
                    <dd style={{ margin: 0 }} className="measure">{user.email}</dd>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 'var(--space-sm)' }}>
                    <dt className="label-text">Owner ID</dt>
                    <dd style={{ margin: 0, wordBreak: 'break-all', textAlign: 'right' }} className="measure">{user.id}</dd>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 'var(--space-sm)' }}>
                    <dt className="label-text">Bearer token</dt>
                    <dd style={{ margin: 0 }} className="measure">
                      {token ? `${token.slice(0, 14)}…${token.slice(-6)}` : 'none'}
                    </dd>
                  </div>
                </dl>

                <div className="inline-flex-gap" style={{ marginTop: 'var(--space-xs)' }}>
                  <button type="button" className="btn btn--quiet" onClick={onOpenAuth}>
                    Switch account
                  </button>
                  <button
                    type="button"
                    className="btn btn--danger"
                    onClick={() => {
                      setStoredToken(null);
                      onSignOut();
                    }}
                  >
                    <LogOut size={16} strokeWidth={1.75} aria-hidden="true" />
                    <span>Sign out</span>
                  </button>
                </div>
              </>
            ) : (
              <div className="inline-flex-gap">
                <p className="label-text">No active JWT session in browser storage.</p>
                <button type="button" className="btn btn--primary" onClick={onOpenAuth}>
                  Authenticate now
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
