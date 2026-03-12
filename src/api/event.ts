import { Env, jsonResponse, errorResponse } from "../types";
import { logEvent } from "../db/events";

export async function handleEvent(request: Request, env: Env): Promise<Response> {
  const body = await request.json<{
    type: string;
    detail?: unknown;
    session_id?: string;
  }>();

  if (!body.type) {
    return errorResponse("Missing 'type' field");
  }

  // Fire and forget — log but respond immediately
  env.DB.prepare("SELECT 1").run(); // ensure DB is available
  logEvent(env.DB, {
    type: body.type,
    detail: body.detail,
    session_id: body.session_id,
  });

  return jsonResponse({ accepted: true }, 202);
}
