import { Env, Entity, Relationship, htmlResponse } from "../types";
import { CSS } from "./assets";

export async function renderGraphView(env: Env): Promise<Response> {
  const entities = (
    await env.DB.prepare("SELECT * FROM entities WHERE archived = 0 LIMIT 500").all<Entity>()
  ).results;

  const relationships = (
    await env.DB.prepare("SELECT * FROM relationships LIMIT 1000").all<Relationship>()
  ).results;

  // Filter relationships to only include those with valid entities in our set
  const entityIds = new Set(entities.map((e) => e.id));
  const validRels = relationships.filter((r) => entityIds.has(r.source_id) && entityIds.has(r.target_id));

  const nodesJson = JSON.stringify(
    entities.map((e) => ({ id: e.id, name: e.name, type: e.type, confidence: e.confidence }))
  );
  const linksJson = JSON.stringify(
    validRels.map((r) => ({ source: r.source_id, target: r.target_id, relation: r.relation, weight: r.weight }))
  );

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Graph View — Knowledge Graph</title>
  <style>${CSS}
    #graph-container { width: 100%; height: calc(100vh - 120px); background: var(--bg); }
    svg { width: 100%; height: 100%; }
    .node circle { stroke: var(--border); stroke-width: 1.5; cursor: pointer; }
    .node text { font-size: 11px; fill: var(--text); pointer-events: none; }
    .link { stroke: var(--border); stroke-opacity: 0.6; }
    .link-label { font-size: 9px; fill: var(--text-dim); }
    .tooltip {
      position: absolute;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      padding: 8px 12px;
      font-size: 12px;
      pointer-events: none;
      display: none;
    }
  </style>
</head>
<body>
  <header>
    <h1>Knowledge Graph</h1>
    <nav>
      <a href="/">Dashboard</a>
      <a href="/view/graph">Graph</a>
    </nav>
  </header>

  <div id="graph-container">
    ${entities.length === 0
      ? '<div class="empty-state" style="padding-top: 200px;">No entities yet. Start ingesting knowledge to see the graph!</div>'
      : '<svg id="graph-svg"></svg>'}
  </div>
  <div class="tooltip" id="tooltip"></div>

  ${entities.length > 0 ? `
  <script>
    // Simple force-directed graph without external dependencies
    const nodes = ${nodesJson};
    const links = ${linksJson};

    const typeColors = {
      person: '#60a5fa', project: '#4ade80', concept: '#c084fc',
      tool: '#fbbf24', decision: '#f87171', event: '#2dd4bf'
    };

    const svg = document.getElementById('graph-svg');
    const width = svg.clientWidth;
    const height = svg.clientHeight;

    svg.setAttribute('viewBox', '0 0 ' + width + ' ' + height);

    // Initialize positions
    nodes.forEach(n => {
      n.x = width / 2 + (Math.random() - 0.5) * 300;
      n.y = height / 2 + (Math.random() - 0.5) * 300;
      n.vx = 0; n.vy = 0;
    });

    const nodeMap = {};
    nodes.forEach(n => nodeMap[n.id] = n);

    // Draw links
    const linkElements = links.map(l => {
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('class', 'link');
      svg.appendChild(line);
      return { el: line, source: nodeMap[l.source], target: nodeMap[l.target], relation: l.relation };
    }).filter(l => l.source && l.target);

    // Draw nodes
    const nodeElements = nodes.map(n => {
      const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      g.setAttribute('class', 'node');

      const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      circle.setAttribute('r', 8 + n.confidence * 8);
      circle.setAttribute('fill', typeColors[n.type] || '#6c8aff');
      g.appendChild(circle);

      const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      text.setAttribute('dx', 14);
      text.setAttribute('dy', 4);
      text.textContent = n.name;
      g.appendChild(text);

      g.addEventListener('click', () => {
        window.location.href = '/view/entity/' + n.id;
      });

      svg.appendChild(g);
      return { el: g, node: n };
    });

    // Simple force simulation
    function simulate() {
      // Repulsion
      for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
          const dx = nodes[j].x - nodes[i].x;
          const dy = nodes[j].y - nodes[i].y;
          const dist = Math.max(Math.sqrt(dx * dx + dy * dy), 1);
          const force = 800 / (dist * dist);
          nodes[i].vx -= dx / dist * force;
          nodes[i].vy -= dy / dist * force;
          nodes[j].vx += dx / dist * force;
          nodes[j].vy += dy / dist * force;
        }
      }

      // Attraction along links
      linkElements.forEach(l => {
        if (!l.source || !l.target) return;
        const dx = l.target.x - l.source.x;
        const dy = l.target.y - l.source.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const force = (dist - 100) * 0.01;
        l.source.vx += dx / dist * force;
        l.source.vy += dy / dist * force;
        l.target.vx -= dx / dist * force;
        l.target.vy -= dy / dist * force;
      });

      // Center gravity
      nodes.forEach(n => {
        n.vx += (width / 2 - n.x) * 0.001;
        n.vy += (height / 2 - n.y) * 0.001;
      });

      // Apply velocity with damping
      nodes.forEach(n => {
        n.vx *= 0.9;
        n.vy *= 0.9;
        n.x += n.vx;
        n.y += n.vy;
        n.x = Math.max(20, Math.min(width - 20, n.x));
        n.y = Math.max(20, Math.min(height - 20, n.y));
      });

      // Update DOM
      linkElements.forEach(l => {
        if (!l.source || !l.target) return;
        l.el.setAttribute('x1', l.source.x);
        l.el.setAttribute('y1', l.source.y);
        l.el.setAttribute('x2', l.target.x);
        l.el.setAttribute('y2', l.target.y);
      });

      nodeElements.forEach(ne => {
        ne.el.setAttribute('transform', 'translate(' + ne.node.x + ',' + ne.node.y + ')');
      });

      requestAnimationFrame(simulate);
    }

    simulate();
  </script>
  ` : ''}
</body>
</html>`;

  return htmlResponse(html);
}
