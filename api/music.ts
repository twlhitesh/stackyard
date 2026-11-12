import { realDeps } from "./_lib/deps";
import { handleMusic } from "./_lib/music";

export async function GET(request: Request): Promise<Response> {
  return handleMusic(request, realDeps().store, process.env);
}
