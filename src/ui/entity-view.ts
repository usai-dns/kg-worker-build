import { Env, Entity, Relationship, htmlResponse, errorResponse } from "../types";
import { getEntityById, getEntityByName } from "../db/entities";
import { getRelationshipsForEntity } from "../db/relationships";
import { CSS, JS } from "./assets";

export async function renderEntityView(env: Env, identifier: string): Promise<Response> {
  let entity = await getEntityById(env.DB, identifier);
  if (!entity) {
    entity = await getEntityByName(env.DB, decodeURIComponent(identifier));
  }

  if (!entity) {
    return errorResponse("Entity not found", 404);
  }

  const relationships = await getRelationshipsForEntity(env.DB, entity.id);

  // Fetch connected entity names
  const connectedIds = new Set<string>();
  for (const r of relationships) {
    if (r.source_id !== entity.id) connectedIds.add(r.source_id);
    if (r.target_id !== entity.id) connectedIds.add(r.target_id);
  }

  const nameMap = new Map<string, { name: string; type: string }>();
  nameMap.set(entity.id, { name: entity.name, type: entity.type });

  if (connectedIds.size > 0) {
    const ids = [...connectedIds];
    const placeholders = ids.map(() => "?").join(", ");
    const result = await env.DB
      .prepare(`SELECT id, name, type FROM entities WHERE id IN (${placeholders})`)
      .bind(...ids)
      .all<{ id: string; name: string; type: string }>();
    for (const r of result.results) {
      nameMap.set(r.id, { name: r.name, type: r.type });
    }
  }

  const confPct = Math.round(entity.confidence * 100);
  const confCls = entity.confidence >= 0.7 ? "confidence-high" : entity.confidence >= 0.3 ? "confidence-med" : "confidence-low";

  const relRows = relationships
    .map((r) => {
      const isSource = r.source_id === entity.id;
      const otherId = isSource ? r.target_id : r.source_id;
      const other = nameMap.get(otherId);
      const direction = isSource ? "→" : "←";
      return `<tr>
        <td>${direction} ${r.relation}</td>
        <td><a href="/view/entity/${otherId}"><span class="badge ${other?.type ?? ""}">${other?.type ?? ""}</span> ${other?.name ?? otherId}</a></td>
        <td>${r.context ?? "—"}</td>
        <td>${r.weight.toFixed(2)}</td>
      </tr>`;
    })
    .join("");

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${entity.name} — Knowledge Graph</title>
  <style>${CSS}</style>
</head>
<body>
  <header>
    <h1>Knowledge Graph</h1>
    <nav>
      <a href="/">Dashboard</a>
      <a href="/view/graph">Graph</a>
    </nav>
  </header>

  <div class="container">
    <div class="card">
      <div style="display: flex; justify-content: space-between; align-items: start;">
        <div>
          <h2 style="font-size: 24px; margin-bottom: 8px;">${entity.name}</h2>
          <span class="badge ${entity.type}">${entity.type}</span>
        </div>
        <div style="text-align: right; font-size: 13px; color: var(--text-dim);">
          <div>Confidence: <div class="confidence-bar"><div class="fill ${confCls}" style="width:${confPct}%"></div></div> ${confPct}%</div>
          <div>Created: ${entity.created_at}</div>
          <div>Updated: ${entity.updated_at}</div>
          <div>Accessed: ${entity.accessed_at}</div>
        </div>
      </div>
      ${entity.description ? `<p style="margin-top: 16px; color: var(--text-dim);">${entity.description}</p>` : ""}
      ${entity.source ? `<p style="margin-top: 8px; font-size: 12px; color: var(--text-dim);">Source: ${entity.source}</p>` : ""}
    </div>

    <div class="card">
      <h2>Relationships (${relationships.length})</h2>
      ${relationships.length > 0 ? `
      <table>
        <thead><tr><th>Relation</th><th>Entity</th><th>Context</th><th>Weight</th></tr></thead>
        <tbody>${relRows}</tbody>
      </table>
      ` : '<div class="empty-state">No relationships yet.</div>'}
    </div>

    <div style="margin-top: 16px;">
      <a href="/entity/${entity.id}/subgraph?depth=2" class="btn btn-outline btn-sm">View Subgraph (JSON)</a>
    </div>
  </div>

  <script>${JS}</script>
</body>
</html>`;

  return htmlResponse(html);
}
