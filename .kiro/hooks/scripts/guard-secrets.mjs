// PreToolUse guard: blocks file writes that contain an API key or the judge access code.
// The hook receives JSON on stdin. Exit code 2 blocks the tool call and shows stderr to the agent.
let input = "";
process.stdin.setEncoding("utf8");
for await (const chunk of process.stdin) input += chunk;

const patterns = [
  [/AIza[0-9A-Za-z_-]{30,}/, "a Google API key"],
  [/GEMINI_API_KEY\s*[=:]\s*["']?(?!\s|["']|$)[A-Za-z0-9_-]{12,}/, "a value for GEMINI_API_KEY"],
  [/JUDGE_CODE(?:_HASHES)?\s*[=:]\s*["']?(?!\s|["']|$)[A-Za-z0-9_-]{6,}/, "a judge access code"],
  [/UPSTASH_REDIS_REST_TOKEN\s*[=:]\s*["']?[A-Za-z0-9_=-]{16,}/, "an Upstash token"],
  [/gsk_[A-Za-z0-9]{40,}/, "a Groq API key"],
  [/(?:GROQ_API_KEY|AZURE_AI_KEY)\s*[=:]\s*["']?(?!\s|["']|$)[A-Za-z0-9_-]{12,}/, "a value for an AI provider key"],
  [/sk-lf-[A-Za-z0-9-]{16,}/, "a Langfuse secret key"],
  [/(?:LANGFUSE_SECRET_KEY|AI_TOKEN_SECRET|AI_SALT)\s*[=:]\s*["']?(?!\s|["']|$)[A-Za-z0-9_-]{12,}/, "a value for a server secret"],
];

for (const [re, what] of patterns) {
  if (re.test(input)) {
    console.error(`Blocked: this write contains ${what}. Secrets belong in the host's environment settings or .env.local (which is git-ignored), never in files that are committed.`);
    process.exit(2);
  }
}
process.exit(0);
