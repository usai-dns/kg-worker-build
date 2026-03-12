import { Env, errorResponse } from "./types";

export function authenticate(request: Request, env: Env): Response | null {
  const authHeader = request.headers.get("Authorization");
  if (!authHeader) {
    return errorResponse("Missing Authorization header", 401);
  }

  const [scheme, token] = authHeader.split(" ");
  if (scheme !== "Bearer" || !token) {
    return errorResponse("Invalid Authorization format. Use: Bearer <token>", 401);
  }

  if (token !== env.KG_AUTH_SECRET) {
    return errorResponse("Invalid token", 403);
  }

  return null; // auth passed
}

export function authenticateFromCookie(request: Request, env: Env): boolean {
  const cookie = request.headers.get("Cookie") ?? "";
  const match = cookie.match(/kg_session=([^;]+)/);
  return match !== null && match[1] === env.KG_AUTH_SECRET;
}
