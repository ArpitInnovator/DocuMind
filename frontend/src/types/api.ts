export type Modality = 'text' | 'image' | 'audio';

export interface UserProfile {
  id: string;
  email: string;
  name?: string | null;
  created_at?: string | null;
}

export interface AuthResponse {
  access_token: string;
  token_type?: string;
  user?: UserProfile;
}

export interface AudioSegment {
  text: string;
  start: number;
  end: number;
}

export interface Citation {
  id: number;
  modality: Modality | string;
  file_id?: string | null;
  page?: number | null;
  timestamp?: AudioSegment[] | number | null;
}

export interface ChatResponse {
  session_id: string;
  answer: string;
  citations: Citation[];
}

export interface EndSessionResponse {
  status: string;
  message: string;
}

export interface ChatTurn {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  createdAtUtc: string;
  attachments?: {
    imageName?: string;
    audioName?: string;
  };
  citations?: Citation[];
}

export interface SearchHit {
  id?: string | number;
  score?: number;
  text?: string;
  ocr_text?: string;
  transcript?: string;
  file_id?: string;
  filename?: string;
  page?: number;
  image_url?: string;
  audio_url?: string;
  timestamp?: AudioSegment[] | number;
  timestamps?: AudioSegment[];
  metadata?: {
    filename?: string;
    page?: number;
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

export interface SearchResponse {
  query?: string;
  query_type?: string;
  query_image?: string;
  query_audio?: string;
  top_k?: number;
  warning?: string;
  results: SearchHit[];
}

export interface UploadDocumentResponse {
  status: string;
  filename: string;
  total_chunks: number;
  vectors_inserted: number;
  pages_in_chunks: number[];
  sample_chunk?: {
    text?: string;
    metadata?: {
      filename?: string;
      page?: number;
    };
  } | null;
}

export interface UploadImageResponse {
  file_id: string;
  image_url: string;
  width: number;
  height: number;
  format: string;
  owner_id: string;
}

export interface UploadAudioResponse {
  audio_url: string;
  filename: string;
  file_id: string;
  status: string;
  message: string;
  created_at: string;
}

export interface BootstrapTfidfResponse {
  status: string;
  message: string;
  num_documents: number;
}

export interface HealthResponse {
  message: string;
  status: string;
  env: string;
}

export interface QdrantHealthResponse {
  status: string;
  collections: string[];
}

export interface LlmHealthResponse {
  status: string;
  reply?: string;
  message?: string;
}
