import { Relationship, generateId } from "../types";

export async function createRelationship(
  db: D1Database,
  data: { source_id: string; target_id: string; relation: string; weight?: number; context?: string; source?: string }
): Promise<Relationship> {
  const id = generateId();
  const now = new Date().toISOString();

  await db
    .prepare(
      `INSERT OR IGNORE INTO relationships (id, source_id, target_id, relation, weight, context, source, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(id, data.source_id, data.target_id, data.relation, data.weight ?? 1.0, data.context ?? null, data.source ?? null, now)
    .run();

  return {
    id,
    source_id: data.source_id,
    target_id: data.target_id,
    relation: data.relation,
    weight: data.weight ?? 1.0,
    context: data.context ?? null,
    source: data.source ?? null,
    created_at: now,
    validated_at: null,
  };
}

export async function getRelationshipsForEntity(db: D1Database, entityId: string): Promise<Relationship[]> {
  const result = await db
    .prepare("SELECT * FROM relationships WHERE source_id = ? OR target_id = ?")
    .bind(entityId, entityId)
    .all<Relationship>();
  return result.results;
}

export async function getRelationshipsByIds(db: D1Database, entityIds: string[]): Promise<Relationship[]> {
  if (entityIds.length === 0) return [];
  const placeholders = entityIds.map(() => "?").join(", ");
  const result = await db
    .prepare(
      `SELECT * FROM relationships WHERE source_id IN (${placeholders}) OR target_id IN (${placeholders})`
    )
    .bind(...entityIds, ...entityIds)
    .all<Relationship>();
  return result.results;
}

export async function searchRelationships(db: D1Database, query: string, limit = 20): Promise<Relationship[]> {
  const likeTerm = `%${query}%`;
  const result = await db
    .prepare("SELECT * FROM relationships WHERE relation LIKE ? OR context LIKE ? LIMIT ?")
    .bind(likeTerm, likeTerm, limit)
    .all<Relationship>();
  return result.results;
}

export async function deleteRelationship(db: D1Database, id: string): Promise<boolean> {
  const result = await db.prepare("DELETE FROM relationships WHERE id = ?").bind(id).run();
  return result.meta.changes > 0;
}

export async function getSubgraph(
  db: D1Database,
  entityId: string,
  depth: number
): Promise<{ entityIds: Set<string>; relationships: Relationship[] }> {
  const visited = new Set<string>([entityId]);
  const allRelationships: Relationship[] = [];

  let frontier = [entityId];
  for (let d = 0; d < depth && frontier.length > 0; d++) {
    const nextFrontier: string[] = [];
    for (const id of frontier) {
      const rels = await getRelationshipsForEntity(db, id);
      for (const rel of rels) {
        allRelationships.push(rel);
        const neighbor = rel.source_id === id ? rel.target_id : rel.source_id;
        if (!visited.has(neighbor)) {
          visited.add(neighbor);
          nextFrontier.push(neighbor);
        }
      }
    }
    frontier = nextFrontier;
  }

  return { entityIds: visited, relationships: allRelationships };
}
