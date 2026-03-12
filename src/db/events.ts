import { Event, generateId } from "../types";

export async function logEvent(
  db: D1Database,
  data: { type: string; detail?: unknown; session_id?: string }
): Promise<void> {
  const id = generateId();
  const detailJson = data.detail ? JSON.stringify(data.detail) : null;

  await db
    .prepare(
      `INSERT INTO events (id, type, detail, session_id, created_at)
       VALUES (?, ?, ?, ?, datetime('now'))`
    )
    .bind(id, data.type, detailJson, data.session_id ?? null)
    .run();
}

export async function listEvents(
  db: D1Database,
  opts: { type?: string; limit?: number } = {}
): Promise<Event[]> {
  const limit = opts.limit ?? 50;

  if (opts.type) {
    const result = await db
      .prepare("SELECT * FROM events WHERE type = ? ORDER BY created_at DESC LIMIT ?")
      .bind(opts.type, limit)
      .all<Event>();
    return result.results;
  }

  const result = await db
    .prepare("SELECT * FROM events ORDER BY created_at DESC LIMIT ?")
    .bind(limit)
    .all<Event>();
  return result.results;
}
