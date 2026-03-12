import { Env, Entity, Relationship, jsonResponse } from "../types";
import { listEntities } from "../db/entities";
import { getAllEmbeddings, cosineSimilarity } from "../ai/embed";

export async function handleGraph(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const format = url.searchParams.get("format");

  const entities = await listEntities(env.DB, { limit: 1000 });
  const relationships = (
    await env.DB.prepare("SELECT * FROM relationships").all<Relationship>()
  ).results;

  if (format === "dot") {
    const dot = generateDot(entities, relationships);
    return new Response(dot, {
      headers: { "Content-Type": "text/plain" },
    });
  }

  return jsonResponse({ entities, relationships });
}

function generateDot(entities: Entity[], relationships: Relationship[]): string {
  const entityMap = new Map(entities.map((e) => [e.id, e]));
  const lines = ["digraph KnowledgeGraph {", '  rankdir=LR;', '  node [shape=box, style=rounded];'];

  for (const e of entities) {
    const label = `${e.name}\\n[${e.type}]`;
    lines.push(`  "${e.id}" [label="${label}"];`);
  }

  for (const r of relationships) {
    const sourceName = entityMap.get(r.source_id)?.name ?? r.source_id;
    const targetName = entityMap.get(r.target_id)?.name ?? r.target_id;
    lines.push(`  "${r.source_id}" -> "${r.target_id}" [label="${r.relation}"];`);
  }

  lines.push("}");
  return lines.join("\n");
}

export async function handleClusters(request: Request, env: Env): Promise<Response> {
  const allEmbeddings = await getAllEmbeddings(env.DB);

  if (allEmbeddings.length === 0) {
    return jsonResponse({ clusters: [], message: "No embeddings available yet" });
  }

  // Simple clustering: group by similarity threshold
  const threshold = 0.7;
  const clusters: Array<{ id: number; members: string[] }> = [];
  const assigned = new Set<string>();

  for (const item of allEmbeddings) {
    if (assigned.has(item.entity_id)) continue;

    const cluster: string[] = [item.entity_id];
    assigned.add(item.entity_id);

    for (const other of allEmbeddings) {
      if (assigned.has(other.entity_id)) continue;
      const sim = cosineSimilarity(item.vector, other.vector);
      if (sim >= threshold) {
        cluster.push(other.entity_id);
        assigned.add(other.entity_id);
      }
    }

    clusters.push({ id: clusters.length, members: cluster });
  }

  // Fetch entity names for each cluster
  const entityIds = allEmbeddings.map((e) => e.entity_id);
  if (entityIds.length === 0) return jsonResponse({ clusters: [] });

  const placeholders = entityIds.map(() => "?").join(", ");
  const entities = await env.DB
    .prepare(`SELECT id, name, type FROM entities WHERE id IN (${placeholders})`)
    .bind(...entityIds)
    .all<{ id: string; name: string; type: string }>();

  const nameMap = new Map(entities.results.map((e) => [e.id, { name: e.name, type: e.type }]));

  const enrichedClusters = clusters.map((c) => ({
    id: c.id,
    members: c.members.map((id) => ({
      id,
      ...(nameMap.get(id) ?? { name: "unknown", type: "unknown" }),
    })),
  }));

  return jsonResponse({ clusters: enrichedClusters });
}

export async function handleStats(request: Request, env: Env): Promise<Response> {
  const [entityCounts, relationCounts, fragmentCount, eventCount, recentActivity] = await Promise.all([
    env.DB.prepare(
      "SELECT type, COUNT(*) as count FROM entities WHERE archived = 0 GROUP BY type"
    ).all<{ type: string; count: number }>(),

    env.DB.prepare(
      "SELECT relation, COUNT(*) as count FROM relationships GROUP BY relation"
    ).all<{ relation: string; count: number }>(),

    env.DB.prepare("SELECT COUNT(*) as count FROM fragments").first<{ count: number }>(),

    env.DB.prepare("SELECT COUNT(*) as count FROM events").first<{ count: number }>(),

    env.DB.prepare(
      "SELECT * FROM events ORDER BY created_at DESC LIMIT 10"
    ).all(),
  ]);

  return jsonResponse({
    entities: {
      total: entityCounts.results.reduce((sum, r) => sum + r.count, 0),
      by_type: Object.fromEntries(entityCounts.results.map((r) => [r.type, r.count])),
    },
    relationships: {
      total: relationCounts.results.reduce((sum, r) => sum + r.count, 0),
      by_type: Object.fromEntries(relationCounts.results.map((r) => [r.relation, r.count])),
    },
    fragments: fragmentCount?.count ?? 0,
    events: eventCount?.count ?? 0,
    recent_activity: recentActivity.results,
  });
}
