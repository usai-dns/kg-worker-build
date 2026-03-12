import { Env, Entity, generateId } from "../types";

export async function createEntity(
  db: D1Database,
  data: { name: string; type: string; description?: string; source?: string; confidence?: number }
): Promise<Entity> {
  const id = generateId();
  const now = new Date().toISOString();

  await db
    .prepare(
      `INSERT INTO entities (id, name, type, description, confidence, source, created_at, updated_at, accessed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(id, data.name, data.type, data.description ?? null, data.confidence ?? 1.0, data.source ?? null, now, now, now)
    .run();

  return {
    id,
    name: data.name,
    type: data.type,
    description: data.description ?? null,
    confidence: data.confidence ?? 1.0,
    source: data.source ?? null,
    created_at: now,
    updated_at: now,
    accessed_at: now,
    archived: 0,
  };
}

export async function getEntityById(db: D1Database, id: string): Promise<Entity | null> {
  const result = await db.prepare("SELECT * FROM entities WHERE id = ?").bind(id).first<Entity>();
  if (result) {
    await db.prepare("UPDATE entities SET accessed_at = datetime('now') WHERE id = ?").bind(id).run();
  }
  return result;
}

export async function getEntityByName(db: D1Database, name: string): Promise<Entity | null> {
  const result = await db
    .prepare("SELECT * FROM entities WHERE name = ? AND archived = 0")
    .bind(name)
    .first<Entity>();
  if (result) {
    await db.prepare("UPDATE entities SET accessed_at = datetime('now') WHERE id = ?").bind(result.id).run();
  }
  return result;
}

export async function updateEntity(
  db: D1Database,
  id: string,
  data: Partial<Pick<Entity, "name" | "type" | "description" | "confidence" | "archived">>
): Promise<Entity | null> {
  const fields: string[] = [];
  const values: unknown[] = [];

  if (data.name !== undefined) { fields.push("name = ?"); values.push(data.name); }
  if (data.type !== undefined) { fields.push("type = ?"); values.push(data.type); }
  if (data.description !== undefined) { fields.push("description = ?"); values.push(data.description); }
  if (data.confidence !== undefined) { fields.push("confidence = ?"); values.push(data.confidence); }
  if (data.archived !== undefined) { fields.push("archived = ?"); values.push(data.archived); }

  if (fields.length === 0) return getEntityById(db, id);

  fields.push("updated_at = datetime('now')");
  values.push(id);

  await db
    .prepare(`UPDATE entities SET ${fields.join(", ")} WHERE id = ?`)
    .bind(...values)
    .run();

  return getEntityById(db, id);
}

export async function archiveEntity(db: D1Database, id: string): Promise<boolean> {
  const result = await db
    .prepare("UPDATE entities SET archived = 1, updated_at = datetime('now') WHERE id = ?")
    .bind(id)
    .run();
  return result.meta.changes > 0;
}

export async function searchEntities(
  db: D1Database,
  query: string,
  opts: { type?: string; limit?: number } = {}
): Promise<Entity[]> {
  const limit = opts.limit ?? 20;
  const likeTerm = `%${query}%`;

  let sql = "SELECT * FROM entities WHERE archived = 0 AND (name LIKE ? OR description LIKE ?)";
  const binds: unknown[] = [likeTerm, likeTerm];

  if (opts.type) {
    sql += " AND type = ?";
    binds.push(opts.type);
  }

  sql += " ORDER BY confidence DESC, updated_at DESC LIMIT ?";
  binds.push(limit);

  const result = await db.prepare(sql).bind(...binds).all<Entity>();
  return result.results;
}

export async function listEntities(
  db: D1Database,
  opts: { type?: string; limit?: number; includeArchived?: boolean } = {}
): Promise<Entity[]> {
  const limit = opts.limit ?? 100;
  let sql = "SELECT * FROM entities";
  const binds: unknown[] = [];

  if (!opts.includeArchived) {
    sql += " WHERE archived = 0";
  }

  if (opts.type) {
    sql += opts.includeArchived ? " WHERE" : " AND";
    sql += " type = ?";
    binds.push(opts.type);
  }

  sql += " ORDER BY updated_at DESC LIMIT ?";
  binds.push(limit);

  const result = await db.prepare(sql).bind(...binds).all<Entity>();
  return result.results;
}

export async function getOrCreateEntity(
  db: D1Database,
  data: { name: string; type: string; description?: string; source?: string }
): Promise<Entity> {
  const existing = await getEntityByName(db, data.name);
  if (existing) return existing;
  return createEntity(db, data);
}
