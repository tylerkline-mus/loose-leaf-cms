# Loose Leaf CMS: project guide for Claude

Tyler's production desk for micro/Maker. Used mainly on a computer. Read this before changing anything, and keep it current.

**The rule for this app: if a status can be worked out from something that already exists, Tyler never types it in.**

## Pieces

- `index.html`: the whole app, vanilla JS, no build step. The look is Travel Hub's (white paper, thin Jost, hairlines, terracotta only for what's waiting).
- `apps-script/Code.gs`: bound to the release schedule Sheet, deployed as a web app. The app POSTs `{action, token, ...}` as text. Actions: `bootstrap`, `episode`, `tick`, `files`, `guest`. Script Properties: `TOKEN`, `GUEST_FOLDER_ID`. **Script changes need Tyler to redeploy** (SETUP.md); app-only changes go live on push.
- `sw.js`: opens offline. Bump `CACHE` when icons or the manifest change.
- This repo is public. Never commit the Sheet ID, passphrase, script URL, guest doc links or any schedule data.

## Rules the app must keep

- The script writes only Produced?, Scheduled? and YouTube? on Release Schedule, one cell per tick by Tyler, plus its own Guests tab. No code here adds, moves or rewrites an episode. Keep it that way: new episodes go in during a sitting with Tyler.
- `rowFor` finds an episode by number **and** date **and** code. If any differ, the tick is refused.
- Columns are found by header name.
- Small dating mistakes and incomplete weeks are left alone, not flagged.

## How things are worked out (`guests()`, `needs()`)

- Order on Home: unfinished episodes within `URGENT_DAYS` (7, Tyler's number), guest docs with cuts or titles to do, approved guests, open dates within `OPEN_DAYS` (90), guests with files missing.
- Episode finished = Produced and Scheduled. **YouTube is optional**: Tyler has mostly stopped, so it has its own page and never reaches Home.
- Guest steps: Files in (Drive) → Doc (link in Guests) → Cuts, Titles (his two ticks) → In the sheet → Produced → Scheduled. Being in the sheet implies every earlier step.
- Tyler produces and schedules one guest at a time, so a guest's page has the Produced and Scheduled ticks for every episode, in date order; rows stay put when ticked.
- Archive guests already have old episodes, so `Codes before` holds their highest old code number; anything above it (or under a new prefix) is the new batch. The script fills it in when it first sees the guest's folder.
- Files are recognised by name (`fileCheck`): `.srt` = full SRT; a document named just after the guest = old micro/Maker transcript; any other document = full transcript.
- A guest folder in Drive with no row in Guests gets one on the next load.
- Drive folders whose name doesn't start with a letter (Tyler's `*PROCESSED`) are for sorting, not guests: the app and the script skip them.
- Air dates are New York dates (`TZ`), wherever Tyler is.

## Guests tab

Guest, Code, Kind (`archive` | `new`), Doc, Cuts OK, Titles OK, Codes before, Notes, Updated. Claude fills **Doc** (and Notes) when it builds a guest doc. Cuts OK and Titles OK are Tyler's.

## Testing

Set `window.PREVIEW_URL` before the main script to load a JSON file shaped like `bootstrap` plus `folders`; nothing is saved. Keep such files out of the repo.

## Not in version one

music/Maker, Living Classical, the newsletter, Patreon. Likely next: the newsletter tool pulling in the week's five episodes.
