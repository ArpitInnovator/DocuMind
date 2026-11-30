# DocuMind Frontend

React + TypeScript + Vite interface for the DocuMind Multimodal RAG backend, styled using the Hallmark **Rim** design system (`dark/grotesk-sans/warm`, Switzer 500 + Geist Mono tabular measurements, zero-radius hairline surfaces).

## Commands

```bash
npm install
npm run dev      # Starts Vite dev server on http://localhost:5173 with proxy to :8000
npm run build    # Type-checks with tsc and builds production bundle into dist/
npm run preview  # Previews production build locally
```

## Environment Variables

Copy `frontend/.env.example` to `frontend/.env` if you need custom origins:

- `VITE_BACKEND_URL` — Proxy target for `/api`, `/auth`, `/health`, and `/admin` in `vite.config.mjs` (defaults to `http://127.0.0.1:8000`).
- `VITE_API_BASE_URL` — Direct API origin for production builds when frontend and backend are hosted on separate domains.
- `VITE_GOOGLE_CLIENT_ID` — Optional Google OAuth client ID matching backend configuration.

## Workspace Views

- **Ask (`#ask`)**: Multimodal chat (`POST /api/chat`) supporting text, ephemeral image attachments, and ephemeral audio attachments, paired with a live **Citation Ledger** (`GET /api/citations/{session_id}/{citation_id}`) and session cleanup (`POST /api/chat/end`).
- **Search (`#search`)**: Direct cross-modal retrieval matrix across `text`, `image`, and `audio` Qdrant collections without invoking the LLM.
- **Ingest (`#ingest`)**: Dedicated upload lanes for PDF/DOCX documents, images, and audio recordings, plus `POST /admin/bootstrap-tfidf`.
- **System (`#system`)**: Live FastAPI, Qdrant, and Groq LLM probes, runtime API origin override, and JWT session management.
