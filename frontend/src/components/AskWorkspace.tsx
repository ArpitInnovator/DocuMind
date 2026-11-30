import { useMemo, useState } from 'react';
import {
  FileText,
  Image as ImageIcon,
  Mic,
  Paperclip,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { ApiError, endChatSession, resolveCitation, sendChatTurn } from '../api/client';
import type { ChatTurn, Citation } from '../types/api';
import { formatBytes, formatSeconds, formatTimestampValue, formatUtcTime, isHttpUrl } from '../utils/format';

interface AskWorkspaceProps {
  authenticated: boolean;
  onRequireAuth: () => void;
  onGoToIngest: () => void;
}

const STARTER_QUERIES = [
  'Summarize the main findings across my uploaded documents.',
  'Which pages or audio clips mention budget or resource allocation?',
  'Find visual diagrams or images related to the system architecture.',
];

function renderAnswerWithCitations(
  text: string,
  citations: Citation[] | undefined,
  selectedCitationKey: string | null,
  turnId: string,
  onSelectCitation: (turnId: string, citation: Citation) => void,
) {
  if (!citations || citations.length === 0) {
    return <span>{text}</span>;
  }

  const byId = new Map<number, Citation>();
  for (const c of citations) {
    byId.set(c.id, c);
  }

  const parts = text.split(/(\[\d+\])/g);
  return (
    <>
      {parts.map((part, idx) => {
        const match = /^\[(\d+)\]$/.exec(part);
        if (match) {
          const cid = Number(match[1]);
          const found = byId.get(cid);
          if (found) {
            const key = `${turnId}:${cid}`;
            return (
              <button
                key={`${key}-${idx}`}
                type="button"
                className="cite-inline"
                aria-pressed={selectedCitationKey === key}
                onClick={() => onSelectCitation(turnId, found)}
                title={`Inspect citation ${cid} (${found.modality})`}
              >
                {part}
              </button>
            );
          }
        }
        return <span key={idx}>{part}</span>;
      })}
    </>
  );
}

export function AskWorkspace({
  authenticated,
  onRequireAuth,
  onGoToIngest,
}: AskWorkspaceProps) {
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [message, setMessage] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [audioFile, setAudioFile] = useState<File | null>(null);

  const [sending, setSending] = useState(false);
  const [ending, setEnding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);

  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [resolvedCitation, setResolvedCitation] = useState<Citation | null>(null);
  const [resolving, setResolving] = useState(false);
  const [resolveNote, setResolveNote] = useState<string | null>(null);

  const allCitations = useMemo(() => {
    const items: Array<{ key: string; turnId: string; citation: Citation }> = [];
    for (const t of turns) {
      if (t.role === 'assistant' && t.citations) {
        for (const c of t.citations) {
          items.push({ key: `${t.id}:${c.id}`, turnId: t.id, citation: c });
        }
      }
    }
    return items;
  }, [turns]);

  const activeEntry = useMemo(() => {
    if (!allCitations.length) {
      return null;
    }
    if (selectedKey) {
      return allCitations.find((entry) => entry.key === selectedKey) ?? allCitations[0];
    }
    return allCitations[allCitations.length - 1];
  }, [allCitations, selectedKey]);

  const handleInspectCitation = async (turnId: string, citation: Citation) => {
    const key = `${turnId}:${citation.id}`;
    setSelectedKey(key);
    setResolvedCitation(citation);
    setResolveNote(null);

    if (!sessionId) {
      return;
    }
    setResolving(true);
    try {
      const live = await resolveCitation(sessionId, citation.id);
      setResolvedCitation(live);
      setResolveNote('Verified against active session store');
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        setResolveNote('Showing turn payload (citation ID belongs to an earlier turn in this session)');
      } else {
        setResolveNote('Showing cached turn citation payload');
      }
    } finally {
      setResolving(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSessionNotice(null);

    if (!authenticated) {
      onRequireAuth();
      return;
    }

    if (!message.trim() && !imageFile && !audioFile) {
      setError('Enter a question or attach an image or audio clip before sending.');
      return;
    }

    const userText =
      message.trim() ||
      (imageFile && audioFile
        ? 'Query from attached image and audio'
        : imageFile
          ? 'Query from attached image'
          : 'Query from attached audio');

    const userTurn: ChatTurn = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: userText,
      createdAtUtc: formatUtcTime(),
      attachments: {
        imageName: imageFile?.name,
        audioName: audioFile?.name,
      },
    };

    const pendingImage = imageFile;
    const pendingAudio = audioFile;

    setTurns((prev) => [...prev, userTurn]);
    setSending(true);

    try {
      const res = await sendChatTurn({
        message: message.trim() || undefined,
        image: pendingImage,
        audio: pendingAudio,
        sessionId,
      });

      setSessionId(res.session_id);
      setMessage('');
      setImageFile(null);
      setAudioFile(null);

      const assistantTurnId = `a-${Date.now()}`;
      const assistantTurn: ChatTurn = {
        id: assistantTurnId,
        role: 'assistant',
        text: res.answer,
        createdAtUtc: formatUtcTime(),
        citations: res.citations,
      };

      setTurns((prev) => [...prev, assistantTurn]);

      if (res.citations.length > 0) {
        setSelectedKey(`${assistantTurnId}:${res.citations[0].id}`);
        setResolvedCitation(res.citations[0]);
        setResolveNote('Returned with response');
      }
    } catch (err) {
      setTurns((prev) => prev.filter((t) => t.id !== userTurn.id));
      if (err instanceof ApiError) {
        setError(err.detail);
      } else {
        setError('Chat request failed. Confirm the backend server is reachable.');
      }
    } finally {
      setSending(false);
    }
  };

  const handleEndSession = async () => {
    if (!sessionId) {
      setTurns([]);
      setSelectedKey(null);
      setResolvedCitation(null);
      return;
    }

    setEnding(true);
    setError(null);
    try {
      const res = await endChatSession(sessionId);
      setSessionNotice(res.message);
      setSessionId(null);
      setTurns([]);
      setSelectedKey(null);
      setResolvedCitation(null);
      setResolveNote(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : 'Failed to end chat session.');
    } finally {
      setEnding(false);
    }
  };

  const displayedCitation =
    resolvedCitation ?? activeEntry?.citation ?? null;

  return (
    <section aria-labelledby="ask-heading">
      <div className="view-head">
        <div className="view-head__copy">
          <h1 id="ask-heading" className="view-head__title">
            Grounded multimodal ask
          </h1>
          <p className="view-head__lead">
            Query your indexed documents, images, and audio recordings in one session, with inline citations inspected beside the answer.
          </p>
        </div>

        <div className="view-head__meta">
          <span className="label-text">Session</span>
          <span className="measure">{sessionId ? sessionId.slice(0, 12) : 'unassigned'}</span>
          <button
            type="button"
            className="btn btn--quiet"
            onClick={handleEndSession}
            disabled={ending || (!sessionId && turns.length === 0)}
            aria-busy={ending}
          >
            <Trash2 size={16} strokeWidth={1.75} aria-hidden="true" />
            <span>{ending ? 'Cleaning session' : 'End session'}</span>
          </button>
        </div>
      </div>

      {sessionNotice && (
        <div className="panel" role="status" aria-live="polite" style={{ marginBottom: 'var(--space-lg)' }}>
          <p>{sessionNotice}</p>
        </div>
      )}

      <div className="ask-grid">
        <div className="chat-column">
          <div className="panel">
            <div className="session-bar">
              <div className="session-bar__meta">
                <span>Conversation stream</span>
                <span className="measure">{turns.length} turns</span>
              </div>
              <span className="label-text">POST /api/chat</span>
            </div>

            {turns.length === 0 ? (
              <div className="state-box" style={{ border: 0, paddingInline: 0, background: 'transparent' }}>
                <p>No turns in this session yet. Ask a question against your indexed Qdrant collections or attach an ephemeral image or audio query.</p>
                <div className="starter-grid">
                  {STARTER_QUERIES.map((q) => (
                    <button
                      key={q}
                      type="button"
                      className="starter-btn"
                      onClick={() => setMessage(q)}
                    >
                      {q}
                    </button>
                  ))}
                </div>
                <button type="button" className="btn btn--quiet" onClick={onGoToIngest}>
                  Open Ingest
                </button>
              </div>
            ) : (
              <div className="turn-list" aria-live="polite">
                {turns.map((turn) => (
                  <article key={turn.id} className="turn-row">
                    <div className="turn-row__header">
                      <span
                        className={
                          turn.role === 'assistant'
                            ? 'turn-row__role turn-row__role--assistant'
                            : 'turn-row__role'
                        }
                      >
                        {turn.role === 'assistant' ? 'DocuMind answer' : 'Query'}
                      </span>
                      <span className="measure label-text">{turn.createdAtUtc}</span>
                    </div>

                    {turn.attachments && (turn.attachments.imageName || turn.attachments.audioName) && (
                      <div className="turn-row__attachments">
                        {turn.attachments.imageName && (
                          <span className="attachment-tag">
                            <ImageIcon size={14} strokeWidth={1.75} aria-hidden="true" />
                            <span className="measure">{turn.attachments.imageName}</span>
                          </span>
                        )}
                        {turn.attachments.audioName && (
                          <span className="attachment-tag">
                            <Mic size={14} strokeWidth={1.75} aria-hidden="true" />
                            <span className="measure">{turn.attachments.audioName}</span>
                          </span>
                        )}
                      </div>
                    )}

                    <div className="turn-row__body">
                      {turn.role === 'assistant'
                        ? renderAnswerWithCitations(
                            turn.text,
                            turn.citations,
                            selectedKey,
                            turn.id,
                            handleInspectCitation,
                          )
                        : turn.text}
                    </div>
                  </article>
                ))}

                {sending && (
                  <div className="turn-row" aria-busy="true">
                    <div className="turn-row__header">
                      <span className="turn-row__role turn-row__role--assistant">Retrieving cross-modal context</span>
                    </div>
                    <div className="skeleton-list">
                      <div className="skeleton-line" />
                      <div className="skeleton-line" />
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          <form className="composer" onSubmit={handleSubmit} noValidate>
            <div className="field">
              <label htmlFor="chat-message" className="field__label">
                Question or follow-up
              </label>
              <textarea
                id="chat-message"
                name="message"
                className="field__textarea"
                placeholder="Ask across indexed PDFs, images, and audio transcripts..."
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void handleSubmit(e);
                  }
                }}
                aria-invalid={Boolean(error)}
                aria-describedby="chat-help"
                disabled={sending}
              />
            </div>

            {(imageFile || audioFile) && (
              <div className="composer__attachments">
                {imageFile && (
                  <span className="attachment-tag">
                    <ImageIcon size={14} strokeWidth={1.75} aria-hidden="true" />
                    <span className="measure">
                      {imageFile.name} ({formatBytes(imageFile.size)})
                    </span>
                    <button
                      type="button"
                      className="btn btn--quiet"
                      style={{ minHeight: '24px', padding: '0 6px' }}
                      onClick={() => setImageFile(null)}
                      aria-label="Remove attached image"
                    >
                      <X size={14} strokeWidth={1.75} aria-hidden="true" />
                    </button>
                  </span>
                )}
                {audioFile && (
                  <span className="attachment-tag">
                    <Mic size={14} strokeWidth={1.75} aria-hidden="true" />
                    <span className="measure">
                      {audioFile.name} ({formatBytes(audioFile.size)})
                    </span>
                    <button
                      type="button"
                      className="btn btn--quiet"
                      style={{ minHeight: '24px', padding: '0 6px' }}
                      onClick={() => setAudioFile(null)}
                      aria-label="Remove attached audio"
                    >
                      <X size={14} strokeWidth={1.75} aria-hidden="true" />
                    </button>
                  </span>
                )}
              </div>
            )}

            <p
              id="chat-help"
              className={error ? 'field__help field__help--error' : 'field__help'}
              aria-live="polite"
            >
              {error || 'Chat image and audio uploads stay ephemeral to this session and clear on End session.'}
            </p>

            <div className="composer__footer">
              <div className="inline-flex-gap">
                <label className="file-trigger">
                  <Paperclip size={16} strokeWidth={1.75} aria-hidden="true" />
                  <span>Attach image</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    disabled={sending}
                    onChange={(e) => {
                      const file = e.target.files?.[0] ?? null;
                      setImageFile(file);
                      e.target.value = '';
                    }}
                  />
                </label>

                <label className="file-trigger">
                  <Mic size={16} strokeWidth={1.75} aria-hidden="true" />
                  <span>Attach audio</span>
                  <input
                    type="file"
                    accept="audio/mpeg,audio/wav,audio/mp4,audio/webm,audio/x-m4a,video/mp4,video/webm"
                    disabled={sending}
                    onChange={(e) => {
                      const file = e.target.files?.[0] ?? null;
                      setAudioFile(file);
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>

              <button
                type="submit"
                className="btn btn--primary"
                disabled={sending}
                aria-busy={sending}
              >
                {sending ? (
                  <span className="spinner" aria-hidden="true" />
                ) : (
                  <Send size={16} strokeWidth={1.75} aria-hidden="true" />
                )}
                <span>{sending ? 'Querying' : 'Ask DocuMind'}</span>
              </button>
            </div>
          </form>
        </div>

        <aside className="ledger-column" aria-labelledby="ledger-heading">
          <div className="well ticks">
            <div className="ledger__header">
              <h2 id="ledger-heading">Citation ledger</h2>
              <span className="measure label-text">{allCitations.length} refs</span>
            </div>

            {allCitations.length === 0 ? (
              <div className="state-box" style={{ border: 0, paddingInline: 0 }}>
                <p>Citations returned by /api/chat appear here. Select any bracketed reference in an answer to verify its file, page, or audio timestamps.</p>
              </div>
            ) : (
              <>
                <div className="ledger__list" role="listbox" aria-label="Session citations">
                  {allCitations.map(({ key, turnId, citation }) => {
                    const isSelected = activeEntry?.key === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        className="ledger__item"
                        onClick={() => handleInspectCitation(turnId, citation)}
                      >
                        <span className="measure">[{citation.id}]</span>
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {citation.file_id || 'Indexed source'}
                        </span>
                        <span className="label-text">{citation.modality}</span>
                      </button>
                    );
                  })}
                </div>

                {displayedCitation && (
                  <div className="ledger__detail">
                    <div className="inline-flex-gap" style={{ justifyContent: 'space-between' }}>
                      <span className="label-text">Inspected source</span>
                      <span className="measure">
                        {resolving ? 'Resolving...' : `[${displayedCitation.id}]`}
                      </span>
                    </div>

                    <dl style={{ margin: 0, display: 'grid', gap: 'var(--space-xs)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 'var(--space-sm)' }}>
                        <dt className="label-text">Modality</dt>
                        <dd style={{ margin: 0 }} className="measure">
                          {displayedCitation.modality}
                        </dd>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 'var(--space-sm)' }}>
                        <dt className="label-text">Source ID</dt>
                        <dd style={{ margin: 0, wordBreak: 'break-all', textAlign: 'right' }} className="measure">
                          {displayedCitation.file_id || 'unavailable'}
                        </dd>
                      </div>
                      {displayedCitation.page !== null && displayedCitation.page !== undefined && (
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 'var(--space-sm)' }}>
                          <dt className="label-text">Page</dt>
                          <dd style={{ margin: 0 }} className="measure">
                            p. {displayedCitation.page}
                          </dd>
                        </div>
                      )}
                      {displayedCitation.timestamp !== null && displayedCitation.timestamp !== undefined && (
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 'var(--space-sm)' }}>
                          <dt className="label-text">Window</dt>
                          <dd style={{ margin: 0 }} className="measure">
                            {formatTimestampValue(displayedCitation.timestamp)}
                          </dd>
                        </div>
                      )}
                    </dl>

                    {displayedCitation.modality === 'image' && isHttpUrl(displayedCitation.file_id) && (
                      <div className="ledger__preview">
                        <img
                          src={displayedCitation.file_id!}
                          alt={`Cited image ${displayedCitation.id}`}
                        />
                      </div>
                    )}

                    {displayedCitation.modality === 'audio' && isHttpUrl(displayedCitation.file_id) && (
                      <audio controls preload="metadata" src={displayedCitation.file_id!} style={{ width: '100%' }}>
                        Audio playback is not supported in this browser.
                      </audio>
                    )}

                    {Array.isArray(displayedCitation.timestamp) && displayedCitation.timestamp.length > 0 && (
                      <div className="segment-list" aria-label="Transcript segments">
                        {displayedCitation.timestamp.map((seg, i) => (
                          <div key={i} className="segment-row">
                            <span className="measure label-text">
                              {formatSeconds(seg.start)}-{formatSeconds(seg.end)}
                            </span>
                            <span>{seg.text}</span>
                          </div>
                        ))}
                      </div>
                    )}

                    {resolveNote && (
                      <p className="label-text" style={{ marginTop: 'var(--space-2xs)' }}>
                        <FileText size={14} strokeWidth={1.75} aria-hidden="true" style={{ display: 'inline', verticalAlign: '-2px', marginRight: '6px' }} />
                        {resolveNote}
                      </p>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </aside>
      </div>
    </section>
  );
}
