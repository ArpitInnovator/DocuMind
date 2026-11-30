import type {
  AuthResponse,
  BootstrapTfidfResponse,
  ChatResponse,
  Citation,
  EndSessionResponse,
  HealthResponse,
  LlmHealthResponse,
  Modality,
  QdrantHealthResponse,
  SearchResponse,
  UploadAudioResponse,
  UploadDocumentResponse,
  UploadImageResponse,
  UserProfile,
} from '../types/api';

const TOKEN_STORAGE_KEY = 'documind_jwt';
const API_BASE_STORAGE_KEY = 'documind_api_base';

export class ApiError extends Error {
  status: number;
  detail: string;

  constructor(status: number, detail: string) {
    super(detail);
    this.name = 'ApiError';
    this.status = status;
    this.detail = detail;
  }
}

export function getApiBaseUrl(): string {
  const override = localStorage.getItem(API_BASE_STORAGE_KEY);
  if (override && override.trim()) {
    return override.trim().replace(/\/+$/, '');
  }
  const envUrl = import.meta.env.VITE_API_BASE_URL as string | undefined;
  if (envUrl && envUrl.trim()) {
    return envUrl.trim().replace(/\/+$/, '');
  }
  return '';
}

export function setApiBaseUrl(url: string): void {
  const clean = url.trim().replace(/\/+$/, '');
  if (!clean) {
    localStorage.removeItem(API_BASE_STORAGE_KEY);
  } else {
    localStorage.setItem(API_BASE_STORAGE_KEY, clean);
  }
}

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredToken(token: string | null): void {
  if (!token) {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  } else {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  }
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  requireAuth = true,
): Promise<T> {
  const base = getApiBaseUrl();
  const headers = new Headers(options.headers);
  const token = getStoredToken();

  if (requireAuth && token) {
    headers.set('Authorization', `Bearer ${token}`);
  } else if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
  if (!isFormData && options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  let response: Response;
  try {
    response = await fetch(`${base}${path}`, {
      ...options,
      headers,
    });
  } catch {
    throw new ApiError(
      0,
      'Could not reach the backend server. Start FastAPI on port 8000 or update the API origin in System.',
    );
  }

  const contentType = response.headers.get('content-type') || '';
  const isJson = contentType.includes('application/json');
  const payload = isJson ? await response.json().catch(() => null) : await response.text().catch(() => '');

  if (!response.ok) {
    const detail =
      (payload && typeof payload === 'object' && 'detail' in payload && String(payload.detail)) ||
      (payload && typeof payload === 'object' && 'message' in payload && String(payload.message)) ||
      (typeof payload === 'string' && payload) ||
      `Request failed with HTTP ${response.status}`;
    throw new ApiError(response.status, detail);
  }

  return payload as T;
}

/* Auth */
export function devLogin(email: string, name: string): Promise<AuthResponse> {
  return request<AuthResponse>(
    '/auth/dev-login',
    {
      method: 'POST',
      body: JSON.stringify({ email, name }),
    },
    false,
  );
}

export function googleLogin(idToken: string): Promise<AuthResponse> {
  return request<AuthResponse>(
    '/auth/google',
    {
      method: 'POST',
      body: JSON.stringify({ id_token_str: idToken }),
    },
    false,
  );
}

export function getMe(): Promise<UserProfile> {
  return request<UserProfile>('/auth/me');
}

/* Health & Admin */
export function getHealth(): Promise<HealthResponse> {
  return request<HealthResponse>('/health', {}, false);
}

export function getQdrantHealth(): Promise<QdrantHealthResponse> {
  return request<QdrantHealthResponse>('/health/qdrant', {}, false);
}

export function getLlmHealth(): Promise<LlmHealthResponse> {
  return request<LlmHealthResponse>('/health/llm', {}, false);
}

export function bootstrapTfidf(): Promise<BootstrapTfidfResponse> {
  return request<BootstrapTfidfResponse>('/admin/bootstrap-tfidf', {
    method: 'POST',
  });
}

/* Chat & Citations */
export function sendChatTurn(params: {
  message?: string;
  image?: File | null;
  audio?: File | null;
  sessionId?: string | null;
}): Promise<ChatResponse> {
  const form = new FormData();
  if (params.message && params.message.trim()) {
    form.append('message', params.message.trim());
  }
  if (params.image) {
    form.append('image', params.image);
  }
  if (params.audio) {
    form.append('audio', params.audio);
  }
  if (params.sessionId) {
    form.append('session_id', params.sessionId);
  }
  return request<ChatResponse>('/api/chat', {
    method: 'POST',
    body: form,
  });
}

export function endChatSession(sessionId: string): Promise<EndSessionResponse> {
  const form = new FormData();
  form.append('session_id', sessionId);
  return request<EndSessionResponse>('/api/chat/end', {
    method: 'POST',
    body: form,
  });
}

export function resolveCitation(sessionId: string, citationId: number): Promise<Citation> {
  return request<Citation>(`/api/citations/${encodeURIComponent(sessionId)}/${citationId}`);
}

/* Ingestion */
export function uploadDocument(file: File): Promise<UploadDocumentResponse> {
  const form = new FormData();
  form.append('file', file);
  return request<UploadDocumentResponse>('/api/upload-admin', {
    method: 'POST',
    body: form,
  });
}

export function uploadImage(file: File): Promise<UploadImageResponse> {
  const form = new FormData();
  form.append('file', file);
  return request<UploadImageResponse>('/api/upload/image', {
    method: 'POST',
    body: form,
  });
}

export function uploadAudio(file: File): Promise<UploadAudioResponse> {
  const form = new FormData();
  form.append('file', file);
  return request<UploadAudioResponse>('/api/audio/upload', {
    method: 'POST',
    body: form,
  });
}

/* Cross-modal Search */
export function runCrossModalSearch(params: {
  queryModality: Modality;
  targetModality: Modality;
  queryText?: string;
  file?: File | null;
  topK: number;
}): Promise<SearchResponse> {
  const { queryModality, targetModality, queryText, file, topK } = params;

  if (queryModality === 'text') {
    const body = JSON.stringify({ query: (queryText || '').trim(), top_k: topK });
    if (targetModality === 'text') {
      return request<SearchResponse>('/api/search/text', { method: 'POST', body });
    }
    if (targetModality === 'image') {
      return request<SearchResponse>('/api/search/image/text_to_image_search', { method: 'POST', body });
    }
    return request<SearchResponse>('/api/search/audio/text_to_audio', { method: 'POST', body });
  }

  const form = new FormData();
  if (file) {
    form.append('file', file);
  }
  form.append('top_k', String(topK));

  if (queryModality === 'image') {
    if (targetModality === 'image') {
      return request<SearchResponse>('/api/search/image/image_to_image_search', { method: 'POST', body: form });
    }
    if (targetModality === 'text') {
      return request<SearchResponse>('/api/search/image/image_to_text_search', { method: 'POST', body: form });
    }
    return request<SearchResponse>('/api/search/image/image_to_audio_search', { method: 'POST', body: form });
  }

  if (targetModality === 'audio') {
    return request<SearchResponse>('/api/search/audio/audio_to_audio', { method: 'POST', body: form });
  }
  if (targetModality === 'text') {
    return request<SearchResponse>('/api/search/audio/audio_to_text', { method: 'POST', body: form });
  }
  return request<SearchResponse>('/api/search/audio/audio_to_image', { method: 'POST', body: form });
}
