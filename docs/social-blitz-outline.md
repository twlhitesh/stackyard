# Social Blitz post: material and checklist

This is not the post. The Kiro team picks five winners (a 3-month Kiro Pro+ subscription each) and judges the quality of
the post, its insights about Kiro, original thoughts versus AI writing, and the image or video. So the words have to be
yours. The Official Rules win if anything here differs.

## What the rules ask for

- [ ] The post begins with `#KiroweenHackathon26`: those are its first characters.
- [ ] It shares your favorite thing about Kiro and how it changed the way you approach development.
- [ ] Posted on any public social platform during the submission period (before Dec 4, 2026, 2:00 PM PT).
- [ ] The post URL is in the Devpost form, and the profile matches your submission details (same name or handle as on
      Devpost and GitHub).
- [ ] A good image or a short clip of your own: no other company's logo, music or footage. No access code, key or
      address-bar secrets in frame.

## One favourite thing, with the moment that proves it

Pick one. A single specific moment beats a list of features. Each of these is true and checkable; choose the one you
felt.

1. **Kiro tested its own work.** It drove a real browser (Playwright MCP) through the app and found a scoring bug in a
   game it had just written, a hotspot nobody could find, and a layout that broke at one window size. Reading the code
   hadn't shown any of them. (`docs/build-log.md`, Nov 11)
2. **Specs made the AI's terms a product rule.** Writing requirements first surfaced that the AI vendors require adult
   users, before any code existed. It became "the AI is for adults; exported stacks contain none".
   (`.kiro/steering/product.md`)
3. **An agent that uses your product.** Stackyard is an MCP server, and Kiro built a quiz with it, checked it, pressed its
   buttons and exported it. Then 42 hostile cases tried to break the server. (`scripts/check-mcp-edges.mjs`)
4. **Steering as memory.** The rules that must never break lived in steering, so every session started from the same
   ones, including nine parallel tracks. (`.kiro/steering/tech.md`)

## How it changed how you build (answer in a sentence or two)

- What did you do differently from before? For example: measure the AI with 12 fixed requests before changing a single
  prompt, instead of trying things and hoping. The first run overturned a setting you had chosen for speed.
- [[Your own: what you'd now never skip.]]

## One honest detail

It's what makes a post read as yours. Real candidates: a hook that failed in every track because of `c:\` versus `C:\`;
tests of yours that passed for the wrong reason; the welcome guide that covered the thing it pointed at.

## The image or clip

- 8 to 15 seconds of the product working: type a request, the build, the card, a script, one word changed, it still runs.
- Or a split screen: Kiro calling `validate_stack` on one side, the stack on the other.
- Keep it silent or use only sound you made. Test that it plays on the platform, with sound off.

## Length and shape

A short post that opens with the hashtag, says the one thing, shows the one moment, links the project. Under 600
characters if it is for X; a little longer on LinkedIn. Avoid hashtag stacks, "excited to share", and a closing
question to the reader.

## Before you post

- [ ] Starts with `#KiroweenHackathon26`.
- [ ] Every claim is one you can show; the numbers are from a command you ran this week.
- [ ] Your profile name matches Devpost.
- [ ] Link to the repository or the live app.
- [ ] The URL of the post is saved for the Devpost form.
