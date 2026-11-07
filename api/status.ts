import { handleStatus } from "./_lib/handler";
import { realDeps } from "./_lib/deps";

export async function GET(request: Request): Promise<Response> {
  return handleStatus(request, realDeps());
}