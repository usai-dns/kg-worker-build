import { Env, jsonResponse, errorResponse } from "../types";
import { getEntityById, getEntityByName, updateEntity, archiveEntity } from "../db/entities";
import { getRelationshipsForEntity } from "../db/relationships";
import { getSubgraph } from "../db/relationships";
import { logEvent } from "../db/events";

export async function handleGetEntity(request: Request, env: Env, identifier: string): Promise<Response> {
  // Try by ID first, then by name
  let entity = await getEntityById(env.DB, identifier);
  if (!entity) {
    entity = await getEntityByName(env.DB, decodeURIComponent(identifier));
  }

  if (!entity) {
    return errorResponse("Entity not found", 404);
  }

  const relationships = await getRelationshipsForEntity(env.DB, entity.id);

  // Fetch connected entity details
  const connectedIds = new Set<string>();
  for (const r of relationships) {
    if (r.source_id !== entity.id) connectedIds.add(r.source_id);
    if (r.target_id !== entity.id) connectedIds.add(r.target_id);
  }

  let connectedEntities: Record<string, string> = {};
  if (connectedIds.size > 0) {
    const ids = [...connectedIds];
    const placeholders = ids.map(() => "?").join(", ");
    const result = await env.DB
      .prepare(`SELECT id, name FROM entities WHERE id IN (${placeholders})`)
      .bind(...ids)
      .all<{ id: string; name: string }>();
    connectedEntities = Object.fromEntries(result.results.map((r) => [r.id, r.name]));
  }

  await logEvent(env.DB, {
    type: "retrieval",
    detail: { entity_id: entity.id, entity_name: entity.name },
  });

  return jsonResponse({ entity, relationships, connected_entities: connectedEntities });
}

export async function handleGetSubgraph(request: Request, env: Env, entityId: string): Promise<Response> {
  const url = new URL(request.url);
  const depth = parseInt(url.searchParams.get("depth") ?? "2", 10);

  const entity = await getEntityById(env.DB, entityId);
  if (!entity) {
    return errorResponse("Entity not found", 404);
  }

  const subgraph = await getSubgraph(env.DB, entityId, depth);

  // Fetch all entity details
  const ids = [...subgraph.entityIds];
  const placeholders = ids.map(() => "?").join(", ");
  const result = await env.DB
    .prepare(`SELECT * FROM entities WHERE id IN (${placeholders})`)
    .bind(...ids)
    .all();

  return jsonResponse({
    entities: result.results,
    relationships: subgraph.relationships,
  });
}

export async function handleUpdateEntity(request: Request, env: Env, id: string): Promise<Response> {
  const body = await request.json<{
    name?: string;
    type?: string;
    description?: string;
    confidence?: number;
  }>();

  const entity = await updateEntity(env.DB, id, body);
  if (!entity) {
    return errorResponse("Entity not found", 404);
  }

  return jsonResponse(entity);
}

export async function handleDeleteEntity(request: Request, env: Env, id: string): Promise<Response> {
  const archived = await archiveEntity(env.DB, id);
  if (!archived) {
    return errorResponse("Entity not found", 404);
  }

  await logEvent(env.DB, { type: "maintenance", detail: { action: "archive", entity_id: id } });

  return jsonResponse({ success: true, message: "Entity archived" });
}
