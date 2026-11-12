import { realDeps } from "./_lib/deps.js";
import { handleMusic } from "./_lib/music.js";

export async function GET(request: Request): Promise<Response> {
  return handleMusic(request, realDeps().store, process.env);
}
