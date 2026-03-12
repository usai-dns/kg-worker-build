import { Env, Entity, jsonResponse, errorResponse } from "../types";
import { searchEntities } from "../db/entities";
import { searchRelationships } from "../db/relationships";
import { searchFragments } from "../db/fragments";
import { logEvent } from "../db/events";
import { generateEmbedding, getAllEmbeddings, cosineSimilarity } from "../ai/embed";

export async function handleQuery(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const q = url.searchParams.get("q");
  const semantic = url.searchParams.get("semantic") === "true";
  const type = url.searchParams.get("type") ?? undefined;
  const limit = parseInt(url.searchParams.get("limit") ?? "20", 10);

  if (!q) {
    return errorResponse("Missing query parameter 'q'");
  }

  let entities: Entity[] = [];
  let semanticResults: Array<{ entity_id: string; score: number }> = [];

  if (semantic) {
    try {
      const queryVector = await generateEmbedding(env.AI, q);
      const allEmbeddings = await getAllEmbeddings(env.DB);

      const scored = allEmbeddings
        .map((e) => ({
          entity_id: e.entity_id,
          score: cosineSimilarity(queryVector, e.vector),
        }))
        .sort((a, b) => b.score - a.score)
        .slice(0, limit);

      semanticResults = scored;

      // Fetch the entity details for semantic matches
      if (scored.length > 0) {
        const ids = scored.map((s) => s.entity_id);
        const placeholders = ids.map(() => "?").join(", ");
        const result = await env.DB
          .prepare(`SELECT * FROM entities WHERE id IN (${placeholders}) AND archived = 0`)
          .bind(...ids)
          .all<Entity>();
        entities = result.results;
      }
    } catch {
      // Fall back to keyword search if semantic fails
      entities = await searchEntities(env.DB, q, { type, limit });
    }
  } else {
    entities = await searchEntities(env.DB, q, { type, limit });
  }

  const relationships = await searchRelationships(env.DB, q, limit);
  const fragments = await searchFragments(env.DB, q, limit);

  await logEvent(env.DB, {
    type: "query",
    detail: { query: q, semantic, results: entities.length + relationships.length + fragments.length },
  });

  return jsonResponse({
    entities: semantic
      ? entities.map((e) => ({
          ...e,
          similarity: semanticResults.find((s) => s.entity_id === e.id)?.score ?? null,
        }))
      : entities,
    relationships,
    fragments,
  });
}
