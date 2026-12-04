# Demo video plan (under 3 minutes)

A self-contained brief. It can be handed to another AI tool (script, subtitles, editing help) as is.

## Rules the video must follow (Kiroween 2026, official rules)

- **Under 3 minutes.** Judges are not required to watch beyond 3:00. Aim for **2:40**.
- Must show the project **working on the device it was built for** (a phone-sized screen of the web apps; a real phone is best, a phone-width browser window is acceptable).
- Uploaded to **YouTube, public**. The link goes in the submission form.
- **No third-party trademarks or copyrighted music/material** unless we have permission. In practice:
  - No store logos or brand names. **Do not show the Lawson receipt photo.** Use a drawn sample receipt or skip receipt scanning.
  - Use only `example.com` links in the deal-link screen. No supermarket or shopping-site names.
  - Do not show AWS, browser or OS logos in close-up. Crop or blur if they appear.
  - Music: none, or a royalty-free track we have a license for. Voice-over or on-screen text is enough.
- All materials in **English**: voice-over and/or English subtitles. The app now has an English UI (use it for the recording).
- Judging criteria, equal weight (20% each): **Potential impact, Technological implementation (how well Kiro was used), Design, Innovation/idea, Presentation** (does the video show the project working end to end, and is it clear, creative and memorable).

## The one-sentence story

> **One skeleton, two apps.** The same code becomes a home inventory app or a disaster-preparedness app, just by swapping a config file. Kiro (specs, hooks, steering) built and guarded it.

## Honesty rules (do not break these in narration or text)

- Do **not** claim the receipt OCR reads real receipts accurately. It does not (it is poor on real photos). If it appears, call it "scan, then review and correct", and show a clean, simple sample image. Safest: leave OCR out of the video or give it 5 seconds.
- Do not say "secure" or "fully tested". Say what was done: "automated accessibility audit on 99 screens", "unit and API checks", "security gate on every commit".
- Offline mode: show it in a browser with the network switched off (that is real). Do not say "tested on a real phone".

## Timeline (target 2:40)

| Time | Scene | What is on screen | Narration (English) |
|---|---|---|---|
| 0:00 – 0:10 | **Hook** | Title card "HomeStock: one skeleton, two apps". The two app icons 🏠 and 🛡️ side by side. | "Keeping track of what you have at home, and what you would need in a disaster, is the same problem with two different goals." |
| 0:10 – 0:30 | **The Skeleton Crew idea** | Split screen: `apps/homestock/config.json` and `apps/homestock-disaster/config.json` (zoom on `features`, `categories`, Kiro lines). Then diagram `docs/images/02-config-driven.png`. | "We built one config-driven template. Each app is just a folder: categories, feature flags, alert rules, and the lines Kiro says. The shared code has no app-specific branches." |
| 0:30 – 1:05 | **HomeStock on a phone** | Phone-size screen. (1) Login screen: tap the **English / 日本語** switch. (2) Dashboard with Kiro's speech bubble ("Milk is about to expire!"). (3) Add an item with a price and an expiry date. (4) Monthly **Spending** summary vs last month. (5) **Deals** list (example.com links). | "HomeStock is for everyday life. Kiro warns you before food expires, tracks monthly spending, and keeps a shared list of favorite deal sites. The interface switches between English and Japanese." |
| 1:05 – 1:25 | **Purchase approval** | Account A: dashboard "approval" card, make a request for a ¥20,000 item with a reason. Switch to account B (second browser window): notification, open **Purchase approval**, approve with a comment. Show A receiving the result. Try to approve own request: refused. | "For a large purchase, a family member can ask the household to approve it. Nobody can approve their own request." |
| 1:25 – 1:50 | **Switch apps without logging in** | Tap **Switch** (top right) -> arrives in HomeStock Disaster already logged in. Show the different name, icon, colors, categories (Water, Food, Medicine, Hygiene). | "The same account works in both apps. One tap, no password, using a one-time code that is valid for 60 seconds. Households and stock stay separate per app." |
| 1:50 – 2:15 | **HomeStock Disaster** | (1) **Stock sufficiency**: set 4 people x 7 days, show percent and "days of supply" per category and overall, Kiro's advice. (2) **Go-bag checklist**: tick items, progress. (3) **Offline**: DevTools Network -> Offline, reload, the stock list still opens with the "offline, view only" banner. | "The disaster app calculates how many days your stock will last for your household size, tracks a go-bag checklist, and keeps working offline." |
| 2:15 – 2:35 | **Built and guarded with Kiro** | Quick cuts: `.kiro/specs/` (requirements, design, tasks), `.kiro/hooks/` list, a terminal where a hook **blocks** a command (record this live: run `podman compose down -v`, or try to commit a fake secret, and show the block message), `.kiro/steering/`. Overlay numbers as text: "7 specs", "11 hooks", "99 screens pass an automated accessibility audit", "100+ checks". | "We wrote a spec before each feature. Hooks stop dangerous actions: committing secrets, deleting the database volume. An accessibility audit found 60 of 99 screens failing contrast, and we fixed them all." |
| 2:35 – 2:50 | **Close** | Architecture diagram `docs/images/01-deployment.png` for 3 seconds, then end card: live URLs, GitHub URL. | "Two apps, one skeleton, live today. Try it at the links below, and see the code on GitHub." |

