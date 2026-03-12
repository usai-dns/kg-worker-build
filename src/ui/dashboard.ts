import { Env, htmlResponse } from "../types";
import { CSS, JS } from "./assets";

export async function renderDashboard(env: Env): Promise<Response> {
  const [entityCounts, relationCounts, fragmentCount, recentEvents, lowConfidence] = await Promise.all([
    env.DB.prepare(
      "SELECT type, COUNT(*) as count FROM entities WHERE archived = 0 GROUP BY type"
    ).all<{ type: string; count: number }>(),

    env.DB.prepare(
      "SELECT relation, COUNT(*) as count FROM relationships GROUP BY relation ORDER BY count DESC LIMIT 10"
    ).all<{ relation: string; count: number }>(),

    env.DB.prepare("SELECT COUNT(*) as count FROM fragments").first<{ count: number }>(),

    env.DB.prepare(
      "SELECT * FROM events ORDER BY created_at DESC LIMIT 15"
    ).all<{ id: string; type: string; detail: string; created_at: string }>(),

    env.DB.prepare(
      "SELECT id, name, type, confidence FROM entities WHERE archived = 0 AND confidence < 0.3 ORDER BY confidence ASC LIMIT 10"
    ).all<{ id: string; name: string; type: string; confidence: number }>(),
  ]);

  const totalEntities = entityCounts.results.reduce((s, r) => s + r.count, 0);
  const totalRelations = relationCounts.results.reduce((s, r) => s + r.count, 0);

  const entityTypeCards = entityCounts.results
    .map((r) => `<div class="stat-card"><div class="label">${r.type}s</div><div class="value">${r.count}</div></div>`)
    .join("");

  const recentRows = recentEvents.results
    .map((e) => {
      const detail = e.detail ? JSON.parse(e.detail) : {};
      const summary = Object.entries(detail).map(([k, v]) => `${k}: ${v}`).join(", ");
      return `<tr><td>${e.type}</td><td>${summary || "—"}</td><td>${e.created_at}</td></tr>`;
    })
    .join("");

  const lowConfRows = lowConfidence.results
    .map((e) => {
      const pct = Math.round(e.confidence * 100);
      const cls = e.confidence >= 0.3 ? "confidence-med" : "confidence-low";
      return `<tr>
        <td><a href="/view/entity/${e.id}">${e.name}</a></td>
        <td><span class="badge ${e.type}">${e.type}</span></td>
        <td><div class="confidence-bar"><div class="fill ${cls}" style="width:${pct}%"></div></div> ${pct}%</td>
      </tr>`;
    })
    .join("");

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Knowledge Graph</title>
  <style>${CSS}</style>
</head>
<body>
  <header>
    <h1>Knowledge Graph</h1>
    <nav>
      <a href="/">Dashboard</a>
      <a href="/view/graph">Graph</a>
      <a href="/stats">API Stats</a>
    </nav>
  </header>

  <div class="container">
    <form class="search-bar" onsubmit="search(event)">
      <input type="text" id="search-input" placeholder="Search entities, relationships, fragments...">
      <label class="toggle">
        <input type="checkbox" id="semantic-toggle"> Semantic
      </label>
      <button type="submit">Search</button>
    </form>

    <div class="stats-grid">
      <div class="stat-card">
        <div class="label">Total Entities</div>
        <div class="value accent">${totalEntities}</div>
      </div>
      <div class="stat-card">
        <div class="label">Relationships</div>
        <div class="value">${totalRelations}</div>
      </div>
      <div class="stat-card">
        <div class="label">Fragments</div>
        <div class="value">${fragmentCount?.count ?? 0}</div>
      </div>
      ${entityTypeCards}
    </div>

    ${lowConfidence.results.length > 0 ? `
    <div class="card">
      <h2>Low Confidence Entities (needs review)</h2>
      <table>
        <thead><tr><th>Name</th><th>Type</th><th>Confidence</th></tr></thead>
        <tbody>${lowConfRows}</tbody>
      </table>
    </div>
    ` : ""}

    <div class="card">
      <h2>Recent Activity</h2>
      ${recentEvents.results.length > 0 ? `
      <table>
        <thead><tr><th>Type</th><th>Detail</th><th>Time</th></tr></thead>
        <tbody>${recentRows}</tbody>
      </table>
      ` : '<div class="empty-state">No activity yet. Start ingesting knowledge!</div>'}
    </div>

    <div class="card">
      <h2>Relationship Types</h2>
      ${relationCounts.results.length > 0 ? `
      <table>
        <thead><tr><th>Relation</th><th>Count</th></tr></thead>
        <tbody>${relationCounts.results.map((r) => `<tr><td>${r.relation}</td><td>${r.count}</td></tr>`).join("")}</tbody>
      </table>
      ` : '<div class="empty-state">No relationships yet.</div>'}
    </div>
  </div>

  <script>${JS}</script>
</body>
</html>`;

  return htmlResponse(html);
}

export async function renderLogin(): Promise<Response> {
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Knowledge Graph — Login</title>
  <style>${CSS}</style>
</head>
<body>
  <div class="login-form">
    <h1>Knowledge Graph</h1>
    <p style="color: var(--text-dim); margin-top: 8px;">Enter your API key to access the dashboard.</p>
    <form method="POST" action="/login">
      <input type="password" name="token" placeholder="API Key" required>
      <button type="submit" class="btn">Sign In</button>
    </form>
  </div>
</body>
</html>`;

  return htmlResponse(html);
}
