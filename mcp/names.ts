// Turn a stack title into a safe file name. Pure, so tests can throw any text at it.
import { safeFileName } from "../src/export/exportFile";

const FORBIDDEN = /[\\/:*?"<>|\u0000-\u001f]/g;
// Node 24 on Windows aborts the whole process (a libuv assertion) when a file name holds U+10FFFF, so it never reaches the disk.
const CRASHES_NODE = /\u{10FFFF}/gu;
const WINDOWS_DEVICE = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i;

/** Returns "" when the title has no letter or digit that can go in a file name. */
export function fileBase(title: string): string {
  if (!/[\p{L}\p{N}]/u.test(title.replace(FORBIDDEN, ""))) return "";
  const cleaned = safeFileName(title.replace(CRASHES_NODE, "")).replace(/[. ]+$/, "");
  return WINDOWS_DEVICE.test(cleaned) ? `stack-${cleaned}` : cleaned;
}

/** Accept "Quiz" and "Quiz.json" for the same stack. */
export const withoutJson = (name: string): string => name.trim().replace(/\.json$/i, "");
