// Makes the hash to put in JUDGE_CODE_HASHES for an access code.
// Usage: node scripts/judge-code.mjs <code> [salt]   (salt defaults to the AI_SALT environment variable)
import { createHash } from "node:crypto";

const [code, saltArg] = process.argv.slice(2);
const salt = saltArg ?? process.env.AI_SALT ?? "";
if (!code || !salt) {
  console.error("Usage: node scripts/judge-code.mjs <code> <salt>   (or set AI_SALT)");
  process.exit(1);
}
console.log(createHash("sha256").update(salt + code).digest("hex"));
