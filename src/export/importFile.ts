import { loadStackText, type LoadResult } from "../model/schema";
import { extractStackJson } from "./exportFile";

export const MAX_IMPORT_BYTES = 10 * 1024 * 1024;

/** Reads a stack out of text (an exported HTML file or plain stack JSON). Nothing in the file is run. */
export function importStackText(text: string): LoadResult {
  const trimmed = text.trimStart();
  if (trimmed.startsWith("{")) return loadStackText(trimmed);
  const json = extractStackJson(text);
  if (json === null) return { ok: false, error: "I couldn't find a stack inside this file. It should be a file exported from Stackyard." };
  return loadStackText(json);
}

export async function importStackFile(file: File): Promise<LoadResult> {
  if (file.size > MAX_IMPORT_BYTES) return { ok: false, error: "This file is bigger than 10 MB, which is the most Stackyard will import." };
  try {
    return importStackText(await file.text());
  } catch {
    return { ok: false, error: "I couldn't read that file." };
  }
}
