import { Env } from "../types";
import { logEvent } from "../db/events";

export async function runJanitor(env: Env): Promise<{ orphans: number; duplicates: number; broken: number }> {
  let orphans = 0;
  let duplicates = 0;
  let broken = 0;

  // 1. Find orphaned entities: no relationships, no access in 30+ days
  const orphanedResult = await env.DB
    .prepare(
      `SELECT e.id FROM entities e
       WHERE e.archived = 0
       AND e.accessed_at < datetime('now', '-30 days')
       AND NOT EXISTS (SELECT 1 FROM relationships r WHERE r.source_id = e.id OR r.target_id = e.id)`
    )
    .all<{ id: string }>();

  for (const row of orphanedResult.results) {
    await env.DB
      .prepare("UPDATE entities SET archived = 1, updated_at = datetime('now') WHERE id = ?")
      .bind(row.id)
      .run();
    orphans++;
  }

  // 2. Merge duplicate entities (same name + type, keep the one with highest confidence)
  const dupeResult = await env.DB
    .prepare(
      `SELECT name, type, COUNT(*) as cnt FROM entities
       WHERE archived = 0
       GROUP BY name, type
       HAVING cnt > 1`
    )
    .all<{ name: string; type: string; cnt: number }>();

  for (const dupe of dupeResult.results) {
    const instances = await env.DB
      .prepare(
        "SELECT id, confidence FROM entities WHERE name = ? AND type = ? AND archived = 0 ORDER BY confidence DESC"
      )
      .bind(dupe.name, dupe.type)
      .all<{ id: string; confidence: number }>();

    const keep = instances.results[0];
    const toMerge = instances.results.slice(1);

    for (const old of toMerge) {
      // Repoint relationships
      await env.DB
        .prepare("UPDATE relationships SET source_id = ? WHERE source_id = ?")
        .bind(keep.id, old.id)
        .run();
      await env.DB
        .prepare("UPDATE relationships SET target_id = ? WHERE target_id = ?")
        .bind(keep.id, old.id)
        .run();
      // Archive the duplicate
      await env.DB
        .prepare("UPDATE entities SET archived = 1, updated_at = datetime('now') WHERE id = ?")
        .bind(old.id)
        .run();
      duplicates++;
    }
  }

  // 3. Remove broken relationships (pointing to nonexistent or archived entities)
  const brokenResult = await env.DB
    .prepare(
      `DELETE FROM relationships
       WHERE source_id NOT IN (SELECT id FROM entities WHERE archived = 0)
       OR target_id NOT IN (SELECT id FROM entities WHERE archived = 0)`
    )
    .run();
  broken = brokenResult.meta.changes;

  // 4. Remove duplicate relationships that may have been created by merges
  await env.DB
    .prepare(
      `DELETE FROM relationships
       WHERE rowid NOT IN (
         SELECT MIN(rowid) FROM relationships GROUP BY source_id, target_id, relation
       )`
    )
    .run();

  await logEvent(env.DB, {
    type: "maintenance",
    detail: { action: "janitor", orphans_archived: orphans, duplicates_merged: duplicates, broken_removed: broken },
  });

  return { orphans, duplicates, broken };
}
