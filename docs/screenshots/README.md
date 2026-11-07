# Screenshots

Every screen of the app, taken by `e2e/screenshots.spec.ts` with the fake AI (no key, no network). Retake them with:

```
$env:STACKYARD_SCREENSHOTS = "1"; npx playwright test screenshots --project=desktop --workers=1
```

Desktop pictures are 1280x800. Phone pictures (50 to 53) are an iPhone 13 profile in Chromium, not a real phone.

| File | Screen |
| --- | --- |
| 01-first-screen | First visit: what Stackyard is, how to start, the AI notes, and the stacks window |
| 02 to 11 | Each sample stack, first card and second card: Welcome, Haunted House, Planet Flashcards, Recipe Box, How Stackyard Was Built |
| 12-about-dialog | Help > About Stackyard |
| 13-reference-window | HyperTalk reference |
| 20-author-mode | Author mode with the tools palette |
| 21-button-info | Button info window |
| 22-script-editor, 23-script-editor-mistake | Script editor, and with a mistake on line 2 |
| 24-explain-window | Explain this script (asks for the 18+ confirmation first) |
| 25-card-overview, 26-stack-info, 27-message-box | Card overview, stack info, message box |
| 28-play-link, 29-play-link-too-big | Share a play link, and the message when a stack is too big for a link |
| 30 to 33 | Make a stack with AI (empty, filled), the stack the AI made, Change this stack with AI |
| 34-ai-what-changed | What the AI changed: the list and the before and after of a script |
| 35-ai-access-code, 36-ai-stats | Access code window, How the AI is doing |
| 37-error-dialog | A script error in plain English, with Fix it and Script |
| 40, 41 | Add a picture: empty, and the dithered preview |
| 50 to 53 | Phone size: first screen, a card, the Tools menu, author mode |
