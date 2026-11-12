import { handleDraw } from "./_lib/handler";
import { realDeps } from "./_lib/deps";

export async function POST(request: Request): Promise<Response> {
  return handleDraw(request, realDeps());
}
