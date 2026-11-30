import { Activity, DatabaseZap, MessageSquareText, Search, ShieldCheck } from 'lucide-react';
import type { UserProfile } from '../types/api';

export type WorkspaceView = 'ask' | 'search' | 'ingest' | 'system';

interface TopBarProps {
  activeView: WorkspaceView;
  onNavigate: (view: WorkspaceView) => void;
  user: UserProfile | null;
  backendHealthy: boolean | null;
  onOpenAuth: () => void;
}

const NAV_ITEMS: Array<{ id: WorkspaceView; label: string; icon: typeof MessageSquareText }> = [
  { id: 'ask', label: 'Ask', icon: MessageSquareText },
  { id: 'search', label: 'Search', icon: Search },
  { id: 'ingest', label: 'Ingest', icon: DatabaseZap },
  { id: 'system', label: 'System', icon: Activity },
];

export function TopBar({
  activeView,
  onNavigate,
  user,
  backendHealthy,
  onOpenAuth,
}: TopBarProps) {
  const statusClass =
    backendHealthy === true
      ? 'status-square status-square--ok'
      : backendHealthy === false
        ? 'status-square status-square--err'
        : 'status-square status-square--warn';

  const statusLabel =
    backendHealthy === true
      ? 'API online'
      : backendHealthy === false
        ? 'API offline'
        : 'Checking API';

  return (
    <header className="topbar">
      <div className="container topbar__inner">
        <div className="topbar__brand">
          <a
            href="#ask"
            className="wordmark"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('ask');
            }}
          >
            DocuMind
          </a>
          <span className="wordmark__tag">SIH25231</span>
        </div>

        <nav className="nav-tabs" aria-label="Workspace sections">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const current = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                className="nav-tab"
                aria-current={current ? 'page' : undefined}
                onClick={() => onNavigate(item.id)}
              >
                <Icon size={16} strokeWidth={1.75} aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="topbar__actions">
          <div className="status-chip" role="status" aria-live="polite">
            <span className={statusClass} aria-hidden="true" />
            <span>{statusLabel}</span>
          </div>

          <button
            type="button"
            className={user ? 'btn btn--quiet' : 'btn btn--primary'}
            onClick={onOpenAuth}
          >
            <ShieldCheck size={16} strokeWidth={1.75} aria-hidden="true" />
            <span>{user ? user.name || user.email : 'Sign in'}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
