import { Env, jsonResponse, errorResponse } from "../types";
import { createFragment } from "../db/fragments";
import { logEvent } from "../db/events";

export async function handleFragment(request: Request, env: Env): Promise<Response> {
  const body = await request.json<{
    content: string;
    source_type: string;
    source_id?: string;
  }>();

  if (!body.content || !body.source_type) {
    return errorResponse("Missing 'content' or 'source_type' field");
  }

  const fragment = await createFragment(env.DB, {
    content: body.content,
    source_type: body.source_type,
    source_id: body.source_id,
  });

  await logEvent(env.DB, {
    type: "ingestion",
    detail: { method: "fragment", source_type: body.source_type },
  });

  return jsonResponse(fragment, 201);
}
