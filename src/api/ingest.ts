import { Env, jsonResponse, errorResponse } from "../types";
import { extractFromText } from "../ai/extract";
import { getOrCreateEntity } from "../db/entities";
import { createRelationship } from "../db/relationships";
import { createFragment } from "../db/fragments";
import { logEvent } from "../db/events";

export async function handleIngest(request: Request, env: Env): Promise<Response> {
  const body = await request.json<{
    content: string;
    source_type?: string;
    source_id?: string;
  }>();

  if (!body.content) {
    return errorResponse("Missing 'content' field");
  }

  // Extract entities and relationships using Workers AI
  const extraction = await extractFromText(env.AI, body.content);

  // Create entities in D1
  const createdEntities = [];
  const entityMap = new Map<string, string>(); // name -> id

  for (const e of extraction.entities) {
    const entity = await getOrCreateEntity(env.DB, {
      name: e.name,
      type: e.type,
      description: e.description,
      source: body.source_id ?? body.source_type ?? "ingest",
    });
    createdEntities.push(entity);
    entityMap.set(e.name, entity.id);
  }

  // Create relationships
  const createdRelationships = [];
  for (const r of extraction.relationships) {
    const sourceId = entityMap.get(r.source);
    const targetId = entityMap.get(r.target);
    if (sourceId && targetId) {
      const rel = await createRelationship(env.DB, {
        source_id: sourceId,
        target_id: targetId,
        relation: r.relation,
        context: r.context,
        source: body.source_id ?? "ingest",
      });
      createdRelationships.push(rel);
    }
  }

  // Store the raw fragment
  await createFragment(env.DB, {
    content: body.content,
    source_type: body.source_type ?? "ingest",
    source_id: body.source_id,
    entity_ids: createdEntities.map((e) => e.id),
  });

  // Log the ingestion event
  await logEvent(env.DB, {
    type: "ingestion",
    detail: {
      entities_created: createdEntities.length,
      relationships_created: createdRelationships.length,
      source_type: body.source_type,
    },
    session_id: body.source_id,
  });

  return jsonResponse({
    entities: createdEntities,
    relationships: createdRelationships,
  }, 201);
}
