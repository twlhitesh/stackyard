# Stackyard

**Describe a small app in plain words. Stackyard builds it as cards with scripts you can read, change, and keep.**

[Try Stackyard](https://stackyard-five.vercel.app/) · [How it works](https://stackyard-five.vercel.app/about)

Built with Kiro for Kiroween 2026 in the Resurrection category.

Stackyard takes inspiration from HyperCard: teachers made quizzes, shop owners made price lists, and kids made games from cards, buttons, and HyperTalk scripts. The project brings that readable style to AI-generated apps. The person who asks for a stack can inspect and edit the result after the AI finishes.

![A generated times-table quiz in Stackyard. The checker reports eight cards and all 21 buttons pressed.](docs/screenshots/08-ai-built-disc.webp)

*A real build: eight cards, eight pictures, and 21 buttons checked on their own and in order, twice.*

## What you can do

- Describe a small app and let the AI draft its cards, fields, buttons, and scripts.
- Play the sample stacks from a desk where each stack is a disc.
- Reveal and edit HyperTalk scripts. A change takes effect in the running stack.
- Use Author mode to add cards and objects and edit their behavior.
- Export a stack as one HTML file that runs offline without an account or AI service.

The AI is for adult authors. Players can be any age; exported stacks contain no AI.

## How Stackyard checks a build

The writer model returns a stack as JSON. Stackyard repairs a few formatting slips, then runs its own checker before showing the result. The checker parses every script, looks up commands and object names, opens the cards, presses buttons on a hidden copy, and runs the AI's optional checks. It presses buttons individually and in order, twice. Problems go back to the model in plain English with a suggested fix, for up to three attempts.

The writer uses gpt-5-mini through Azure AI Foundry, with Groq as a backup. Pictures are generated after the scripts pass: an image model draws each card, Stackyard dithers it to black and white, and a vision model locates the clickable objects. The picture pipeline does not change the scripts.

Stackyard has its own HyperTalk interpreter and checker. The browser app, exported player, and MCP server use the same interpreter and checker, so they agree on what a valid stack can do. Scripts are sandboxed from the browser page, network, and local files. Prompts are not stored.

## Kiro in the build

The project was built in Kiro IDE. Requirements-first specs describe the core product and MCP server. Steering files carry product, technical, and hackathon rules between sessions. Hooks guard file writes for secrets, run a typecheck when an agent turn ends, and prompt for a build-log entry after a spec task. A Stackyard authoring skill teaches agents how to create, validate, run, and export stacks through Stackyard's MCP server.

Kiro used Stackyard's MCP server to create, validate, and export a stack. Playwright MCP drove the app in a real browser; Azure MCP helped identify available models and regions; the Context7 power checked library documentation. The dated build log records what changed and what failed.

## Evidence

In a 12-request AI evaluation recorded on November 11, 2026, 11 stacks passed the checker within three attempts, four passed on the first try, and the mean build time was 59 seconds. These numbers describe that evaluation run.

`npm run check` runs the typecheck, language/reference checks, sample and starter checks, API checks, the MCP server checks, 42 MCP edge cases, and property checks. GitHub Actions runs `npm run check` and the production build on pushes and pull requests.

## Run locally

```sh
npm ci
npm run dev
```

The sample stacks, interpreter, editor, and export work without AI credentials. AI generation uses serverless functions and requires provider credentials; see [`.env.example`](.env.example) and [`docs/DEPLOY.md`](docs/DEPLOY.md). Never commit real keys.

Run the repository checks and production build with:

```sh
npm run check
npm run build
```

`npm run eval:ai` sends 12 real requests to the configured models and may incur provider charges.

## License

MIT. See [`LICENSE`](LICENSE).
