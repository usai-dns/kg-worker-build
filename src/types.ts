export interface Env {
  DB: D1Database;
  AI: Ai;
  KG_AUTH_SECRET: string;
  ENVIRONMENT: string;
}

export interface Entity {
  id: string;
  name: string;
  type: string;
  description: string | null;
  confidence: number;
  source: string | null;
  created_at: string;
  updated_at: string;
  accessed_at: string;
  archived: number;
}

export interface Relationship {
  id: string;
  source_id: string;
  target_id: string;
  relation: string;
  weight: number;
  context: string | null;
  source: string | null;
  created_at: string;
  validated_at: string | null;
}

export interface Fragment {
  id: string;
  content: string;
  source_type: string;
  source_id: string | null;
  entity_ids: string | null;
  created_at: string;
}

export interface Event {
  id: string;
  type: string;
  detail: string | null;
  session_id: string | null;
  created_at: string;
}

export interface Embedding {
  entity_id: string;
  vector: ArrayBuffer;
  model: string;
  created_at: string;
}

export function generateId(): string {
  return crypto.randomUUID();
}

export function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

export function htmlResponse(html: string, status = 200): Response {
  return new Response(html, {
    status,
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}

export function errorResponse(message: string, status = 400): Response {
  return jsonResponse({ error: message }, status);
}
