import { Env } from "../types";
import { logEvent } from "../db/events";

export async function runConfidenceDecay(env: Env): Promise<{ decayed: number; flagged: number; archived: number }> {
  // Reduce confidence by 0.01 for entities not accessed in 7+ days
  const decayResult = await env.DB
    .prepare(
      `UPDATE entities
       SET confidence = MAX(confidence - 0.01, 0),
           updated_at = datetime('now')
       WHERE archived = 0
       AND accessed_at < datetime('now', '-7 days')
       AND confidence > 0`
    )
    .run();

  const decayed = decayResult.meta.changes;

  // Flag entities below 0.3 confidence (they'll show in dashboard)
  const flaggedResult = await env.DB
    .prepare(
      "SELECT COUNT(*) as count FROM entities WHERE archived = 0 AND confidence < 0.3 AND confidence > 0.1"
    )
    .first<{ count: number }>();
  const flagged = flaggedResult?.count ?? 0;

  // Archive entities below 0.1 confidence
  const archiveResult = await env.DB
    .prepare(
      `UPDATE entities
       SET archived = 1, updated_at = datetime('now')
       WHERE archived = 0 AND confidence <= 0.1`
    )
    .run();
  const archived = archiveResult.meta.changes;

  // Update relationship weights: inherit the lower confidence of endpoints
  await env.DB
    .prepare(
      `UPDATE relationships
       SET weight = (
         SELECT MIN(e.confidence)
         FROM entities e
         WHERE e.id = relationships.source_id OR e.id = relationships.target_id
       )
       WHERE EXISTS (
         SELECT 1 FROM entities e
         WHERE (e.id = relationships.source_id OR e.id = relationships.target_id)
         AND e.confidence < relationships.weight
       )`
    )
    .run();

  await logEvent(env.DB, {
    type: "maintenance",
    detail: { action: "confidence_decay", decayed, flagged, archived },
  });

  return { decayed, flagged, archived };
}
