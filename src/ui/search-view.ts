import { Env, Entity, Relationship, Fragment, htmlResponse } from "../types";
import { searchEntities } from "../db/entities";
import { searchRelationships } from "../db/relationships";
import { searchFragments } from "../db/fragments";
import { generateEmbedding, getAllEmbeddings, cosineSimilarity } from "../ai/embed";
import { CSS, JS } from "./assets";

export async function renderSearchView(env: Env, request: Request): Promise<Response> {
  const url = new URL(request.url);
  const q = url.searchParams.get("q") ?? "";
  const semantic = url.searchParams.get("semantic") === "true";

  let entities: Entity[] = [];
  let relationships: Relationship[] = [];
  let fragments: Fragment[] = [];

  if (q) {
    if (semantic) {
      try {
        const queryVector = await generateEmbedding(env.AI, q);
        const allEmbeddings = await getAllEmbeddings(env.DB);
        const scored = allEmbeddings
          .map((e) => ({ entity_id: e.entity_id, score: cosineSimilarity(queryVector, e.vector) }))
          .sort((a, b) => b.score - a.score)
          .slice(0, 20);

        if (scored.length > 0) {
          const ids = scored.map((s) => s.entity_id);
          const placeholders = ids.map(() => "?").join(", ");
          const result = await env.DB
            .prepare(`SELECT * FROM entities WHERE id IN (${placeholders}) AND archived = 0`)
            .bind(...ids)
            .all<Entity>();
          entities = result.results;
        }
      } catch {
        entities = await searchEntities(env.DB, q, { limit: 20 });
      }
    } else {
      entities = await searchEntities(env.DB, q, { limit: 20 });
    }

    relationships = await searchRelationships(env.DB, q, 20);
    fragments = await searchFragments(env.DB, q, 10);
  }

  const entityRows = entities
    .map((e) => {
      const confPct = Math.round(e.confidence * 100);
      const confCls = e.confidence >= 0.7 ? "confidence-high" : e.confidence >= 0.3 ? "confidence-med" : "confidence-low";
      return `<tr>
        <td><a href="/view/entity/${e.id}">${e.name}</a></td>
        <td><span class="badge ${e.type}">${e.type}</span></td>
        <td>${e.description ?? "—"}</td>
        <td><div class="confidence-bar"><div class="fill ${confCls}" style="width:${confPct}%"></div></div> ${confPct}%</td>
      </tr>`;
    })
    .join("");

  const relRows = relationships
    .map((r) => `<tr><td>${r.source_id}</td><td>${r.relation}</td><td>${r.target_id}</td><td>${r.context ?? "—"}</td></tr>`)
    .join("");

  const fragRows = fragments
    .map((f) => `<tr><td>${f.content.substring(0, 200)}${f.content.length > 200 ? "..." : ""}</td><td>${f.source_type}</td><td>${f.created_at}</td></tr>`)
    .join("");

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Search: ${q} — Knowledge Graph</title>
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
    <form class="search-bar" onsubmit="search(event)">
      <input type="text" id="search-input" placeholder="Search..." value="${q}">
      <label class="toggle">
        <input type="checkbox" id="semantic-toggle" ${semantic ? "checked" : ""}> Semantic
      </label>
      <button type="submit">Search</button>
    </form>

    ${entities.length > 0 ? `
    <div class="card">
      <h2>Entities (${entities.length})</h2>
      <table>
        <thead><tr><th>Name</th><th>Type</th><th>Description</th><th>Confidence</th></tr></thead>
        <tbody>${entityRows}</tbody>
      </table>
    </div>
    ` : ""}

    ${relationships.length > 0 ? `
    <div class="card">
      <h2>Relationships (${relationships.length})</h2>
      <table>
        <thead><tr><th>Source</th><th>Relation</th><th>Target</th><th>Context</th></tr></thead>
        <tbody>${relRows}</tbody>
      </table>
    </div>
    ` : ""}

    ${fragments.length > 0 ? `
    <div class="card">
      <h2>Fragments (${fragments.length})</h2>
      <table>
        <thead><tr><th>Content</th><th>Source Type</th><th>Created</th></tr></thead>
        <tbody>${fragRows}</tbody>
      </table>
    </div>
    ` : ""}

    ${q && entities.length === 0 && relationships.length === 0 && fragments.length === 0 ? `
    <div class="empty-state">No results found for "${q}"</div>
    ` : ""}
  </div>

  <script>${JS}</script>
</body>
</html>`;

  return htmlResponse(html);
}
