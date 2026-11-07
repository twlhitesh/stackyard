// Builds one self-contained HTML file from a stack and the player bundle.

import { saveStackText } from "../model/schema";
import type { Stack } from "../model/types";

export const STACK_TAG_ID = "stackyard-stack";

async function sha256Base64(text: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  let bin = "";
  new Uint8Array(buf).forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin);
}

export function safeFileName(name: string): string {
  const cleaned = name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "").replace(/\s+/g, " ").trim().replace(/^\.+/, "");
  return (cleaned || "stack").slice(0, 80);
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** Stack data goes into a JSON script tag; `<` is escaped so nothing can close the tag early. */
export function embedStackJson(stack: Stack): string {
  return saveStackText(stack).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
}

export async function buildStackFile(stack: Stack, playerJs: string, playerCss: string, notices: string): Promise<string> {
  const hash = await sha256Base64(playerJs);
  const csp = `default-src 'none'; script-src 'sha256-${hash}'; style-src 'unsafe-inline'; font-src data:; img-src data:; media-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<title>${escapeHtml(stack.name)}</title>
<style>${playerCss}</style>
</head>
<body>
<div id="root"></div>
<script type="application/json" id="${STACK_TAG_ID}">${embedStackJson(stack)}</script>
<script>${playerJs}</script>
<!--
${notices.replace(/-->/g, "--&gt;")}
-->
</body>
</html>
`;
}

/** Find the stack data inside an exported file without running anything in it. */
export function extractStackJson(html: string): string | null {
  const open = html.indexOf(`<script type="application/json" id="${STACK_TAG_ID}">`);
  if (open < 0) return null;
  const start = html.indexOf(">", open) + 1;
  const end = html.indexOf("</script>", start);
  if (end < 0) return null;
  return html.slice(start, end);
}
