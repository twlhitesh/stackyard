# Kiroween 2026: hackathon context

Sources: the Official Rules (copy provided by the builder on Nov 7, 2026) and https://kiroween.devpost.com/. The rules are paraphrased here; if anything conflicts, the Official Rules win.

## The builder
- Solo entrant, 4th-year CSE student, working full time on this until the deadline. Treat them as a capable engineer: direct answers, real trade-offs, no hand-holding.
- Works mainly in Kiro IDE with spec-driven development, on Windows with PowerShell.
- Wants playful surprises that judges won't expect, as long as each one serves the product.
- Researches like a detective: verify facts against sources, cite them, and say when something is unverified.

## Entry
- Category: Resurrection. Project: Stackyard (see product.md).
- Prize targets: Best Resurrection or a top-3 overall place; Best Student Project: Resurrection; Best Demo; Bonus Blog Prize; Social Blitz Prize. Best Startup Project is undecided.
- A project can win one Overall prize OR one Category prize, plus any number of Bonus prizes.
- Multiple submissions are allowed only if each is unique and substantially different from the entrant's others.

## Dates (Pacific Time)
- Submission period: Oct 30, 2026, 9:00 AM to Dec 4, 2026, 2:00 PM. No extensions, no late entries.
- Judging period: Dec 16, 2026, 1:00 PM to Jan 29, 2027, 1:00 PM. Winners announced around Feb 3, 2027.
- Kiro credits (4,000, one time): request by Dec 1, 12:00 PM; redeem by Dec 4; redeemed credits expire Dec 31, 2026, 11:59 PM. Review takes up to 48 business hours.

## Project rules that shape the build
- The project must be newly built during the submission period. Frameworks, libraries and starter templates are allowed, but any other pre-existing code or work must be disclosed.
- It must install and run consistently and work exactly as shown in the video and description. Never demo a feature that doesn't work.
- Judges must be able to use it free of charge and without restriction until the judging period ends. Test credentials go in the private Devpost form field.
- Judges may skip testing and score from the description, images and video alone, so the video and description carry the most weight.
- Judging may use expert panels, peer review, automated AI-driven analysis, or a mix. Keep the repo, README and /.kiro folder easy for a person or an AI reviewer to follow.
- Third-party APIs and data must be used within their terms. Gemini API terms require paid services for users in the EEA, Switzerland and the UK.
- The submission must be original, not infringe anyone's IP, and comply with the licenses of any open source it uses.
- Insufficient use of Kiro can lead to disqualification. All materials must be in English.
- Before any prize is paid, the winner's identity, qualifications and role in building the project are verified.

## Judging
Stage 1 is pass/fail: the project fits the category and uses Kiro. Stage 2 scores five criteria, 10 points each, equally weighted:
- Potential Impact: solves a real problem for a real audience; useful, intuitive and accessible; someone would actually use it.
- Technological Implementation: deep, skillful use of Kiro; a deliberate AI-development strategy; a variety of Kiro tools used to real effect; experimentation.
- Design: a complete, coherent, polished product experience, not a proof of concept.
- Innovation/Idea: a novel concept that differs from existing ones; unusual technologies or public resources (such as datasets) combined in a new way.
- Presentation: the video shows the project working end to end; the pitch states the problem, the audience and why it matters; easy to follow, creative and memorable.

## Submission checklist
- Public GitHub repo (not GitLab or Bitbucket) with all source, assets and setup instructions.
- An open source license file that GitHub detects and shows in the repo's About section.
- `/.kiro` at the repo root with specs, hooks and steering. Never add `.kiro` or any of its subfolders to `.gitignore`.
- URL to the working app.
- Text description of features and functionality.
- Demo video under 3 minutes, public on YouTube, showing the app on the device it was built for. No third-party trademarks, copyrighted music or other copyrighted material without permission.
- Category and bonus categories selected.
- Write-up on how Kiro was used: IDE/CLI/Web/Crew and how they differed, custom agents, hooks, specs compared with vibe coding, steering, MCP, property-based testing, Kiro powers.

## Bonus prizes
- Best Student Project: Resurrection ($1,500 and 1 year of Kiro Pro Max): highest-scoring Resurrection entry with student details (LinkedIn, student email, year and degree, school). Proof of enrollment may be requested; not providing it in time removes the entry from student consideration.
- Best Demo ($1,000): highest Presentation score among entries in the top 10% overall.
- Bonus Blog Prize (2,000 Kiro credits): goes to the 100 highest-scoring entries that link a public post about Kiro and the build, on a third-party platform, published during the submission period, saying it was written for Kiroween 2026.
- Social Blitz (3 months of Kiro Pro+, 5 winners): the post must begin with #KiroweenHackathon26 and share a favorite thing about Kiro and how it changed the builder's approach. The Kiro team judges original thoughts versus AI writing, insights and the quality of images or video. The social profile must match the submission details.
- Best Kiro Crew App ($1,000): judged by the Kiro team among the top 50 entries that link a separate GitHub repo for a Kiro Crew app built during the submission period. The GitHub account must match the main submission.
- Best Startup Project ($10,000): the entrant confirms they are a founder of the startup and gives a LinkedIn profile and startup website. The Sponsor decides eligibility at its discretion. The rules don't say whether the startup must exist before the hackathon; a written clarification request to Devpost is the way to find out.
- Best Ghost of Kiroween Past: not eligible.

## Working rules for this project
- Tie every feature to at least one judging criterion, and push back on work that scores nothing.
- Keep the 3-minute demo path working at all times.
- Collect evidence for the write-up while building: which Kiro feature did what, what a property-based test caught, what a hook automated. Record honestly when something failed or a hook never fired.
- The README maps each judging criterion to evidence in the repo (specs, hooks, steering, tests, live app, video).
- List notable libraries and any pre-existing work in the README to meet the disclosure rule.
- For the Social Blitz post and the blog, help the builder outline and fact-check, but the builder writes in their own voice.
- Product names, UI, assets and the video must not use Apple trademarks or assets (HyperCard or Macintosh as names, the Apple logo, Apple fonts, icons or the startup chime). Describing the history, such as "inspired by HyperCard", is fine.