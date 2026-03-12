export const CSS = `
:root {
  --bg: #0f1117;
  --surface: #1a1d27;
  --border: #2a2d3a;
  --text: #e1e4ed;
  --text-dim: #8b8fa3;
  --accent: #6c8aff;
  --accent-hover: #8ba3ff;
  --success: #4ade80;
  --warning: #fbbf24;
  --danger: #f87171;
  --radius: 8px;
}

* { margin: 0; padding: 0; box-sizing: border-box; }

body {
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif;
  background: var(--bg);
  color: var(--text);
  line-height: 1.6;
}

.container { max-width: 1200px; margin: 0 auto; padding: 24px; }

header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 16px 24px;
  background: var(--surface);
  border-bottom: 1px solid var(--border);
  margin-bottom: 24px;
}

header h1 { font-size: 20px; font-weight: 600; }
header nav a {
  color: var(--text-dim);
  text-decoration: none;
  margin-left: 24px;
  font-size: 14px;
}
header nav a:hover { color: var(--accent); }

.stats-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 16px;
  margin-bottom: 32px;
}

.stat-card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 20px;
}

.stat-card .label { font-size: 12px; color: var(--text-dim); text-transform: uppercase; letter-spacing: 0.5px; }
.stat-card .value { font-size: 32px; font-weight: 700; margin-top: 4px; }
.stat-card .value.accent { color: var(--accent); }

.card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 20px;
  margin-bottom: 16px;
}

.card h2 { font-size: 16px; font-weight: 600; margin-bottom: 16px; }

.search-bar {
  display: flex;
  gap: 8px;
  margin-bottom: 24px;
}

.search-bar input {
  flex: 1;
  padding: 10px 16px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  color: var(--text);
  font-size: 14px;
  outline: none;
}

.search-bar input:focus { border-color: var(--accent); }

.search-bar button, .btn {
  padding: 10px 20px;
  background: var(--accent);
  color: white;
  border: none;
  border-radius: var(--radius);
  font-size: 14px;
  cursor: pointer;
  text-decoration: none;
  display: inline-block;
}

.search-bar button:hover, .btn:hover { background: var(--accent-hover); }

.btn-sm { padding: 4px 12px; font-size: 12px; }
.btn-outline { background: transparent; border: 1px solid var(--border); color: var(--text-dim); }
.btn-outline:hover { border-color: var(--accent); color: var(--accent); background: transparent; }

.toggle { display: flex; align-items: center; gap: 8px; font-size: 13px; color: var(--text-dim); }
.toggle input { accent-color: var(--accent); }

table { width: 100%; border-collapse: collapse; }
th, td { text-align: left; padding: 10px 12px; border-bottom: 1px solid var(--border); font-size: 14px; }
th { color: var(--text-dim); font-weight: 500; font-size: 12px; text-transform: uppercase; letter-spacing: 0.5px; }
tr:hover td { background: rgba(108, 138, 255, 0.05); }

a { color: var(--accent); text-decoration: none; }
a:hover { text-decoration: underline; }

.badge {
  display: inline-block;
  padding: 2px 8px;
  border-radius: 12px;
  font-size: 11px;
  font-weight: 500;
  background: var(--border);
  color: var(--text-dim);
}

.badge.person { background: #1e3a5f; color: #60a5fa; }
.badge.project { background: #1e3b1e; color: #4ade80; }
.badge.concept { background: #3b1e3b; color: #c084fc; }
.badge.tool { background: #3b2e1e; color: #fbbf24; }
.badge.decision { background: #3b1e1e; color: #f87171; }
.badge.event { background: #1e3b3b; color: #2dd4bf; }

.confidence-bar {
  width: 60px;
  height: 6px;
  background: var(--border);
  border-radius: 3px;
  overflow: hidden;
  display: inline-block;
}

.confidence-bar .fill {
  height: 100%;
  border-radius: 3px;
  transition: width 0.3s;
}

.confidence-high { background: var(--success); }
.confidence-med { background: var(--warning); }
.confidence-low { background: var(--danger); }

.empty-state {
  text-align: center;
  padding: 48px;
  color: var(--text-dim);
}

.login-form {
  max-width: 400px;
  margin: 100px auto;
  text-align: center;
}

.login-form input {
  width: 100%;
  padding: 12px 16px;
  margin: 16px 0;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  color: var(--text);
  font-size: 14px;
}

.login-form button { width: 100%; }
`;

export const JS = `
async function search(e) {
  e.preventDefault();
  const q = document.getElementById('search-input').value;
  const semantic = document.getElementById('semantic-toggle')?.checked ?? false;
  if (!q) return;
  window.location.href = '/view/search?q=' + encodeURIComponent(q) + (semantic ? '&semantic=true' : '');
}

function confidenceBar(value) {
  const pct = Math.round(value * 100);
  const cls = value >= 0.7 ? 'confidence-high' : value >= 0.3 ? 'confidence-med' : 'confidence-low';
  return '<div class="confidence-bar"><div class="fill ' + cls + '" style="width:' + pct + '%"></div></div> ' + pct + '%';
}
`;
