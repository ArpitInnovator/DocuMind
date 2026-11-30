# DocuMind (SIH 25231 Prototype)

Multimodal Retrieval-Augmented Generation (RAG) workspace for indexing documents, images, and audio recordings into Qdrant and querying them with grounded citations.

## Repository Layout

- `backend/` — FastAPI service (`backend/app/main.py`) providing ingestion, cross-modal retrieval, session-scoped multimodal chat, citation resolution, authentication, and service health probes.
- `frontend/` — Vite + React + TypeScript workspace built with the Hallmark **Rim** design system (`frontend/src/styles/tokens.css`, `base.css`, `app.css`), connected to the FastAPI backend.

## Prerequisites

- Python 3.10+ (for FastAPI backend)
- Node.js 18+ and npm (for Vite frontend)
- Qdrant Cloud/local URL & API key, Groq API key, and (for image/audio uploads) Cloudinary credentials

## Backend Setup

1. Copy the example environment file and populate your credentials (never commit `.env`):

```bash
cp backend/.env.example backend/.env
```

Required / key variables in `backend/.env`:
- `QDRANT_URL`, `QDRANT_API_KEY`
- `GROQ_API_KEY`
- `ENV=development` (enables `/auth/dev-login` for local prototype testing)
- `JWT_SECRET_KEY`, `JWT_ALGORITHM=HS256`, `JWT_ACCESS_TOKEN_EXPIRE_DAYS=7`
- `GOOGLE_CLIENT_ID` (optional for local dev; required for `/auth/google`)
- `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` (required for image/audio uploads and chat attachments)
- `HF_API_TOKEN`, `GOOGLE_APPLICATION_CREDENTIALS`, `CLIP_MODEL_PATH`, `IMAGE_EMBEDDING_MODE=auto`

2. Create a virtual environment and install dependencies:

```bash
cd backend/app
python -m venv ../venv
# Windows PowerShell: ..\venv\Scripts\Activate.ps1
# macOS/Linux: source ../venv/bin/activate
pip install -r requirements.txt
```

3. Run the FastAPI server from `backend/`:

```bash
cd backend
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Interactive API docs are available at `http://127.0.0.1:8000/docs`.

## Frontend Setup

1. Install dependencies and start the Vite development server:

```bash
cd frontend
npm install
npm run dev
```

2. Open `http://localhost:5173`. By default, `frontend/vite.config.mjs` proxies `/api`, `/auth`, `/health`, and `/admin` requests to `http://127.0.0.1:8000` (override with `VITE_BACKEND_URL` in `frontend/.env`, or change the API origin directly in the **System** tab).

3. Build for production:

```bash
cd frontend
npm run build
```

## Authentication & Workspace Flows

Every upload, search, and chat request is scoped to the authenticated user's ID in Qdrant:

- **Development login (`POST /auth/dev-login`)**: Available when `ENV=development` on the backend. Issues a signed JWT for local workspace testing without setting up Google OAuth.
- **Google OAuth (`POST /auth/google`)**: Verifies a Google Identity Services ID token against `GOOGLE_CLIENT_ID` and returns a workspace JWT.
- **Current user (`GET /auth/me`)**: Verifies the active Bearer token and returns the user profile.

### Connected Backend Endpoints

| Workspace View | Endpoints Wired |
| --- | --- |
| **Ask** | `POST /api/chat`, `POST /api/chat/end`, `GET /api/citations/{session_id}/{citation_id}` |
| **Search** | `POST /api/search/text`, `POST /api/search/image/{text_to_image_search,image_to_image_search,image_to_text_search,image_to_audio_search}`, `POST /api/search/audio/{text_to_audio,audio_to_audio,audio_to_text,audio_to_image}` |
| **Ingest** | `POST /api/upload-admin` (`.pdf`, `.docx`), `POST /api/upload/image`, `POST /api/audio/upload`, `POST /admin/bootstrap-tfidf` |
| **System** | `GET /health`, `GET /health/qdrant`, `GET /health/llm`, `POST /auth/dev-login`, `POST /auth/google`, `GET /auth/me` |

## Security & Git Hygiene

- Do not commit `.env`, `*.env`, `backend/app.db`, `frontend/dist/`, `node_modules/`, or any virtual environment directories (`backend/app/venv/`, `venv/`).
- Rotate any API keys that were ever stored locally outside `.gitignore`.
