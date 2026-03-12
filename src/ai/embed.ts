const EMBEDDING_MODEL = "@cf/baai/bge-base-en-v1.5";
const EMBEDDING_DIMENSIONS = 768;

export async function generateEmbedding(ai: Ai, text: string): Promise<Float32Array> {
  const response = await ai.run(EMBEDDING_MODEL, { text: [text] });
  const data = response as { data: number[][] };
  return new Float32Array(data.data[0]);
}

export async function generateEmbeddings(ai: Ai, texts: string[]): Promise<Float32Array[]> {
  if (texts.length === 0) return [];

  const response = await ai.run(EMBEDDING_MODEL, { text: texts });
  const data = response as { data: number[][] };
  return data.data.map((vec) => new Float32Array(vec));
}

export function cosineSimilarity(a: Float32Array, b: Float32Array): number {
  let dotProduct = 0;
  let normA = 0;
  let normB = 0;

  for (let i = 0; i < a.length; i++) {
    dotProduct += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }

  const denominator = Math.sqrt(normA) * Math.sqrt(normB);
  if (denominator === 0) return 0;
  return dotProduct / denominator;
}

export async function storeEmbedding(db: D1Database, entityId: string, vector: Float32Array): Promise<void> {
  const buffer = vector.buffer;
  await db
    .prepare(
      `INSERT OR REPLACE INTO embeddings (entity_id, vector, model, created_at)
       VALUES (?, ?, ?, datetime('now'))`
    )
    .bind(entityId, buffer, EMBEDDING_MODEL)
    .run();
}

export async function getEmbedding(db: D1Database, entityId: string): Promise<Float32Array | null> {
  const row = await db
    .prepare("SELECT vector FROM embeddings WHERE entity_id = ?")
    .bind(entityId)
    .first<{ vector: ArrayBuffer }>();

  if (!row) return null;
  return new Float32Array(row.vector);
}

export async function getAllEmbeddings(db: D1Database): Promise<{ entity_id: string; vector: Float32Array }[]> {
  const result = await db
    .prepare("SELECT entity_id, vector FROM embeddings")
    .all<{ entity_id: string; vector: ArrayBuffer }>();

  return result.results.map((row) => ({
    entity_id: row.entity_id,
    vector: new Float32Array(row.vector),
  }));
}

export { EMBEDDING_MODEL, EMBEDDING_DIMENSIONS };
