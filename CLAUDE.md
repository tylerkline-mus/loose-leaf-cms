# Loose Leaf CMS: project guide for Claude

Tyler's production desk for micro/Maker and Living Classical: one place to see where everything stands, so he doesn't carry it in his head. Used mainly on a computer. Read this before changing anything, and keep it current.

**The rule for this app: if a status can be worked out from something that already exists, Tyler never types it in.**

## Pieces

- `index.html`: the whole app, vanilla JS, no build step. The look is Travel Hub's (white paper, thin Jost, hairlines, terracotta only for what's waiting).
- `apps-script/Code.gs`: bound to the release schedule Sheet, deployed as a web app. The app POSTs `{action, token, ...}` as text. Actions: `bootstrap`, `episode`, `tick`, `files`, `guest`, `lc`, `lcTick`. Script Properties: `TOKEN`, `GUEST_FOLDER_ID`, `LC_SHEET_ID` (found by name on first use). **Script changes need Tyler to redeploy** (SETUP.md); app-only changes go live on push.
- Refreshing: on open, on coming back to the tab after 2 min, on reconnecting, and with the **Refresh** button (Tyler asked for a big one), which skips the script's 5-minute copy of Drive and Living Classical. No timer: he didn't want one.
- `sw.js`: opens offline. Bump `CACHE` when icons or the manifest change.
- This repo is public. Never commit the Sheet ID, passphrase, script URL, guest doc links or any schedule data.

## Rules the app must keep

- The script writes only Produced?, Scheduled? and YouTube? on Release Schedule, one cell per tick by Tyler, plus its own Guests and Living Classical tabs. **The Living Classical scheduler, scripts and rundown docs are read only**: never add code that writes to them. No code here adds, moves or rewrites an episode. Keep it that way: new episodes go in during a sitting with Tyler.
- `rowFor` finds an episode by number **and** date **and** code. If any differ, the tick is refused.
- Columns are found by header name.
- Small dating mistakes and incomplete weeks are left alone, not flagged.

## How things are worked out (`guests()`, `needs()`)

- Order on Home: unfinished episodes within `URGENT_DAYS` (7, Tyler's number), guest docs with cuts or titles to do, approved guests, open dates within `OPEN_DAYS` (90), guests with files missing.
- Episode finished = Produced and Scheduled. **YouTube is optional**: Tyler has mostly stopped, so it has its own page and never reaches Home.
- Guest steps: Files in (Drive) → Doc (link in Guests) → Cuts, Titles (his two ticks) → In the sheet → Produced → Scheduled. Being in the sheet implies every earlier step.
- micro/Maker episodes are always shown and copied as `### – Title` (`epName`, en dash), and dates always carry the year: Tyler pastes from here into the scheduler.
- Tyler produces and schedules one guest at a time, so a guest's page has the Produced and Scheduled ticks for every episode, in date order; rows stay put when ticked.
- Archive guests already have old episodes, so `Codes before` holds their highest old code number; anything above it (or under a new prefix) is the new batch. The script fills it in when it first sees the guest's folder.
- Files are recognised by name (`fileCheck`): `.srt` = full SRT; a document named just after the guest = old micro/Maker transcript; any other document = full transcript.
- A guest folder in Drive with no row in Guests gets one on the next load.
- Drive folders whose name doesn't start with a letter (Tyler's `*PROCESSED`) are for sorting, not guests: the app and the script skip them.
- Air dates are New York dates (`TZ`), wherever Tyler is.

## Living Classical

- The script's `lc` sends the monthly tabs, script list and rundown text as they are; **the app works out what they mean** (`readTab`, `readRundown`, `webpostGaps`, `livingClassical`), so most fixes need no redeploy.
- Tyler works a month at a time, so the board (`lcBoard`) groups by scheduler tab. An episode's week starts on Sunday.
- Steps: Programmed (both hours have pieces and are within 2 min of full) → Copy (two promos and a webpost in the month's rundown doc) → Script (a doc named `Ep054 …`) → **Recorded (its script is in `04 Script Archive`; Tyler confirmed)** → Produced, PRX, Mixcloud (his ticks). Patreon early access is an optional tick for now; he wants it to become routine.
- Urgent at 7 days before the Sunday it starts. The true last moment is late Saturday night.
- Station email: the month's highlights, written in the rundown doc; comes up 14 days before the month's first episode; one `Sent` tick per month.
- `webpostGaps` compares composers' surnames in the scheduler with the webpost and its playlist. Divider lines (`______`) in the rundown docs are dropped, and only playlist lines that name someone ("X by Y", "Y's X") are compared.
- Scheduler quirks: labels are in column A or B, titles may be followed by blank rows or carry the wrong number, the last block is a blank template. Go by `Episode Number`, never the title.
- Docs are read through the plain-text download so the script needs no permission to edit docs.
- Living Classical tab: Key (`LC-054` or `2027-01`), Produced, PRX, Mixcloud, Patreon, Highlights sent, Notes, Updated. A row with Key `Link: Name` and an address in Notes becomes a button on the Living Classical page.

## On a phone (680px and under)

- Home is `phoneHome`: a streamlined checklist Tyler asked for ("check boxes for tasks at a glance"). Living Classical first (Produced, PRX, Mixcloud), then micro/Maker (Produced, Scheduled), everything else folded away. Keep it that spare.
- A row finished during the visit stays put, dimmed (`kept`), until Refresh or reload.
- Connection has **Copy for my phone**: address and passphrase in one paste, which the first box splits.

## Guests tab

Guest, Code, Kind (`archive` | `new`), Doc, Cuts OK, Titles OK, Codes before, Notes, Updated. Claude fills **Doc** (and Notes) when it builds a guest doc. Cuts OK and Titles OK are Tyler's.

## Testing

Set `window.PREVIEW_URL` before the main script to load a JSON file shaped like `bootstrap` plus `folders`; nothing is saved. Keep such files out of the repo.

## Not in version one

music/Maker, the newsletter, Living Classical specials and new-station outreach. Likely next: the newsletter tool pulling in the week's five episodes.
