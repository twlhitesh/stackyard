// Is this address a play link? Kept apart from playLink.ts so the first screen can ask without loading the
// validator and the interpreter that creating a link needs.

export const PLAY_PREFIX = "#play=";

export const isPlayHash = (hash: string): boolean => hash.startsWith(PLAY_PREFIX);