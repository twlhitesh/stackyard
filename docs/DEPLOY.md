# Deploying Stackyard

Step-by-step, for doing it the first time on Windows with PowerShell. Every step that only you can do (accounts, clicks on other people's websites, secrets) is marked **YOU DO THIS**.

**Status of this guide:** written from the code in this repository. None of it has been run against a real Vercel, Upstash, Google or GitHub account yet. Button names on those websites change, so follow the intent if a label differs. Where a command below has not been run, it says so.

Variable names below come from `api/_lib/config.ts`, `api/_lib/store.ts` and `.env.example`.

## 0. Before you start

You need:

- A GitHub account, a Vercel account (sign in with GitHub), and a Google account for Google AI Studio.
- Git and Node.js installed. Check in PowerShell:

```powershell
git --version
node --version
```

- The code passing locally. From the project folder:

```powershell
cd C:\Users\hites\Desktop\kiro_all
npm install
npm run typecheck
npm test
npm run build
```

`npm test` includes `tests/secrets.test.ts`, which scans the repository for secrets. Do not push if it fails.

## 1. Put the code on a public GitHub repository

1. **YOU DO THIS.** On github.com choose **New repository**. Name it `stackyard`, set it to **Public**, and leave **all "Add a README / .gitignore / license" boxes unticked** (the project already has its own).
2. Check what is about to be pushed. In PowerShell, from the project folder:

```powershell
git status
git ls-files | Select-String "\.env"
git ls-files .kiro | Select-Object -First 5
git check-ignore -v .kiro
```

   - `git ls-files | Select-String "\.env"` must show only `.env.example`. If it shows `.env` or `.env.local`, stop and remove it from Git before pushing.
   - `git ls-files .kiro` must list files (specs, steering and hooks are required by the Kiroween rules).
   - `git check-ignore -v .kiro` must print nothing. If it prints a line, `.kiro` is ignored: remove that rule from `.gitignore`.
   - Commit anything pending first (`git add <files>`, `git commit -m "..."`).
3. **YOU DO THIS.** Connect and push (replace `YOUR-NAME`):

```powershell
git remote add origin https://github.com/YOUR-NAME/stackyard.git
git push -u origin main
```

   If `git remote add` says `origin` already exists, run `git remote -v` and check it points at your repository.
4. **YOU DO THIS.** Open the repository on github.com and check:
   - The **About** box (right side) shows **MIT License**. GitHub needs a few minutes to detect it. The `LICENSE` file is in the repository root.
   - The `.kiro` folder is visible in the file list.
   - The **Actions** tab shows the **CI** workflow running. This is the first time `.github/workflows/ci.yml` runs, so it may need fixes; read the failing step's log if it goes red.

## 2. Import the repository in Vercel

1. **YOU DO THIS.** At vercel.com choose **Add New... > Project**, then **Import** your `stackyard` repository.
2. Settings on the import screen:

| Setting | Value |
|---|---|
| Framework Preset | **Vite** |
| Root Directory | `./` (leave as is) |
| Build Command | `npm run build` (turn on **Override** if it shows something else) |
| Output Directory | `dist` |
| Install Command | leave the default |

   You do not need to configure the `api/` folder. Vercel turns `api/generate.ts` and `api/status.ts` into functions by itself, and `vercel.json` already sets the generate function to a 60 second limit and adds two security headers. Files in `api/_lib/` are helpers and are not exposed as endpoints.
3. Skip environment variables for now and choose **Deploy**. The site will work without the AI; `/api/status` will say `"state":"off"` until step 4.
4. In **Project > Settings > Build and Deployment**, check **Node.js Version** is a current version your project supports (22.x or 24.x, whichever is offered). CI uses 24.
5. **Deployment protection.** In **Settings > Deployment Protection**, make sure the production address is reachable without a Vercel login. Then open your production address (for example `https://stackyard-xxxx.vercel.app`) in a private browser window. If it asks for a login, judges could not use it either.

Write your production address down. Below it is called `YOUR-URL` (no trailing slash).

## 3. Create the Upstash Redis database (daily limits)

Without it, limits are kept in memory, which does not work on Vercel (each function instance forgets them). The code only stores counters (numbers), never prompts or stacks.

**Option A, from Vercel (easier).** **YOU DO THIS.**

1. In your Vercel project open **Storage** (or **Marketplace**), choose **Upstash > Redis**, pick the free plan, and connect it to the `stackyard` project for the Production environment.
2. Vercel adds the connection variables to the project for you. The code accepts either pair:
   - `KV_REST_API_URL` and `KV_REST_API_TOKEN` (what the Vercel integration typically adds), or
   - `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`.
3. In **Settings > Environment Variables**, confirm one of those pairs exists.

**Option B, directly at Upstash.** **YOU DO THIS.**

1. At console.upstash.com create a Redis database (free plan).
2. On the database page find the **REST API** section. Copy the **REST URL** (starts with `https://`) and the **REST Token**. Do not use the `redis://` or `rediss://` connection string; the code speaks REST only.
3. In Vercel **Settings > Environment Variables** add:
   - `UPSTASH_REDIS_REST_URL` = the REST URL
   - `UPSTASH_REDIS_REST_TOKEN` = the REST token (tick **Sensitive** if offered)

## 4. Set the AI environment variables in Vercel

**YOU DO THIS.** In **Settings > Environment Variables**, add each variable for **Production** (add Preview too if you want AI in preview deployments).

First make the random values. In PowerShell:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Run it twice, once for `AI_SALT` and once for `AI_TOKEN_SECRET`. Keep them in a password manager. **Never commit these values, never paste them into a chat or a file in the repository.** (A Kiro hook blocks writing secrets into the repository, and the secret scan test checks for them.)

| Variable | Value | Notes |
|---|---|---|
| `GEMINI_API_KEY` | your key from Google AI Studio | **Sensitive.** In AI Studio choose **Get API key** and create one. Without it the AI is off. |
| `GEMINI_TIER` | `free` | `free` or `paid`. See step 9 for `paid`. |
| `AI_SALT` | random hex from above | Used to hash visitors and judge codes. If you change it later, you must regenerate `JUDGE_CODE_HASHES`. |
| `AI_TOKEN_SECRET` | a second random hex | Signs the retry tokens between attempts. |
| `JUDGE_CODE_HASHES` | see step 5 | One hash, or several separated by commas. |

Optional (the defaults in the code are shown; set them only to change behavior):

| Variable | Default | Meaning |
|---|---|---|
| `AI_PRIMARY_MODEL` | `gemini-3.8-flash` | First model tried. |
| `AI_FALLBACK_MODEL` | `gemini-3.5-flash-lite` | Used when the first one hits its quota. |
| `AI_VISITOR_DAILY_LIMIT` | `10` | AI requests per visitor per day (Pacific Time). Judges are exempt. |
| `AI_DAILY_BUDGET` | `400` on free, `5000` on paid | Provider calls per day for everyone. |
| `AI_JUDGE_RESERVE_PCT` | `30` | Share of the daily budget kept for judges. |
| `AI_ENABLED` | on | Set to `false` to switch the AI off without removing the key. |
| `ALLOWED_ORIGINS` | empty | Leave empty. Empty means "same host as the page", which is right for one Vercel address. |
| `AI_PROVIDER_TIMEOUT_MS` | `50000` | Keep below the 60 second function limit in `vercel.json`. |

Check the real model names and limits for your project in Google AI Studio. The numbers in `.kiro/steering/product.md` are from October 2026.

Environment variable changes only apply to **new** deployments. After saving, go to **Deployments**, open the menu on the latest one, and choose **Redeploy**.

## 5. The judge access code

Judges get a code that lifts the per-visitor limit. The code itself is never stored anywhere in the app; only its hash is.

1. **YOU DO THIS.** Choose a code (for example three random words and a number). Make its hash with the same salt you saved in Vercel:

```powershell
node scripts/judge-code.mjs "THE-CODE" "THE-AI_SALT-VALUE"
```

   It prints a 64-character hex string. This command has not been run for this guide; the script is `scripts/judge-code.mjs`.
2. **YOU DO THIS.** Put that hex string into the Vercel variable `JUDGE_CODE_HASHES`. For more than one code, separate hashes with commas. Redeploy.
3. **YOU DO THIS.** Share the **code** (not the hash) **only** in the private field of the Devpost submission form meant for testing instructions and credentials, with the steps: open the app, choose **AI > I have an access code...**, type the code, tick the 18+ box, then use **AI > Make a stack with AI...**. Do not put the code in the README, the repository, the public Devpost text, the video, or social posts.

Five wrong codes in an hour from one visitor are blocked for that hour.

## 6. Set the repository variable for the uptime check

**YOU DO THIS.** On github.com open the repository, then **Settings > Secrets and variables > Actions > Variables** tab > **New repository variable**.

- Name: `STACKYARD_URL`
- Value: `YOUR-URL`, for example `https://stackyard-xxxx.vercel.app` (https, no trailing slash needed)

This is a variable, not a secret, because the address is public.

Then **YOU DO THIS**: open the **Actions** tab > **Uptime check** > **Run workflow**. A green run means both the page and `/api/status` answered correctly. If `STACKYARD_URL` is missing, the run fails with a message saying so.

The uptime check runs every day at 14:17 UTC. After January 29, 2027 (UTC) it stops checking and passes. GitHub disables scheduled workflows in a public repository after 60 days without repository activity; if the Actions tab shows the workflow as disabled, click **Enable workflow**.

## 7. Verify the deployment with /api/status

In PowerShell (replace `YOUR-URL`):

```powershell
Invoke-RestMethod "YOUR-URL/api/status"
```

Or with curl (use `curl.exe`; plain `curl` in PowerShell is a different command):

```powershell
curl.exe -s "YOUR-URL/api/status"
```

Expected shape (from `StatusResponse` in `src/ai/protocol.ts`):

```json
{ "state": "available", "mode": "free", "stats": { "started": 0, "completed": 0 } }
```

| You see | Meaning | Fix |
|---|---|---|
| `state: available` | AI on, budget left | Nothing |
| `state: off` | No `GEMINI_API_KEY`, or `AI_ENABLED=false` | Set the key, then redeploy |
| `state: out_of_quota` | Today's visitor budget is used up (judges still get through) | Wait for midnight Pacific Time or raise `AI_DAILY_BUDGET` |
| `mode: free` or `paid` | Value of `GEMINI_TIER` | See step 9 |
| 404 or HTML instead of JSON | The `api/` functions did not deploy | Check the Vercel build log and that the Root Directory is `./` |

Also open `YOUR-URL` in a browser and walk the demo path (open a sample stack, press a button, export).

## 8. Smoke test of AI generation

Use the real app first. **YOU DO THIS.** Open `YOUR-URL`, choose **AI > I have an access code...** and enter your judge code, then **AI > Make a stack with AI...**, tick the 18+ box, ask for something small ("a three-card quiz about the planets with a score on the last card"). A working stack should appear. Then open **AI > How the AI is doing...** and check the counters moved.

For a command-line check (not run for this guide):

```powershell
$u = "YOUR-URL"
$code = Read-Host "Judge code"
$body = @{ mode = "create"; text = "A three-card quiz about the planets with a score on the last card"; adult = $true; judgeCode = $code; attempt = 1 } | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri "$u/api/generate" -Headers @{ Origin = $u } -ContentType "application/json" -Body $body
```

The `Origin` header is required: the function refuses calls that do not come from its own page.

- `ok: True` with `kind: stack` means the whole path works (Vercel, Gemini key, validation).
- `ok: False` with `retry: True` also proves Gemini answered; the real app repeats up to 3 times automatically and passes the problems back to the model.
- Otherwise read `code`: `off` (no key), `region` (free tier and your country is in the EEA, Switzerland or UK), `age`, `limit`, `quota`, `badcode` (code or salt does not match the hash), `blocked`, `unavailable` (Gemini did not answer, check the key and model names), `origin`, `bad_request`, `failed`.

Each smoke test uses one provider call from the daily budget.

## 9. Switching to paid Gemini for the judging period (configuration only)

Why: the free tier has a small daily quota that judges would compete for, and Gemini's terms allow only paid services for users in the EEA, Switzerland and the UK (see decisions **D1** and **D2** in `.kiro/specs/stackyard-core/requirements.md`; D1 covers adults-only use, D2 covers paid AI during judging). Judging runs Dec 16, 2026 1:00 PM PT to Jan 29, 2027 1:00 PM PT. Do this before Dec 16. It needs **no code change**: only the variables below.

1. **YOU DO THIS.** In Google AI Studio, create a **new project** for Stackyard's paid use and upgrade it: link a billing account. Google's billing page says upgrading means prepaying a minimum of $5 in credits ([Gemini API billing](https://ai.google.dev/gemini-api/docs/billing)). Check the current wording there.
2. **YOU DO THIS.** Set a **Project Spend Cap**, a monthly dollar limit for that project ([Google announcement](https://blog.google/innovation-and-ai/technology/developers-tools/more-control-over-gemini-api-costs)). Pick an amount you are happy to lose. When the cap is reached Google stops serving calls, so the AI will report "didn't answer" until the next month or until you raise it. A key without a cap can bill without a limit.
3. **YOU DO THIS.** In that project create a new API key.
4. **YOU DO THIS.** In Vercel **Settings > Environment Variables** change only:
   - `GEMINI_API_KEY` = the new paid project's key
   - `GEMINI_TIER` = `paid`
   - `AI_DAILY_BUDGET`: if you set it earlier, remove it (the default becomes 5000 on paid) or set a number you chose. The app counts provider calls, not dollars, so choose it together with your spend cap.
   - Keep `AI_PRIMARY_MODEL` and `AI_FALLBACK_MODEL` unless the paid project needs different model names.
5. **YOU DO THIS.** Redeploy (**Deployments > menu > Redeploy**).
6. Verify: `Invoke-RestMethod "YOUR-URL/api/status"` must show `mode: paid`. Run the step 8 smoke test again.

`GEMINI_TIER=paid` only changes how the app behaves: it removes the region block and raises the default budget. It does not make anything paid. **Only set it when `GEMINI_API_KEY` really belongs to the paid project**, otherwise users in the EEA, Switzerland and the UK would be served from a free service, which the Gemini terms do not allow.

To go back, restore the old key and set `GEMINI_TIER=free`, then redeploy.

## 10. Final checklist

- [ ] Repository public, **MIT License** shown in About, `.kiro` visible.
- [ ] CI is green on the `main` branch.
- [ ] Production address opens in a private window without a login.
- [ ] `/api/status` returns `available`, with the mode you intend.
- [ ] Judge code works in the live app; it appears only in the private Devpost field.
- [ ] `STACKYARD_URL` is set and the Uptime check run is green.
- [ ] `GEMINI_TIER=paid` with a capped paid key before Dec 16, 2026.
- [ ] The live URL and the demo video show the same thing, and `README.md` no longer says "Not yet deployed".
