// --- Type Definitions ---
export interface FilePayload {
  path: string;
  content: string;
}

export interface ContentPart {
  type: 'markdown' | 'code';
  content: string;
  language?: string;
  path?: string;
}

export interface Chunk {
  parts: ContentPart[];
}

export interface Coverage {
  revision: string;
  included: number;
  missing: string[];
  excluded: string[];
}

export interface ProcessedOutput {
  coverage?: Coverage;
  tree: string;
  chunks: Chunk[];
  isChunked: boolean;
  token_estimate: number;
}
