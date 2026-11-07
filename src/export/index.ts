import type { Stack } from "../model/types";
import { buildStackFile, safeFileName } from "./exportFile";
import { NOTICES, PLAYER_CSS, PLAYER_JS } from "./player-bundle.generated";

export async function stackFileText(stack: Stack): Promise<string> {
  return buildStackFile(stack, PLAYER_JS, PLAYER_CSS, NOTICES);
}

export async function downloadStackFile(stack: Stack): Promise<void> {
  const text = await stackFileText(stack);
  const url = URL.createObjectURL(new Blob([text], { type: "text/html" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `${safeFileName(stack.name)}.html`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
