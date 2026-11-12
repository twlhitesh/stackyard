# Deploying Stackyard

Step by step, on Windows with PowerShell. Steps only you can do (accounts, secrets, clicks on other websites) are
marked **YOU DO THIS**.

**Status of this guide (2026-11-11):** written from the code. It has not been run against real Vercel, Upstash or
GitHub accounts yet. The Azure and Groq keys have been used from a local run (`npm run eval:ai`). Website button
labels change, so follow the intent if one differs.

Variable names come from `api/_lib/config.ts`, `api/_lib/store.ts`, `api/_lib/trace.ts` and `.env.example`.

## 0. Before you start

You need a GitHub account, a Vercel account (sign in with GitHub), the Azure AI Foundry resource with the three
deployments (`docs/research/azure/azure-setup.md`), and optionally a Groq key and a Langfuse project.

The code must pass locally, from the project folder:

```powershell
npm install
npm run check      # typecheck, language, samples, starters, MCP end to end
npm run build
```

## 1. Put the code on a public GitHub repository

1. **YOU DO THIS.** On github.com choose **New repository**, name it `stackyard`, set it **Public**, and leave every
   "Add a README / .gitignore / license" box unticked.
2. Check what is about to be pushed:

```powershell
git status
git ls-files | Select-String "\.env"     # must show only .env.example
git ls-files .kiro | Select-Object -First 5   # must list specs, steering and hooks
git check-ignore -v .kiro                # must print nothing
```

3. **YOU DO THIS.** Connect and push (replace `YOUR-NAME`):

```powershell
git remote add origin https://github.com/YOUR-NAME/stackyard.git
git push -u origin main
```

4. **YOU DO THIS.** On github.com check that the **About** box shows **MIT License**, that `.kiro` is in the file list,
   and that the **CI** workflow in **Actions** goes green (this is its first run on GitHub).

## 2. Import the repository in Vercel

1. **YOU DO THIS.** **Add New... > Project**, then **Import** `stackyard`.
2. Framework Preset **Vite**, Root Directory `./`, Build Command `npm run build`, Output Directory `dist`.
   `vercel.json` already rewrites `/stackyard`, sets the security headers, and gives `api/generate.ts` 120 s and
   `api/draw.ts` 60 s. Files in `api/_lib/` are helpers, not endpoints.
3. Deploy without environment variables first. The site works without the AI; `/api/status` says `"state":"off"`.
4. **Settings > Deployment Protection**: the production address must open in a private window without a Vercel login,
   or judges could not use it.

Below, your production address is `YOUR-URL` (no trailing slash).

## 3. Upstash Redis (limits, budgets and the picture cache)

Without it the counters live in memory, which does not work on Vercel. Only counters and cached pictures are stored,
never prompts or stacks.

**YOU DO THIS.** In the Vercel project open **Storage**, add **Upstash > Redis** (free plan) for Production. The code
accepts `KV_REST_API_URL` / `KV_REST_API_TOKEN` (what the integration adds) or `UPSTASH_REDIS_REST_URL` /
`UPSTASH_REDIS_REST_TOKEN`. Use the REST URL, not the `redis://` string.

## 4. Environment variables in Vercel

**YOU DO THIS.** **Settings > Environment Variables**, for Production. Make the two random values with:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Never commit these values or paste them into a file in the repository (a Kiro hook blocks writing secrets).

| Variable | Value |
| --- | --- |
| `AZURE_AI_ENDPOINT`, `AZURE_AI_KEY` | the Foundry resource address and key (**Sensitive**) |
| `AZURE_TEXT_DEPLOYMENT`, `AZURE_ART_DEPLOYMENT`, `AZURE_EYE_DEPLOYMENT` | `writer`, `art`, `eye` (the deployment names) |
| `GROQ_API_KEY` | optional backup for text (**Sensitive**) |
| `AI_SALT`, `AI_TOKEN_SECRET` | the two random values. Changing `AI_SALT` later means remaking the judge hashes |
| `JUDGE_CODE_HASHES` | see step 5 |
| `LANGFUSE_PUBLIC_KEY`, `LANGFUSE_SECRET_KEY` | optional, see `docs/observability.md`. Leave `LANGFUSE_CAPTURE_CONTENT` unset in production unless you want judge requests' text in Langfuse |

