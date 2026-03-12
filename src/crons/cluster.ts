import { Env } from "../types";
import { generateEmbedding, storeEmbedding, getAllEmbeddings, cosineSimilarity } from "../ai/embed";
import { logEvent } from "../db/events";

export async function runClustering(env: Env): Promise<{ embedded: number; clusters: number }> {
  // Find entities that need embedding (new or updated since last embedding)
  const needsEmbedding = await env.DB
    .prepare(
      `SELECT e.id, e.name, e.type, e.description
       FROM entities e
       LEFT JOIN embeddings em ON e.id = em.entity_id
       WHERE e.archived = 0
       AND (em.entity_id IS NULL OR e.updated_at > em.created_at)`
    )
    .all<{ id: string; name: string; type: string; description: string | null }>();

  let embedded = 0;

  // Embed in batches of 10
  const batch: Array<{ id: string; text: string }> = [];
  for (const entity of needsEmbedding.results) {
    const text = `${entity.name} (${entity.type}): ${entity.description ?? entity.name}`;
    batch.push({ id: entity.id, text });

    if (batch.length >= 10) {
      await embedBatch(env, batch);
      embedded += batch.length;
      batch.length = 0;
    }
  }

  if (batch.length > 0) {
    await embedBatch(env, batch);
    embedded += batch.length;
  }

  // Simple clustering pass
  const allEmbeddings = await getAllEmbeddings(env.DB);
  const threshold = 0.7;
  const clusters: string[][] = [];
  const assigned = new Set<string>();

  for (const item of allEmbeddings) {
    if (assigned.has(item.entity_id)) continue;
    const cluster = [item.entity_id];
    assigned.add(item.entity_id);

    for (const other of allEmbeddings) {
      if (assigned.has(other.entity_id)) continue;
      if (cosineSimilarity(item.vector, other.vector) >= threshold) {
        cluster.push(other.entity_id);
        assigned.add(other.entity_id);
      }
    }

    clusters.push(cluster);
  }

  await logEvent(env.DB, {
    type: "maintenance",
    detail: { action: "clustering", entities_embedded: embedded, clusters_found: clusters.length },
  });

  return { embedded, clusters: clusters.length };
}

async function embedBatch(env: Env, batch: Array<{ id: string; text: string }>): Promise<void> {
  for (const item of batch) {
    try {
      const vector = await generateEmbedding(env.AI, item.text);
      await storeEmbedding(env.DB, item.id, vector);
    } catch {
      // Skip failed embeddings, they'll be retried next run
    }
  }
}
