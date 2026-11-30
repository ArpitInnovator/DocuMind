import { useState } from 'react';
import { FileText, Image as ImageIcon, Layers, Mic, Upload } from 'lucide-react';
import {
  ApiError,
  bootstrapTfidf,
  uploadAudio,
  uploadDocument,
  uploadImage,
} from '../api/client';
import { formatBytes, formatUtcStamp, formatUtcTime } from '../utils/format';

interface IngestWorkspaceProps {
  authenticated: boolean;
  onRequireAuth: () => void;
}

interface IngestRecord {
  id: string;
  filename: string;
  modality: 'text' | 'image' | 'audio';
  status: string;
  summary: string;
  timestampUtc: string;
}

export function IngestWorkspace({ authenticated, onRequireAuth }: IngestWorkspaceProps) {
  const [docFile, setDocFile] = useState<File | null>(null);
  const [docBusy, setDocBusy] = useState(false);
  const [docMsg, setDocMsg] = useState<{ error: boolean; text: string } | null>(null);

  const [imgFile, setImgFile] = useState<File | null>(null);
  const [imgBusy, setImgBusy] = useState(false);
  const [imgMsg, setImgMsg] = useState<{ error: boolean; text: string } | null>(null);

  const [audFile, setAudFile] = useState<File | null>(null);
  const [audBusy, setAudBusy] = useState(false);
  const [audMsg, setAudMsg] = useState<{ error: boolean; text: string } | null>(null);

  const [tfidfBusy, setTfidfBusy] = useState(false);
  const [tfidfMsg, setTfidfMsg] = useState<{ error: boolean; text: string } | null>(null);

  const [records, setRecords] = useState<IngestRecord[]>([]);

  const handleDocUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    setDocMsg(null);
    if (!authenticated) {
      onRequireAuth();
      return;
    }
    if (!docFile) {
      setDocMsg({ error: true, text: 'Choose a PDF or DOCX document first.' });
      return;
    }

    setDocBusy(true);
    try {
      const res = await uploadDocument(docFile);
      const summary = `${res.total_chunks} chunks, ${res.vectors_inserted} vectors across ${res.pages_in_chunks.length} pages`;
      setDocMsg({ error: false, text: `Indexed ${res.filename}: ${summary}.` });
      setRecords((prev) => [
        {
          id: `doc-${Date.now()}`,
          filename: res.filename,
          modality: 'text',
          status: res.status,
          summary,
          timestampUtc: formatUtcTime(),
        },
        ...prev,
      ]);
      setDocFile(null);
    } catch (err) {
      setDocMsg({
        error: true,
        text: err instanceof ApiError ? err.detail : 'Document indexing failed.',
      });
    } finally {
      setDocBusy(false);
    }
  };

  const handleImageUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    setImgMsg(null);
    if (!authenticated) {
      onRequireAuth();
      return;
    }
    if (!imgFile) {
      setImgMsg({ error: true, text: 'Choose a PNG, JPEG, GIF, or WebP image first.' });
      return;
    }

    setImgBusy(true);
    try {
      const res = await uploadImage(imgFile);
      const summary = `${res.width}x${res.height} ${res.format.toUpperCase()} (${res.file_id})`;
      setImgMsg({ error: false, text: `Indexed image ${imgFile.name} (${res.width}x${res.height}).` });
      setRecords((prev) => [
        {
          id: `img-${Date.now()}`,
          filename: imgFile.name,
          modality: 'image',
          status: 'indexed',
          summary,
          timestampUtc: formatUtcTime(),
        },
        ...prev,
      ]);
      setImgFile(null);
    } catch (err) {
      setImgMsg({
        error: true,
        text: err instanceof ApiError ? err.detail : 'Image upload and indexing failed.',
      });
    } finally {
      setImgBusy(false);
    }
  };

  const handleAudioUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    setAudMsg(null);
    if (!authenticated) {
      onRequireAuth();
      return;
    }
    if (!audFile) {
      setAudMsg({ error: true, text: 'Choose an MP3, WAV, MP4, or WebM audio file first.' });
      return;
    }

    setAudBusy(true);
    try {
      const res = await uploadAudio(audFile);
      setAudMsg({ error: false, text: res.message });
      setRecords((prev) => [
        {
          id: `aud-${Date.now()}`,
          filename: res.filename,
          modality: 'audio',
          status: res.status,
          summary: `Job ID ${res.file_id}`,
          timestampUtc: formatUtcStamp(res.created_at),
        },
        ...prev,
      ]);
      setAudFile(null);
    } catch (err) {
      setAudMsg({
        error: true,
        text: err instanceof ApiError ? err.detail : 'Audio upload failed.',
      });
    } finally {
      setAudBusy(false);
    }
  };

  const handleBootstrapTfidf = async () => {
    setTfidfMsg(null);
    if (!authenticated) {
      onRequireAuth();
      return;
    }

    setTfidfBusy(true);
    try {
      const res = await bootstrapTfidf();
      setTfidfMsg({
        error: false,
        text: `${res.message} (${res.num_documents} text chunks scanned).`,
      });
    } catch (err) {
      setTfidfMsg({
        error: true,
        text: err instanceof ApiError ? err.detail : 'TF-IDF bootstrap failed.',
      });
    } finally {
      setTfidfBusy(false);
    }
  };

  return (
    <section aria-labelledby="ingest-heading">
      <div className="view-head">
        <div className="view-head__copy">
          <h1 id="ingest-heading" className="view-head__title">
            Corpus ingestion lanes
          </h1>
          <p className="view-head__lead">
            Upload documents, images, and audio recordings into your owner-scoped Qdrant collections before querying.
          </p>
        </div>

        <div className="view-head__meta">
          <button
            type="button"
            className="btn btn--quiet"
            onClick={handleBootstrapTfidf}
            disabled={tfidfBusy}
            aria-busy={tfidfBusy}
          >
            {tfidfBusy ? <span className="spinner" aria-hidden="true" /> : <Layers size={16} strokeWidth={1.75} aria-hidden="true" />}
            <span>{tfidfBusy ? 'Fitting TF-IDF' : 'Bootstrap TF-IDF'}</span>
          </button>
        </div>
      </div>

      {tfidfMsg && (
        <div
          className={tfidfMsg.error ? 'panel state-box--error' : 'panel'}
          role="status"
          aria-live="polite"
          style={{ marginBottom: 'var(--space-lg)' }}
        >
          <p className={tfidfMsg.error ? 'field__help--error' : ''}>{tfidfMsg.text}</p>
        </div>
      )}

      <div className="ingest-lanes">
        <form className="ingest-lane" onSubmit={handleDocUpload} noValidate>
          <div className="ingest-lane__head">
            <h2 className="ingest-lane__title">
              <FileText size={20} strokeWidth={1.75} aria-hidden="true" />
              <span>Documents</span>
            </h2>
            <p className="label-text">
              PDF and DOCX up to <span className="measure">200&nbsp;MB</span>. Extracts pages, chunks, and indexes via BGE-M3.
            </p>
          </div>

          <div className="ingest-drop">
            <label htmlFor="upload-doc-input" className="file-trigger">
              <Upload size={16} strokeWidth={1.75} aria-hidden="true" />
              <span>{docFile ? docFile.name : 'Select PDF or DOCX'}</span>
              <input
                id="upload-doc-input"
                type="file"
                accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                disabled={docBusy}
                onChange={(e) => {
                  setDocFile(e.target.files?.[0] ?? null);
                  setDocMsg(null);
                  e.target.value = '';
                }}
              />
            </label>
            <span className="measure label-text">
              {docFile ? formatBytes(docFile.size) : 'POST /api/upload-admin'}
            </span>
          </div>

          <div>
            <p
              className={docMsg?.error ? 'field__help field__help--error' : 'field__help'}
              aria-live="polite"
            >
              {docMsg?.text || ''}
            </p>
            <button
              type="submit"
              className="btn btn--primary"
              style={{ width: '100%', marginTop: 'var(--space-xs)' }}
              disabled={docBusy}
              aria-busy={docBusy}
            >
              {docBusy ? <span className="spinner" aria-hidden="true" /> : <Upload size={16} strokeWidth={1.75} aria-hidden="true" />}
              <span>{docBusy ? 'Indexing document' : 'Index document'}</span>
            </button>
          </div>
        </form>

        <form className="ingest-lane" onSubmit={handleImageUpload} noValidate>
          <div className="ingest-lane__head">
            <h2 className="ingest-lane__title">
              <ImageIcon size={20} strokeWidth={1.75} aria-hidden="true" />
              <span>Images</span>
            </h2>
            <p className="label-text">
              JPEG, PNG, GIF, or WebP up to <span className="measure">50&nbsp;MB</span>. Uploads to Cloudinary and indexes CLIP or OCR.
            </p>
          </div>

          <div className="ingest-drop">
            <label htmlFor="upload-img-input" className="file-trigger">
              <Upload size={16} strokeWidth={1.75} aria-hidden="true" />
              <span>{imgFile ? imgFile.name : 'Select image file'}</span>
              <input
                id="upload-img-input"
                type="file"
                accept="image/jpeg,image/png,image/gif,image/webp"
                disabled={imgBusy}
                onChange={(e) => {
                  setImgFile(e.target.files?.[0] ?? null);
                  setImgMsg(null);
                  e.target.value = '';
                }}
              />
            </label>
            <span className="measure label-text">
              {imgFile ? formatBytes(imgFile.size) : 'POST /api/upload/image'}
            </span>
          </div>

          <div>
            <p
              className={imgMsg?.error ? 'field__help field__help--error' : 'field__help'}
              aria-live="polite"
            >
              {imgMsg?.text || ''}
            </p>
            <button
              type="submit"
              className="btn"
              style={{ width: '100%', marginTop: 'var(--space-xs)' }}
              disabled={imgBusy}
              aria-busy={imgBusy}
            >
              {imgBusy ? <span className="spinner" aria-hidden="true" /> : <Upload size={16} strokeWidth={1.75} aria-hidden="true" />}
              <span>{imgBusy ? 'Indexing image' : 'Index image'}</span>
            </button>
          </div>
        </form>

        <form className="ingest-lane" onSubmit={handleAudioUpload} noValidate>
          <div className="ingest-lane__head">
            <h2 className="ingest-lane__title">
              <Mic size={20} strokeWidth={1.75} aria-hidden="true" />
              <span>Audio</span>
            </h2>
            <p className="label-text">
              MP3, WAV, MP4, or WebM up to <span className="measure">100&nbsp;MB</span>. Transcribed and indexed in background.
            </p>
          </div>

          <div className="ingest-drop">
            <label htmlFor="upload-aud-input" className="file-trigger">
              <Upload size={16} strokeWidth={1.75} aria-hidden="true" />
              <span>{audFile ? audFile.name : 'Select audio file'}</span>
              <input
                id="upload-aud-input"
                type="file"
                accept="audio/mpeg,audio/wav,audio/mp4,audio/webm,video/mp4,video/webm"
                disabled={audBusy}
                onChange={(e) => {
                  setAudFile(e.target.files?.[0] ?? null);
                  setAudMsg(null);
                  e.target.value = '';
                }}
              />
            </label>
            <span className="measure label-text">
              {audFile ? formatBytes(audFile.size) : 'POST /api/audio/upload'}
            </span>
          </div>

          <div>
            <p
              className={audMsg?.error ? 'field__help field__help--error' : 'field__help'}
              aria-live="polite"
            >
              {audMsg?.text || ''}
            </p>
            <button
              type="submit"
              className="btn"
              style={{ width: '100%', marginTop: 'var(--space-xs)' }}
              disabled={audBusy}
              aria-busy={audBusy}
            >
              {audBusy ? <span className="spinner" aria-hidden="true" /> : <Upload size={16} strokeWidth={1.75} aria-hidden="true" />}
              <span>{audBusy ? 'Uploading audio' : 'Upload audio'}</span>
            </button>
          </div>
        </form>
      </div>

      <div>
        <div className="inline-flex-gap" style={{ justifyContent: 'space-between', marginBottom: 'var(--space-md)' }}>
          <h2>Session ingestion log</h2>
          <span className="measure label-text">{records.length} items</span>
        </div>

        {records.length === 0 ? (
          <div className="state-box">
            <p>Files uploaded during this browser session appear here with their vector counts and background status.</p>
          </div>
        ) : (
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Filename</th>
                  <th scope="col">Modality</th>
                  <th scope="col">Status</th>
                  <th scope="col">Indexing output</th>
                  <th scope="col">Time</th>
                </tr>
              </thead>
              <tbody>
                {records.map((rec) => (
                  <tr key={rec.id}>
                    <td>{rec.filename}</td>
                    <td className="measure">{rec.modality}</td>
                    <td className="measure">{rec.status}</td>
                    <td className="measure">{rec.summary}</td>
                    <td className="measure">{rec.timestampUtc}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
