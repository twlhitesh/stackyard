# Deploying Stackyard

The production app is deployed at [stackyard-five.vercel.app](https://stackyard-five.vercel.app/). This guide covers deploying your own copy. Keep provider keys in the hosting platform's environment settings; never commit them.

## Requirements

- Node.js 24 and npm for local checks.
- A GitHub fork or clone of Stackyard.
- A Vercel project for the web app and serverless AI functions.
- Azure AI Foundry deployments for the writer, illustrator, and vision model. Groq is optional as a text fallback.
- Upstash Redis is recommended for shared rate limits, budgets, and the picture cache.

The complete variable list and safe defaults are in [`.env.example`](../.env.example).

## Deploy to Vercel

1. Import your GitHub fork into Vercel with the Vite preset, repository root as the project root, `npm run build` as the build command, and `dist` as the output directory.
2. Add the required AI variables from `.env.example` in Vercel's project settings. Set the Azure endpoint, key, and deployment names. Add `GROQ_API_KEY` if you want the text fallback.
3. Add Upstash Redis and configure its REST URL and token. Without Redis, counters use process memory and won't be shared reliably across serverless instances.
4. Deploy and open `/api/status`. Check that the response is JSON and that `state` is `available` or `out_of_quota`, rather than `off`.
5. Make sure the production URL opens in a private browser window. Judges and other visitors must not need a Vercel login.

`vercel.json` sets the function timeouts, rewrites `/stackyard` and `/about`, and applies the security headers.

## Environment and privacy

The AI key stays in the serverless function. Exported stacks contain no AI and block network access. Prompts aren't stored. Leave `LANGFUSE_CAPTURE_CONTENT` disabled in production so prompt and answer text aren't sent to Langfuse.

The defaults in `.env.example` include shared daily call and image budgets. Review them before enabling AI for a public deployment. `AI_ART_TOTAL_USD` is the lifetime picture budget; set it to fit the available credit.

## Verify a deployment

The `CI` workflow runs `npm run check` and `npm run build` on pushes and pull requests. The `Uptime check` workflow tests the site and `/api/status` daily. For your fork, add the Actions variable `STACKYARD_URL` with the production origin, such as `https://your-project.vercel.app`.

For local validation, run:

```sh
npm ci
npm run check
npm run build
```

These checks don't call the paid AI models. `npm run eval:ai` sends 12 real requests through the configured models; run it only when you intend to measure generation and have budget available.

## `/api/status` states

| State | Meaning |
| --- | --- |
| `available` | AI is enabled and the shared daily budget has room. |
| `out_of_quota` | The daily text budget has been used. |
| `off` | AI is disabled or the required provider configuration is missing. |

If `/api/status` returns HTML, check the Vercel build output and ensure the project root is the repository root so the `api/` functions are deployed.
