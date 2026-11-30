import { useEffect, useState } from 'react';
import { getHealth, getMe, getStoredToken, setStoredToken } from './api/client';
import { AskWorkspace } from './components/AskWorkspace';
import { AuthDialog } from './components/AuthDialog';
import { IngestWorkspace } from './components/IngestWorkspace';
import { SearchWorkspace } from './components/SearchWorkspace';
import { SystemWorkspace } from './components/SystemWorkspace';
import { TopBar, type WorkspaceView } from './components/TopBar';
import type { UserProfile } from './types/api';

const VALID_VIEWS = new Set<WorkspaceView>(['ask', 'search', 'ingest', 'system']);

function readViewFromHash(): WorkspaceView {
  const raw = window.location.hash.replace(/^#/, '') as WorkspaceView;
  return VALID_VIEWS.has(raw) ? raw : 'ask';
}

export function App() {
  const [view, setView] = useState<WorkspaceView>(() => readViewFromHash());
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [backendHealthy, setBackendHealthy] = useState<boolean | null>(null);

  useEffect(() => {
    const onHashChange = () => setView(readViewFromHash());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    void getHealth()
      .then(() => setBackendHealthy(true))
      .catch(() => setBackendHealthy(false));

    if (getStoredToken()) {
      void getMe()
        .then((profile) => setUser(profile))
        .catch(() => {
          setStoredToken(null);
          setUser(null);
        });
    }
  }, []);

  const handleNavigate = (next: WorkspaceView) => {
    setView(next);
    window.history.replaceState(null, '', `#${next}`);
  };

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-workspace">
        Skip to content
      </a>

      <TopBar
        activeView={view}
        onNavigate={handleNavigate}
        user={user}
        backendHealthy={backendHealthy}
        onOpenAuth={() => setAuthOpen(true)}
      />

      <main id="main-workspace" className="container workspace">
        {!user && view !== 'system' && (
          <div className="auth-strip" role="region" aria-label="Authentication required">
            <div className="auth-strip__copy">
              <strong>Sign in to scope uploads, vector retrieval, and citations to your workspace</strong>
              <span className="label-text">
                Use Development login when running FastAPI with ENV=development, or authenticate with a Google ID token.
              </span>
            </div>
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => setAuthOpen(true)}
            >
              Sign in
            </button>
          </div>
        )}

        {view === 'ask' && (
          <AskWorkspace
            authenticated={Boolean(user)}
            onRequireAuth={() => setAuthOpen(true)}
            onGoToIngest={() => handleNavigate('ingest')}
          />
        )}

        {view === 'search' && (
          <SearchWorkspace
            authenticated={Boolean(user)}
            onRequireAuth={() => setAuthOpen(true)}
          />
        )}

        {view === 'ingest' && (
          <IngestWorkspace
            authenticated={Boolean(user)}
            onRequireAuth={() => setAuthOpen(true)}
          />
        )}

        {view === 'system' && (
          <SystemWorkspace
            user={user}
            onOpenAuth={() => setAuthOpen(true)}
            onSignOut={() => setUser(null)}
            onHealthUpdate={(healthy) => setBackendHealthy(healthy)}
          />
        )}
      </main>

      <AuthDialog
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        onAuthenticated={(profile) => setUser(profile)}
      />
    </div>
  );
}

export default App;
