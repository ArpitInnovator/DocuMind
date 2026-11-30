import { useState } from 'react';
import { Image as ImageIcon, Mic, Search } from 'lucide-react';
import { ApiError, runCrossModalSearch } from '../api/client';
import type { Modality, SearchHit } from '../types/api';
import { formatBytes, formatSeconds, isHttpUrl } from '../utils/format';

interface SearchWorkspaceProps {
  authenticated: boolean;
  onRequireAuth: () => void;
}

const MODALITIES: Array<{ id: Modality; label: string }> = [
  { id: 'text', label: 'Text' },
  { id: 'image', label: 'Image' },
  { id: 'audio', label: 'Audio' },
];

const TOP_K_OPTIONS = [3, 5, 10, 15];

function endpointLabel(queryModality: Modality, targetModality: Modality): string {
  if (queryModality === 'text') {
    if (targetModality === 'text') return 'POST /api/search/text';
    if (targetModality === 'image') return 'POST /api/search/image/text_to_image_search';
    return 'POST /api/search/audio/text_to_audio';
  }
  if (queryModality === 'image') {
    if (targetModality === 'image') return 'POST /api/search/image/image_to_image_search';
    if (targetModality === 'text') return 'POST /api/search/image/image_to_text_search';
    return 'POST /api/search/image/image_to_audio_search';
  }
  if (targetModality === 'audio') return 'POST /api/search/audio/audio_to_audio';
  if (targetModality === 'text') return 'POST /api/search/audio/audio_to_text';
  return 'POST /api/search/audio/audio_to_image';
}

