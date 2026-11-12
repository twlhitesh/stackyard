# Testing instructions (private Devpost field)

Paste the text below the line into the Devpost field "Testing instructions", which only judges can see. Fill in the two
`[[...]]` values first. Never put the access code anywhere else: not in the repository, the public description, the
video or a social post.

---

**Stackyard: how to test it**

App: [[LIVE URL]]/stackyard (desktop browser recommended; it also works on a phone)
AI access code: [[JUDGE CODE]]

**In one minute, no AI needed**

1. Open the app. Pip offers a two-minute walk around the screen; "Show me around" takes it, "Skip" doesn't.
2. Click the disc called Lantern Hunt. Press Start and steer with the arrow keys; catch the ghost five times.
3. Turn on Reveal scripts under the card and click the Start button: you read its script instead of running it.
4. Click Eject (top right) to go back to the desk.

**Change a script**

1. Open Night Kitchen and click Knock to go inside. Turn on Reveal scripts and click the window with the moon.
2. Press Edit script, change the words inside the quotes after `answer`, turn Reveal scripts off, and click the window
   again. The moon says your words.
3. Switch to Author (top right): every object is outlined, including the invisible ones over the picture. Click one to
   see its script on the right.

**Make a stack with the AI** (adults only, as the AI vendors require)

1. On the desk, click "Access code" at the bottom and enter the code above. This lifts the daily limits.
2. Write a request on the slate in the middle, for example "a times-table quiz for a 3rd grader that keeps score", tick
   the 18+ box, and press Enter.
3. A build takes about a minute. When it is done, a line says what Stackyard checked (cards opened, buttons pressed). Put
   the new disc in the drive to play it, and open any script to read what the AI wrote.
4. Pictures arrive a moment later, card by card. The stack works without them.

**Keep it**

Click Export (top right) to save the stack as one HTML file. Open that file with the network turned off: it still runs.

**For the MCP server** (optional, needs Node.js 20+)

```
git clone [[REPO URL]]
cd stackyard
npm install
npm run check:mcp        # drives the server with the official MCP client: 14 tools, end to end
npm run check:mcp-edges  # 42 hostile cases
```

To use it from Kiro, open the folder in Kiro: `.kiro/settings/mcp.json` already registers it.

If anything does not work, the app's own error messages say what happened in plain English. Everything except AI
generation works without the AI.