Total: 2:50 at most. Cut scene 4 (approval) first if the video runs long.

## Shot list and exact steps (for recording)

Record at **390 x 844** (phone) for the app scenes, **1280 x 720** for code and diagram scenes. Use the **English** UI. Set the theme to **dark**, or use the Kiro purple theme for the disaster app so the two apps look clearly different.

Live URLs:
- HomeStock: https://home.54-79-28-109.sslip.io
- HomeStock Disaster: https://bousai.54-79-28-109.sslip.io

Prepare before recording:
1. Create 2 accounts (A and B) on the home app. A creates a household. B joins with A's invite code. (Approval needs 2 people.)
2. As A, add 5 or 6 items with prices in more than one category. Make one expire within 2 days and one low in quantity, so Kiro's bubble and the Alerts show something. Add one purchase from last month if possible (use `scripts/seed-dev.mjs` against a local copy, not the public server) so the "vs last month" line has a comparison.
3. Add 2 deal links using `https://example.com/...`.
4. Switch to the disaster app as A. Create a household there. Add water, food and hygiene items. Set 4 people and 7 days.
5. Open each screen once while online (needed for the offline demo).

Do not record: the real-receipt OCR result, any real personal data, `.env.prod`, or the terminal that shows secrets.

## On-screen text and captions (English subtitles)

Burn in short captions even if there is voice-over. Keep each under 12 words. Examples:
- "One config file = one app"
- "Same account, two apps"
- "Kiro warns you before food expires"
- "Works offline (view only)"
- "Specs first. Hooks guard the build."

If subtitles are uploaded as a file (SRT), use the narration column above, split into lines of at most 42 characters.

## Visual style

- Keep the app's own look: dark theme, the ghost mascot (Kiro), orange or purple accents. The Halloween spiderweb corners appear on the login and 404 screens, a good opening shot.
- Make the contrast between the two apps obvious: 🏠 orange (home) and 🛡️ purple (disaster).
- Smooth, minimal zooms. No flashing. Hold each key screen for at least 2 seconds.

## Facts you may use (all verified in the repository or the live server)

- Two apps from one codebase. `apps/homestock/` and `apps/homestock-disaster/`, each with `config.json`, `seed.json`, `compose.yml`.
- Shared account across both apps (the `users` table), separate households per app (`households.app_id`).
- App switch: one-time code, 256-bit, stored as a hash, 60 seconds, single use, carried in the URL fragment.
- Home only: monthly spending summary, deal-site manager. Disaster only: stock sufficiency (people x days), go-bag checklist, offline view (PWA).
- Both: purchase approval (cannot approve your own), QR join, receipt scan with review and learning, real-time family sync, three themes, English and Japanese UI.
- Kiro: 7 specs, 11 hooks, a steering document. Hooks block secrets, dangerous SQL, `npm audit` high findings, and `down -v` on the development database.
- Checks: 99 screens pass an automated accessibility audit (axe-core, WCAG 2.1 AA) in three themes; layout checked at four screen widths; no known dependency vulnerabilities (`npm audit`).
- Public server: AWS Lightsail, one instance, HTTPS.

## Facts you must NOT say

- That OCR is accurate on real receipts.
- That QR camera scan and offline mode were tested on a real phone (they were not).
- That the system was penetration tested (it was not).
- Any claim about MCP, custom agents, property-based testing or Kiro powers unless the owner confirms (see `docs/en/DEVPOST_DRAFT.md`).

## Prompt to give another AI tool

> Write a 2:40 voice-over script and English subtitles (SRT) for a hackathon demo video of "HomeStock", a config-driven template that produces two web apps (a home inventory app and a disaster-preparedness app). Follow the timeline in the plan below. Plain, calm, confident English; short sentences; no hype words. Do not make claims listed under "Facts you must NOT say". Output: (1) the narration per scene with approximate seconds, (2) an SRT file, (3) a list of on-screen captions. Total length must stay under 2:50. [paste the Timeline table here]
