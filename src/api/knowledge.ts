import { Env, jsonResponse, errorResponse } from "../types";
import { getOrCreateEntity } from "../db/entities";
import { createRelationship } from "../db/relationships";
import { logEvent } from "../db/events";

interface KnowledgeInput {
  entities?: Array<{ name: string; type: string; description?: string }>;
  relationships?: Array<{ source: string; target: string; relation: string; context?: string }>;
  source?: string;
}

export async function handleKnowledge(request: Request, env: Env): Promise<Response> {
  const body = await request.json<KnowledgeInput>();

  const createdEntities = [];
  const entityMap = new Map<string, string>();

  // Create entities
  for (const e of body.entities ?? []) {
    if (!e.name || !e.type) continue;
    const entity = await getOrCreateEntity(env.DB, {
      name: e.name,
      type: e.type,
      description: e.description,
      source: body.source,
    });
    createdEntities.push(entity);
    entityMap.set(e.name, entity.id);
  }

  // Create relationships
  const createdRelationships = [];
  for (const r of body.relationships ?? []) {
    let sourceId = entityMap.get(r.source);
    let targetId = entityMap.get(r.target);

    // If entities weren't in this batch, try to find them by name
    if (!sourceId) {
      const entity = await getOrCreateEntity(env.DB, { name: r.source, type: "concept", source: body.source });
      sourceId = entity.id;
      entityMap.set(r.source, sourceId);
    }
    if (!targetId) {
      const entity = await getOrCreateEntity(env.DB, { name: r.target, type: "concept", source: body.source });
      targetId = entity.id;
      entityMap.set(r.target, targetId);
    }

    const rel = await createRelationship(env.DB, {
      source_id: sourceId,
      target_id: targetId,
      relation: r.relation,
      context: r.context,
      source: body.source,
    });
    createdRelationships.push(rel);
  }

  await logEvent(env.DB, {
    type: "ingestion",
    detail: { method: "structured", entities: createdEntities.length, relationships: createdRelationships.length },
  });

  return jsonResponse({ entities: createdEntities, relationships: createdRelationships }, 201);
}

export async function handleKnowledgeBatch(request: Request, env: Env): Promise<Response> {
  const items = await request.json<KnowledgeInput[]>();

  if (!Array.isArray(items)) {
    return errorResponse("Request body must be an array");
  }

  const results = [];
  for (const item of items) {
    const entityMap = new Map<string, string>();
    const entities = [];
    const relationships = [];

    for (const e of item.entities ?? []) {
      if (!e.name || !e.type) continue;
      const entity = await getOrCreateEntity(env.DB, {
        name: e.name,
        type: e.type,
        description: e.description,
        source: item.source,
      });
      entities.push(entity);
      entityMap.set(e.name, entity.id);
    }

    for (const r of item.relationships ?? []) {
      let sourceId = entityMap.get(r.source);
      let targetId = entityMap.get(r.target);

      if (!sourceId) {
        const entity = await getOrCreateEntity(env.DB, { name: r.source, type: "concept", source: item.source });
        sourceId = entity.id;
      }
      if (!targetId) {
        const entity = await getOrCreateEntity(env.DB, { name: r.target, type: "concept", source: item.source });
        targetId = entity.id;
      }

      const rel = await createRelationship(env.DB, {
        source_id: sourceId,
        target_id: targetId,
        relation: r.relation,
        context: r.context,
        source: item.source,
      });
      relationships.push(rel);
    }

    results.push({ entities, relationships });
  }

  await logEvent(env.DB, {
    type: "ingestion",
    detail: { method: "batch", items: results.length },
  });

  return jsonResponse(results, 201);
}
