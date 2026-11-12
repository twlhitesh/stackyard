# Azure as Stackyard's primary AI: what exists, what it costs, how the $100 lasts

Set up and tested on Nov 10, 2026. Commands were run with the Azure CLI (2.92.0) signed in to the builder's account.

## Subscription

- Offer: **Azure for Students** (`AzureForStudents_2018-01-01`), spending limit **on**, $100 credit, expires Nov 10, 2027.
- A policy allows only five regions: Malaysia West, Central India, Indonesia Central, India South Central, UAE North.
- Only **UAE North** offers pay-per-use AI models (292 models). Central India has 20 models, all on hourly "provisioned" billing, which we never use.
- The full list of UAE North models with non-zero quota is in `uaenorth-quota.txt`. Most OpenAI image models (gpt-image-1, -1-mini, -1.5, -2), FLUX 1.1 Pro, FLUX Kontext and the MAI image models have **zero quota** on this subscription, and student subscriptions cannot request more.

## What was created

| Resource | Name | Notes |
|---|---|---|
| Resource group | `rg-stackyard` (UAE North) | tag `project=stackyard` |
| AI Services account | `stackyard-ai-kcthi`, S0 | no monthly fee; bills per call |
| Deployment `text` | gpt-oss-120b, Global Standard, capacity 200 (200K tokens/min) | writes stacks |
| Deployment `art` | FLUX.2 [pro], Global Standard, capacity 5 | draws pictures |
| Deployment `eye` | gpt-4.1-mini, Global Standard, capacity 30 (30K tokens/min) | looks at pictures |
| Budget | `stackyard-100`, $100 a year, email alerts at $25, $50, $75 | alerts only; the spending limit is the hard stop |

Endpoint and key are in `.env.local` (git-ignored) as `AZURE_AI_ENDPOINT`, `AZURE_AI_KEY` and the three deployment names. Nothing bills by the hour.

## Smoke test (`smoke.mjs`), total cost about $0.035

| Call | Result |
|---|---|
| text, strict JSON schema | HTTP 200 in 1.6 s; 107 in, 160 out tokens |
| art, 1024x672 PNG | HTTP 200 in 9.2 s; `flux-kitchen.png` |
| eye, picture in, hotspot boxes out | HTTP 200 in 4.7 s; 340 in, 261 out tokens; 8 objects with boxes |

`flux-card.png` shows the picture Atkinson-dithered to 512 by 342 with the boxes the eye returned. The kettle, cat, jar, window and plant boxes sit on the right objects; the bowl and knife boxes are a little off. The model also drew a fake signature in the corner, so the prompt needs "no signature, no text".

API notes found while testing:
- Text and eye: `https://stackyard-ai-kcthi.openai.azure.com/openai/v1/chat/completions`, header `api-key`, `model` = deployment name. Response headers carry `x-ratelimit-remaining-*`.
- FLUX: `https://stackyard-ai-kcthi.services.ai.azure.com/providers/blackforestlabs/v1/flux-2-pro?api-version=preview`, header `Authorization: Bearer <key>`, `model` = deployment name (`art`), answer in `data[0].b64_json`. The `api.cognitive.microsoft.com` host in the docs does not exist for this resource.

## Prices (Azure retail price list, Global)

| Model | Price | Per use |
|---|---|---|
| gpt-oss-120b | $0.15 in / $0.60 out per 1M tokens | a full build (about 5.4K in, 1.2K out) is about **$0.0015** |
| FLUX.2 [pro] | $0.03 for the first megapixel | **$0.03 a picture** at 1024x672 (0.69 MP) |
| gpt-4.1-mini | $0.40 in / $1.60 out per 1M tokens | a hotspot look is about **$0.0006** |

An illustrated four-card stack (one build, four pictures, four looks, one retry) costs about **$0.13**. Pictures are 95% of the cost.

## How the $100 lasts until Jan 29

| Share | Amount | Buys |
|---|---|---|
| Building samples, testing, the demo video (now to Dec 4) | $20 | about 600 pictures |
| Judging period, Dec 16 to Jan 29 (45 days) | $55 | about 1,800 pictures, about 40 a day |
| Reserve, never planned | $25 | keeps the subscription from being disabled |

Fences the app must enforce (Upstash counters, all settings in environment variables):
1. A daily dollar budget, counted in the app from each call's price, with separate shares for the builder, judges and public visitors. When the art share is used up, the picture tool turns off and builds continue with free art (SVG and generators).
2. Picture cache keyed by the prompt, so a repeated request costs nothing.
3. One picture size (1024x672) and PNG; no larger.
4. The FLUX deployment's capacity of 5 already throttles bursts.
5. Text is cheap enough that it only needs a loose cap.

## Fallbacks

- If Azure is down, out of credit, or rate-limited: text falls back to Groq (`openai/gpt-oss-120b`, same model, same prompts), art falls back to SVG drawn by Groq's `qwen/qwen3.8-27b` plus our own rasterizer.
- Groq: one key from one account. Groq's Services Agreement ties an account to one customer and says Groq has no obligation to give a customer several accounts. Spreading traffic over several accounts to get around per-account rate limits is likely against the spirit of those terms, and the hackathon rules require third-party APIs to be used within their terms. With Azure as the primary, one Groq key as a backup is enough.

## Not verified

- What one unit of FLUX deployment capacity means (requests per minute is likely, not confirmed).
- Whether the Azure for Students offer counts spending in exactly the retail prices above. Check the Cost Management page after a day of use.
- Content filtering on FLUX: none was triggered in the test.

## Clean-up

Everything lives in `rg-stackyard`. `az group delete -n rg-stackyard` removes it all (ask first; this is irreversible).