Defaults worth knowing (from `api/_lib/config.ts`; set a variable only to change one):

| Variable | Default | Meaning |
| --- | --- | --- |
| `AZURE_REASONING_EFFORT` | `low` | `minimal` passed 1 of 4 test builds where `low` passed 4 of 4 (`docs/eval/`) |
| `AI_PRIMARY_MODEL`, `AI_FALLBACK_MODEL` | `azure:writer`, then `groq:openai/gpt-oss-120b` | `<provider>:<model>` |
| `AI_VISITOR_DAILY_LIMIT`, `AI_DAILY_BUDGET` | 500, 3000 | text requests per visitor, and model calls for everyone, per Pacific day |
| `AI_ART_DAILY_USD`, `AI_ART_TOTAL_USD` | 6, 80 | picture dollars per day, and ever. The lifetime cap is the hard stop that protects the $100 credit |
| `AI_MAX_PICTURES_PER_STACK` | 12 | |
| `AI_ENABLED`, `AI_ART_ENABLED` | on | set `false` to switch text or pictures off without removing keys |

Environment changes only apply to new deployments: **Deployments > menu > Redeploy**.

## 5. The judge access code

The code is never stored, only its hash.

1. **YOU DO THIS.** Choose a code and hash it with the same salt you set in Vercel:

```powershell
node scripts/judge-code.mjs "THE-CODE" "THE-AI_SALT-VALUE"
```

2. Put the printed hex into `JUDGE_CODE_HASHES` (comma separated for several) and redeploy.
3. Share the **code** only in the private testing field of the Devpost form, with the steps: open the app, AI > I have
   an access code, type it, confirm 18+, then make a stack. Never put it in the README, the repo, the video or posts.

Five wrong codes in an hour lock that visitor out for the hour.

## 6. The uptime check

**YOU DO THIS.** GitHub **Settings > Secrets and variables > Actions > Variables**: add `STACKYARD_URL` = `YOUR-URL`.
Then **Actions > Uptime check > Run workflow**. It runs daily and stops after January 29, 2027. GitHub disables
scheduled workflows after 60 days without activity; re-enable it if needed.

## 7. Verify

```powershell
Invoke-RestMethod "YOUR-URL/api/status"
```

| You see | Meaning |
| --- | --- |
| `state: available` | AI on, budget left |
| `state: off` | no Azure or Groq key, or `AI_ENABLED=false` |
| `state: out_of_quota` | today's text budget is used up |
| HTML instead of JSON | the `api/` functions did not deploy: check the build log and Root Directory |

Then walk the demo path in a browser (`docs/demo-script.md`): open a sample, press a button, edit a script, export.

## 8. Smoke test of AI generation

In the live app: enter the judge code, confirm 18+, and ask for something small. A stack should arrive with a line
saying how many buttons the checker pressed. With Langfuse keys set, the build appears in Langfuse as `ai.generate`.

From the command line, the same requests as the local evaluation can be sent to any copy of the function with
`npm run eval:ai` (it calls the handler directly, so it measures the code, not the deployment).

## 9. Final checklist

- [ ] Repository public, MIT shown in About, `.kiro` visible, CI green
- [ ] Production address opens in a private window without a login
- [ ] `/api/status` says `available`
- [ ] Judge code works live, and appears only in the private Devpost field
- [ ] `STACKYARD_URL` set and the uptime run is green
- [ ] Picture budget (`AI_ART_DAILY_USD`, `AI_ART_TOTAL_USD`) chosen so pictures last until January 29, 2027
- [ ] The live app and the demo video show the same thing, and the README links the live address

## Share image

`index.html` points `og:image` and the canonical link at `%SITE_URL%`. On Vercel it is filled in from the production
domain automatically (`vite.config.ts`); set `SITE_URL` only for a custom domain. Check the preview in a post draft.
