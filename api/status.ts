import { handleStatus } from "./_lib/handler.js";
import { realDeps } from "./_lib/deps.js";

export async function GET(request: Request): Promise<Response> {
  return handleStatus(request, realDeps());
}