import { Fragment, generateId } from "../types";

export async function createFragment(
  db: D1Database,
  data: { content: string; source_type: string; source_id?: string; entity_ids?: string[] }
): Promise<Fragment> {
  const id = generateId();
  const now = new Date().toISOString();
  const entityIdsJson = data.entity_ids ? JSON.stringify(data.entity_ids) : null;

  await db
    .prepare(
      `INSERT INTO fragments (id, content, source_type, source_id, entity_ids, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .bind(id, data.content, data.source_type, data.source_id ?? null, entityIdsJson, now)
    .run();

  return {
    id,
    content: data.content,
    source_type: data.source_type,
    source_id: data.source_id ?? null,
    entity_ids: entityIdsJson,
    created_at: now,
  };
}

export async function searchFragments(db: D1Database, query: string, limit = 20): Promise<Fragment[]> {
  const likeTerm = `%${query}%`;
  const result = await db
    .prepare("SELECT * FROM fragments WHERE content LIKE ? ORDER BY created_at DESC LIMIT ?")
    .bind(likeTerm, limit)
    .all<Fragment>();
  return result.results;
}

export async function listFragments(db: D1Database, opts: { source_type?: string; limit?: number } = {}): Promise<Fragment[]> {
  const limit = opts.limit ?? 50;

  if (opts.source_type) {
    const result = await db
      .prepare("SELECT * FROM fragments WHERE source_type = ? ORDER BY created_at DESC LIMIT ?")
      .bind(opts.source_type, limit)
      .all<Fragment>();
    return result.results;
  }

  const result = await db
    .prepare("SELECT * FROM fragments ORDER BY created_at DESC LIMIT ?")
    .bind(limit)
    .all<Fragment>();
  return result.results;
}