export function SearchWorkspace({ authenticated, onRequireAuth }: SearchWorkspaceProps) {
  const [queryModality, setQueryModality] = useState<Modality>('text');
  const [targetModality, setTargetModality] = useState<Modality>('text');
  const [queryText, setQueryText] = useState('');
  const [queryFile, setQueryFile] = useState<File | null>(null);
  const [topK, setTopK] = useState<number>(5);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [results, setResults] = useState<SearchHit[] | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setWarning(null);

    if (!authenticated) {
      onRequireAuth();
      return;
    }

    if (queryModality === 'text' && !queryText.trim()) {
      setError('Enter search text before querying Qdrant.');
      return;
    }

    if (queryModality !== 'text' && !queryFile) {
      setError(`Select an ${queryModality} file to run ${queryModality} to ${targetModality} retrieval.`);
      return;
    }

    setLoading(true);
    try {
      const res = await runCrossModalSearch({
        queryModality,
        targetModality,
        queryText,
        file: queryFile,
        topK,
      });
      setResults(res.results || []);
      setWarning(res.warning || null);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.detail);
      } else {
        setError('Search request failed. Check backend connectivity.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <section aria-labelledby="search-heading">
      <div className="view-head">
        <div className="view-head__copy">
          <h1 id="search-heading" className="view-head__title">
            Cross-modal retrieval matrix
          </h1>
          <p className="view-head__lead">
            Query any indexed Qdrant collection directly using text, an uploaded image, or an audio clip without invoking the LLM.
          </p>
        </div>

        <div className="view-head__meta">
          <span className="measure label-text">{endpointLabel(queryModality, targetModality)}</span>
        </div>
      </div>

      <form className="search-controls" onSubmit={handleSubmit} noValidate>
        <div className="search-controls__row">
          <div className="field">
            <span className="field__label">Query input modality</span>
            <div className="seg" role="group" aria-label="Query input modality">
              {MODALITIES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className="seg__btn"
                  aria-pressed={queryModality === m.id}
                  onClick={() => {
                    setQueryModality(m.id);
                    setQueryFile(null);
                    setError(null);
                  }}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <div className="field">
            <span className="field__label">Target collection</span>
            <div className="seg" role="group" aria-label="Target collection">
              {MODALITIES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className="seg__btn"
                  aria-pressed={targetModality === m.id}
                  onClick={() => {
                    setTargetModality(m.id);
                    setError(null);
                  }}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <div className="field">
            <label htmlFor="search-topk" className="field__label">
              Top results
            </label>
            <select
              id="search-topk"
              className="field__select measure"
              value={topK}
              onChange={(e) => setTopK(Number(e.target.value))}
            >
              {TOP_K_OPTIONS.map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="search-query-bar">
          {queryModality === 'text' ? (
            <div className="field">
              <label htmlFor="search-query-text" className="field__label">
                Semantic and lexical query
              </label>
              <input
                id="search-query-text"
                name="queryText"
                type="text"
                className="field__input"
                placeholder="Search across document chunks, OCR text, or transcripts"
                value={queryText}
                onChange={(e) => setQueryText(e.target.value)}
                aria-invalid={Boolean(error)}
                aria-describedby="search-help"
              />
            </div>
          ) : (
            <div className="field">
              <label htmlFor="search-query-file" className="field__label">
                {queryModality === 'image' ? 'Query image file' : 'Query audio file'}
              </label>
              <label className="file-trigger" style={{ minHeight: '40px', justifyContent: 'space-between' }}>
                <span className="inline-flex-gap">
                  {queryModality === 'image' ? (
                    <ImageIcon size={16} strokeWidth={1.75} aria-hidden="true" />
                  ) : (
                    <Mic size={16} strokeWidth={1.75} aria-hidden="true" />
                  )}
                  <span>
                    {queryFile
                      ? `${queryFile.name} (${formatBytes(queryFile.size)})`
                      : `Choose ${queryModality} file`}
                  </span>
                </span>
                <input
                  id="search-query-file"
                  type="file"
                  accept={
                    queryModality === 'image'
                      ? 'image/png,image/jpeg,image/webp'
                      : 'audio/mpeg,audio/wav,audio/mp4,audio/webm,video/mp4,video/webm'
                  }
                  onChange={(e) => {
                    setQueryFile(e.target.files?.[0] ?? null);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>
          )}

          <button
            type="submit"
            className="btn btn--primary"
            disabled={loading}
            aria-busy={loading}
          >
            {loading ? <span className="spinner" aria-hidden="true" /> : <Search size={16} strokeWidth={1.75} aria-hidden="true" />}
            <span>{loading ? 'Searching' : 'Run search'}</span>
          </button>

          {results !== null && (
            <button
              type="button"
              className="btn btn--quiet"
              onClick={() => {
                setResults(null);
                setWarning(null);
                setError(null);
              }}
            >
              Clear
            </button>
          )}
        </div>

        <p
          id="search-help"
          className={error ? 'field__help field__help--error' : 'field__help'}
          aria-live="polite"
        >
          {error || warning || 'Matches are filtered to your authenticated owner ID in Qdrant.'}
        </p>
      </form>

      {loading && (
        <div className="skeleton-list" aria-busy="true">
          <div className="skeleton-line skeleton-line--tall" />
          <div className="skeleton-line skeleton-line--tall" />
          <div className="skeleton-line skeleton-line--tall" />
        </div>
      )}

      {!loading && results === null && (
        <div className="state-box">
          <p>Select a query modality and target collection above to inspect raw similarity scores and matched snippets.</p>
        </div>
      )}

      {!loading && results !== null && results.length === 0 && (
        <div className="state-box">
          <p>No matching vectors returned for this query. Try broadening the prompt or indexing more files in Ingest.</p>
        </div>
      )}

      {!loading && results && results.length > 0 && (
        <div className="results-grid">
          {results.map((hit, idx) => {
            const filename =
              hit.filename ||
              hit.metadata?.filename ||
              hit.file_id ||
              `Result ${idx + 1}`;
            const page = hit.page ?? hit.metadata?.page;
            const snippet = hit.text || hit.ocr_text || hit.transcript;
            const imageUrl = hit.image_url || (isHttpUrl(hit.file_id) && targetModality === 'image' ? hit.file_id : undefined);
            const audioUrl = hit.audio_url || (isHttpUrl(hit.file_id) && targetModality === 'audio' ? hit.file_id : undefined);
            const segments = Array.isArray(hit.timestamps)
              ? hit.timestamps
              : Array.isArray(hit.timestamp)
                ? hit.timestamp
                : [];

            return (
              <article key={`${hit.id ?? idx}-${idx}`} className="result-row">
                <div className="result-row__head">
                  <strong style={{ fontWeight: 500, wordBreak: 'break-word' }}>{filename}</strong>
                  {typeof hit.score === 'number' && (
                    <span className="measure" style={{ color: 'var(--color-accent-2)' }}>
                      {hit.score.toFixed(3)}
                    </span>
                  )}
                </div>

                {page !== undefined && page !== null && (
                  <p className="label-text">
                    Page <span className="measure">{page}</span>
                  </p>
                )}

                {imageUrl && (
                  <div className="result-row__media">
                    <img
                      src={imageUrl}
                      alt={filename}
                      loading={idx === 0 ? 'eager' : 'lazy'}
                    />
                  </div>
                )}

                {audioUrl && (
                  <audio controls preload="metadata" src={audioUrl} style={{ width: '100%' }}>
                    Audio playback is not supported.
                  </audio>
                )}

                {snippet && (
                  <p style={{ color: 'var(--color-ink-2)', fontSize: 'var(--text-sm)', lineHeight: 1.55 }}>
                    {snippet.length > 320 ? `${snippet.slice(0, 320)}…` : snippet}
                  </p>
                )}

                {segments.length > 0 && (
                  <div className="segment-list">
                    {segments.slice(0, 4).map((seg, sIdx) => (
                      <div key={sIdx} className="segment-row">
                        <span className="measure label-text">
                          {formatSeconds(seg.start)}-{formatSeconds(seg.end)}
                        </span>
                        <span>{seg.text}</span>
                      </div>
                    ))}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
