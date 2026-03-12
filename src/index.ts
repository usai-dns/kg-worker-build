import { Env, jsonResponse, errorResponse } from "./types";
import { authenticate, authenticateFromCookie } from "./auth";

// API handlers
import { handleIngest } from "./api/ingest";
import { handleKnowledge, handleKnowledgeBatch } from "./api/knowledge";
import { handleQuery } from "./api/query";
import { handleGetEntity, handleGetSubgraph, handleUpdateEntity, handleDeleteEntity } from "./api/entity";
import { handleGraph, handleClusters, handleStats } from "./api/graph";
import { handleFragment } from "./api/fragment";
import { handleEvent } from "./api/event";

// Cron handlers
import { runJanitor } from "./crons/janitor";
import { runConfidenceDecay } from "./crons/decay";
import { runClustering } from "./crons/cluster";

// UI handlers
import { renderDashboard, renderLogin } from "./ui/dashboard";
import { renderEntityView } from "./ui/entity-view";
import { renderGraphView } from "./ui/graph-view";
import { renderSearchView } from "./ui/search-view";

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method;

    try {
      // --- Login / session routes (no auth required) ---
      if (path === "/login" && method === "POST") {
        return handleLogin(request, env);
      }

      // --- Web UI routes (cookie auth) ---
      if (method === "GET" && (path === "/" || path.startsWith("/view/"))) {
        if (!authenticateFromCookie(request, env)) {
          // Also accept Bearer token for UI
          const authResult = authenticate(request, env);
          if (authResult) {
            return renderLogin();
          }
        }

        if (path === "/") return renderDashboard(env);
        if (path.startsWith("/view/entity/")) return renderEntityView(env, path.slice("/view/entity/".length));
        if (path === "/view/graph") return renderGraphView(env);
        if (path === "/view/search") return renderSearchView(env, request);

        return errorResponse("Not found", 404);
      }

      // --- API routes (Bearer auth required) ---
      const authResult = authenticate(request, env);
      if (authResult) return authResult;

      // Ingestion
      if (path === "/ingest" && method === "POST") return handleIngest(request, env);
      if (path === "/knowledge" && method === "POST") return handleKnowledge(request, env);
      if (path === "/knowledge/batch" && method === "POST") return handleKnowledgeBatch(request, env);
      if (path === "/fragment" && method === "POST") return handleFragment(request, env);

      // Retrieval
      if (path === "/query" && method === "GET") return handleQuery(request, env);
      if (path === "/graph" && method === "GET") return handleGraph(request, env);
      if (path === "/clusters" && method === "GET") return handleClusters(request, env);
      if (path === "/stats" && method === "GET") return handleStats(request, env);

      // Entity CRUD
      if (path.match(/^\/entity\/[^/]+\/subgraph$/) && method === "GET") {
        const id = path.split("/")[2];
        return handleGetSubgraph(request, env, id);
      }
      if (path.match(/^\/entity\/[^/]+$/) && method === "GET") {
        const identifier = path.split("/")[2];
        return handleGetEntity(request, env, identifier);
      }
      if (path.match(/^\/entity\/[^/]+$/) && method === "PUT") {
        const id = path.split("/")[2];
        return handleUpdateEntity(request, env, id);
      }
      if (path.match(/^\/entity\/[^/]+$/) && method === "DELETE") {
        const id = path.split("/")[2];
        return handleDeleteEntity(request, env, id);
      }

      // Metrics
      if (path === "/event" && method === "POST") return handleEvent(request, env);

      // Maintenance
      if (path === "/maintenance/run" && method === "POST") {
        const report = await runJanitor(env);
        return jsonResponse({ success: true, report });
      }

      return errorResponse("Not found", 404);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Internal server error";
      console.error("Request error:", message);
      return errorResponse(message, 500);
    }
  },

  async scheduled(event: ScheduledEvent, env: Env, ctx: ExecutionContext): Promise<void> {
    const hour = new Date(event.scheduledTime).getUTCHours();

    switch (event.cron) {
      case "0 * * * *":
        // Hourly janitor
        ctx.waitUntil(runJanitor(env));
        break;

      case "0 4 * * *":
        // Daily confidence decay at 4am UTC
        ctx.waitUntil(runConfidenceDecay(env));
        break;

      case "0 3 * * *":
        // Daily clustering at 3am UTC
        ctx.waitUntil(runClustering(env));
        break;
    }
  },
};

async function handleLogin(request: Request, env: Env): Promise<Response> {
  const formData = await request.formData();
  const token = formData.get("token") as string;

  if (!token || token !== env.KG_AUTH_SECRET) {
    return new Response("Invalid token", { status: 403 });
  }

  return new Response(null, {
    status: 302,
    headers: {
      Location: "/",
      "Set-Cookie": `kg_session=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=86400`,
    },
  });
}
