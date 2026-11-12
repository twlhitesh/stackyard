import { handleGenerate } from "./_lib/handler.js";
import { realDeps } from "./_lib/deps.js";

export async function POST(request: Request): Promise<Response> {
  return handleGenerate(request, realDeps());
}