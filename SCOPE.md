# Scenery — scope

**Scenery** is a local, single-user board for laying out screenplay scenes
as index cards: a freeform **scratch area** for loose ideas, and an ordered
**timeline** that is the story. Every change is kept in the browser as you
go and, in Chrome or Edge, autosaves to a file you choose (unless you switch
that off).

(Named 2026-12-12. It started out as "Scene Cards"; since 2026-12-13 the
file format carries the new name too. The project lives in `~/mine/scenery`.)

Status (2026-12-12): all seven build steps done: the board, cards,
dragging, copy and paste, saving to files, printing a beat sheet and
polish. Ready to host on Cloudflare Pages, installable and usable offline
(see "Hosting"). Some things still need a check by hand in real Chrome
(see "Still to check by hand").

2026-12-13: works in other browsers too (Firefox, Safari): there, boards
are kept in the browser rather than in a file on disk; see "In browsers
that can't save into files". Then, the same day: every board is kept in the
browser in Chrome too, so nothing is lost on closing the tab; a new board
gets its file the first time you save it (Ctrl+S), and Auto save keeps that
file up to date. See "Files".

## Decisions

| Area | Decision |
|---|---|
| Form | A website on Cloudflare Pages, installable as an app in Chrome and usable offline. Still one self-contained page, which also opens straight from disk |
| Browser | Every board is kept in the browser's storage on your computer as you go. Chrome (or Edge) also autosaves it straight into its file on disk. Firefox and Safari can't write into files, so there Open board… brings a file in and Ctrl+S downloads a copy |
| Users | Just you, one Windows PC, mouse and keyboard |
| Layout | Timeline on top, scratch area below, draggable divider between |
| Timeline | Wrapping rows (whole story visible at once), cards numbered 1..N |
| Structure | Named dividers ("ACT II", "Midpoint") placed and moved like cards |
| Scratch area | Infinite canvas, pan + Ctrl+wheel zoom, cards anywhere |
| Card content | Heading (slugline or short title) + summary. Nothing else |
| Editing | Inline: click the text on the card and type |
| Organising | Colour per card from a fixed palette; no named legend |
| Delete | Card is removed; Ctrl+Z / Ctrl+Y undo and redo. No bin |
| Saving | Always kept in the browser. Chrome: Ctrl+S saves to the board's file (the first time, choose it); Auto save writes it live (a switch turns it off); Save As makes a copy; Revert to saved |
| Versions | Your own Save As copies (draft1, draft2...). No in-app snapshots |
| Export | None. Print a beat sheet (Fountain export and index cards were tried, then dropped) |
| Import | None; you start fresh |
| Look | Dark theme |

## How it behaves

### Screen
- Top: **timeline**. Cards wrap onto new rows like words in a paragraph.
  Sections (act breaks) sit between cards as a labelled break and start a
  new row. Its header is just the word "Timeline" and an **Add Section**
  button; the scratch area's is just "Scratch". No undo/redo buttons: use
  Ctrl+Z / Ctrl+Y.
- Bottom: **scratch area**, an endless dark canvas. Middle-drag anywhere
  (even starting on a card) to move around, wheel to scroll, Ctrl+wheel to
  zoom around the cursor (20%–200%), a button or Ctrl+0 to fit everything
  in view. Left-drag on empty space draws a selection box.
- Empty areas say what to do: an empty timeline says to double-click or
  drag cards up; an empty scratch area says to double-click.
- The **?** button in the top bar (or the ? key) lists every mouse action
  and shortcut. The browser tab shows the board's name and a card icon.
- If something unexpected goes wrong inside the app, a banner says so
  rather than failing silently; saving carries on.
- A divider bar between them sets how much room each gets; the split is
  remembered in the file.

### Cards
- Fixed size, like a real index card. Face shows the heading (bold, up to
  two lines, scene number in front of it in the timeline) and the summary
  (clipped to a few lines). While editing, the card grows to show all of it.
- Create: double-click empty space. In scratch the card appears centred
  there; in the timeline the scene goes in where you double-clicked (the
  same spot a drop there would choose: between two scenes, or after the
  last). You're typing the heading straight away; the empty boxes just say
  "Heading" and "Summary". A new card left completely empty is
  dropped when you finish, with nothing to undo.
- Edit: click selects a card; click its text again (or double-click, or
  press Enter) to edit in place, caret where you clicked. Enter in the
  heading moves to the summary; Esc, Ctrl+Enter or clicking elsewhere
  finishes. The editing card grows over its neighbours, not pushing them.
- Selection toolbar (top bar, appears when something is selected): colour
  swatches (8 colours + none), **Duplicate** (Ctrl+D), **Delete**.
  Duplicates land right after the original in the timeline, or 24px down
  and right in the scratch area, and become the selection.
- Copy, cut and paste: Ctrl+C / Ctrl+X / Ctrl+V on the selected cards and
  act breaks, through the normal clipboard. Pasted copies become the
  selection, as one undo step. Where a paste goes:
  1. pointer over the scratch area: there, centred on the pointer;
  2. else something in the timeline selected: right after it (so pasting
     again carries on after the last copy);
  3. else pointer over the timeline: at its end;
  4. else copies of scratch cards land just beside the originals, anything
     else at the end of the timeline.
  Act breaks only go into the timeline. A paste never lands exactly on top
  of a card already there. Copies can be pasted into another board (colour
  and layout come along), and into other programs as plain text: a
  paragraph per card (heading line, then summary), act breaks as
  `# Act II`. Plain text pasted onto a board becomes cards the same way.
  While typing in a card, these keys work on the text as usual.
- Colour: pick from 8 swatches; the colour shows wherever the card is.
- A card lives in exactly one place: the scratch area or the timeline.
  Dragging moves it, never copies it.
- Timeline cards get scene numbers 1..N, counted straight through the acts.
  Scratch cards are unnumbered.

### Moving things
- Press on a card and move a few pixels to drag it. A preview follows the
  pointer and the original disappears from its old spot (no faded copy left
  behind). In the timeline its spot stays open until the drop, so the other
  cards don't shift under the pointer; nothing changes until you let
  go, and the drop is one undo step. Esc cancels; letting go anywhere but
  the timeline or scratch area does nothing.
- Drag within scratch: card goes where you drop it, in front of the others.
- Drag within the timeline: a bright marker shows where it will land; the
  rest reflow and renumber.
- Drag scratch → timeline to commit a scene; timeline → scratch to pull one
  back out (it loses its number and lands where you drop it).
- Hold the pointer near the timeline's top or bottom edge for a moment to
  scroll it while dragging. Just passing through doesn't scroll.
- Select several (Shift-click; drag a box on empty space in either area,
  which replaces the selection, or Shift+drag one, which adds to it; or Ctrl+A
  for everything in the area under the pointer) and move them together.
  Into the timeline they go as one block: timeline cards in story order, then scratch cards top to
  bottom. Into the scratch area, scratch cards keep their arrangement and
  timeline cards fan out from the one you grabbed.
- Sections live only in the timeline. **Add Section** in the timeline
  header adds one before the selected scene (else at the end), named
  "New section" and ready to retype. Select it like a card; click its label
  again or double-click to rename; drag to move (within the timeline only);
  Delete to remove.
- A box in the timeline selects the scenes it touches, and a section only
  if it touches the section's name (so a box from one row of scenes to the
  next doesn't pick up the section between them). Holding the pointer past
  the timeline's top or bottom edge scrolls it, and the box keeps growing.
  The box can't start on a card, a section's row or the header; a press on
  the timeline's scrollbar scrolls as usual.
- Clicking empty space or pressing Esc clears the selection.

### Undo
- Every change (create, edit, move, colour, delete) can be undone and redone
  with Ctrl+Z / Ctrl+Y (or Ctrl+Shift+Z) for the whole
  session, up to 500 steps. Undo history is not saved in the file.
- Everything typed in one go into a card or act break is one undo step.
  While typing, Ctrl+Z undoes letters inside the text box instead.

### Files
- Every board is kept in the browser's own storage on your computer
  (IndexedDB), a moment (0.8 s) after each change, in every browser, along
  with where you'd scrolled and zoomed. Closing the tab doesn't lose work,
  so it doesn't ask (unless the last change was under a second ago, or the
  browser couldn't keep it; see below).
- On start: **New board**, **Open board…**, and below them **Your boards**:
  every board kept in this browser in one list, each shown by its title
  with its file's name underneath (**No file yet** if it has none; **In this
  browser** where the browser can't write files), and when it was last
  changed. Only the file's name: a web page isn't told which folder a file
  is in, so a full path can't be shown here or in the top bar. The last
  one opened is at the top, picked out and labelled **Last opened**; the
  rest follow, most recently changed first. (If that board has since been
  removed, none is picked out.) Click one to open it. An **×** takes a board off the list.
  That asks first: a board with a file only leaves the list (the file stays
  where it is); one without is gone for good. No hints and no sample board
  (both removed after a first look). (Until 2026-12-13 the last board had a
  separate **Reopen** button above the buttons and the rest were listed as
  "Also in this browser"; merged into one list as that read as two kinds of
  board. A file remembered by a version from before boards were kept in the
  browser is no longer offered: it's in the old format.)
- **New board** starts "Untitled" (or "Untitled 2"...) straight away, with
  its title ready to retype; no dialog. It has no file until you first save
  it.
- The top bar shows the board's file name (**No file yet** before it has
  one) and an **Auto save** switch. A dot after the name means there are
  changes the file doesn't have that won't get there by themselves (no file
  yet, or Auto save off); scrolling and zooming alone don't count. There's
  no "Saving…" / "Saved" text (removed after a first look: it nudged the
  rest of the top bar every time it changed). If saving has stopped (see
  below), the dot shows in red.
- **Save** (Ctrl+S): the first time, Chrome's Save dialog names the file
  (it suggests the board's title), which becomes the board's file; after
  that, it writes to that file at once.
- **Auto save** on (to begin with): every change is written to the file
  0.8 s after you stop. Off: changes wait for Ctrl+S, with the dot; they're
  still kept in the browser, so leaving doesn't ask, and opening the board
  again brings them back. Turning it back on saves them. Greyed out until the board has a
  file. Remembered in this browser.
- **Save As…** (Ctrl+Shift+S) writes a copy to a new file and carries on in
  it, like Word. The old file stays as it was. Saving over another board's
  file takes that file from it: that board is then only kept in the browser.
- **Revert to saved** goes back to what's in the file, dropping changes
  that are only in the browser (Ctrl+Z gets them back). Greyed out when
  there's nothing to revert.
- **Open board…** (Ctrl+O): the chosen file becomes the board's file.
  Opening a file that's already in the list opens that board.
- The **File** menu: New board, Open board…, Save, Save As…, Revert to
  saved, Export… (Ctrl+P).
- Clicking the app's name, **Scenery**, at the top left closes the board
  and goes back to the start screen, saving what's waiting first.
- Click the board's title in the top bar to rename it (undoable).
- Opening a board from the list opens the copy kept in the browser. For a
  board with a file, Chrome asks once for permission to edit the file (Auto
  save can't ask by itself); clicking the board in the list is what asks,
  so it costs no extra click. If
  permission is refused, the board opens anyway, with a banner and **Allow
  saving** (Ctrl+S asks again too).
- If the file changed on disk since the app last saved it (another program,
  or an edit while the page was closed):
  - with nothing here waiting for the file, coming back to the page, or
    reopening, just loads the file's version (Ctrl+Z gets the previous one
    back);
  - with changes here the file doesn't have, saving to the file stops and a
    banner asks: **Load the file's version** (Ctrl+Z gets yours back) or
    **Keep mine, overwrite the file**. The browser keeps your changes
    meanwhile.
- The same board open in two tabs: a change in one is picked up on coming
  back to the other. With changes in both, the second to save gets a
  banner, **Load the other tab's version** (Ctrl+Z gets yours back) or
  **Keep mine**, and keeps nothing more until you choose. A board removed
  from the list in another tab: **Keep it in this browser** puts it back.
- If saving to the file fails, saving to it stops (the browser keeps
  everything) and a banner says why, with a way out: **Allow saving** if
  Chrome withdrew permission, **Try again** for other errors, **Save As…**
  if the file was moved or deleted.
- If the browser can't keep the board (its storage is full, say), a banner
  says so, with **Try again**; then leaving the board or closing the tab
  asks first, since changes would be lost.
- Opening a file that isn't a board says so and changes nothing. An empty
  file opens as an empty board; small inconsistencies in a file are
  repaired on opening without losing any card.
- The first New or Open asks the browser to keep the boards even if the
  disk runs low (Firefox asks you once; others decide by themselves).
- Format: readable JSON in a `.scenery` file, e.g. `heist.scenery`.

### In browsers that can't save into files

Firefox and Safari (and Brave, which turns it off) can't write into a file
on disk. Boards are kept in the browser all the same and everything above
works, except what needs a file:

- The start screen says so in one line under the buttons.
- The top bar shows **In this browser** where the file name would be.
  **Auto save** is shown off and greyed out; its tooltip says the browser
  can't write into files, so the board is kept in the browser.
- **Ctrl+S** (File → **Download a copy**) saves the board as it is now as
  `Title.scenery`, the browser's usual way: into Downloads, a new file
  each time ("(1)" is added if the name is taken). It clears the dot. The
  board carries on in the browser. That's the way to back up, version, or
  move a board to Chrome.
- No Save As or Revert to saved.
- **Open board…** shows the browser's Open dialog and keeps a *copy* of the
  file in the browser; the file itself isn't changed afterwards. Opening
  the same file again unchanged opens the copy already kept.
- When a board can't be kept (removed in another tab, storage full), the
  banner offers **Download a copy** too.

### Export (print)
- **Export** (Ctrl+P, or File → Export…) goes straight to
  the browser's print dialog (Chrome's described here), where you can print or choose "Save as PDF" (with its preview), showing the **beat sheet**:
  the title, date and scene count, then each section with its numbered
  scenes: colour dot, heading in bold, summary after it. Only the timeline
  prints, not the scratch area. 12 scenes fit easily on one page; a long
  story runs on, with margins on every page.
- With no scenes in the timeline it says there's nothing to print.
  Printing from Chrome's own menu prints the beat sheet too.
- Chrome's headers and footers (date, file path) are left off: the page
  sets its own margins.
- Removed after a first look (2026-12-12): the Fountain outline export and
  the cut-out index-card layout (and with it the little Print dialog).

### Keyboard
| Keys | Action |
|---|---|
| Ctrl+Z / Ctrl+Y | Undo / redo |
| Delete | Delete selected cards or divider |
| Ctrl+D | Duplicate selected |
| Ctrl+A | Select all in the area under the pointer (timeline or scratch; elsewhere, everything) |
| Ctrl+C / Ctrl+X / Ctrl+V | Copy / cut / paste cards and act breaks |
| Enter | Edit the selected card or act break |
| Esc | Stop editing / clear selection / cancel a drag |
| Ctrl+S | Save to the board's file (the first time, choose the file). In Firefox and Safari: download a copy |
| Ctrl+O | Open board |
| Ctrl+Shift+S | Save As (Chrome and Edge) |
| Ctrl+P | Print the beat sheet |
| Ctrl+0 | Fit scratch area to view |
| ? | Mouse and keyboard help |

## File format (sketch)

A board file is `Title.scenery`, marked `"format": "scenery"`; the file
dialogs show only `.scenery` files. Files from before the rename
(`.scenes.json`, marked "scene-cards") aren't opened any more: dropped
2026-12-13, when the only one was converted by hand. Boards kept in the
browser from back then still carry the old marker, so those are read as
before and get the new one when next kept. What the browser stores keeps
the old name on purpose: its database (renaming it would lose every board
kept there), the Auto save setting and the folder the file dialogs
remember.

```json
{
  "format": "scenery",
  "version": 1,
  "title": "Heist",
  "cards": {
    "c1": { "heading": "INT. DINER - NIGHT", "summary": "Maya meets the fixer.", "color": "amber" },
    "c2": { "heading": "Rooftop idea", "summary": "", "color": null }
  },
  "timeline": [
    { "type": "divider", "id": "d1", "label": "ACT I" },
    { "type": "card", "id": "c1" }
  ],
  "scratch": { "c2": { "x": 140, "y": 320 } },
  "view": { "split": 0.45, "pan": { "x": 0, "y": 0 }, "zoom": 1 }
}
```

## Out of scope for v1

Collaboration or sync; phone, tablet or touch; notes, characters or
other metadata on cards; regions, stacks or arrows in scratch; named colour
legend; parallel storyline lanes; in-app snapshots; a deleted-cards bin;
importing script files (pasting plain text does make cards, a paragraph
each); exporting to Fountain, Markdown or images; printing index cards.

## Build plan

1. ~~**Spike: files from a double-clicked page.**~~ Done 2026-12-12, passed;
   see "File-saving test". No local server needed.
2. ~~**Shell:**~~ Done 2026-12-12: dark theme, timeline/scratch split with
   divider, scratch pan/zoom, wrapping timeline, on a made-up sample board.
3. ~~**Cards:**~~ Done 2026-12-12: create, inline edit, colour, delete,
   duplicate, undo/redo; act breaks added, renamed and deleted the same way.
4. ~~**Drag:**~~ Done 2026-12-12: within scratch, reorder in timeline,
   scratch ↔ timeline, act breaks, multi-select drag, Shift+drag box select.
5. ~~**Files:**~~ Done 2026-12-12: start screen, new / open / reopen /
   autosave / Save As / close, save indicator, outside-change and error
   banners, renaming the board. Also copy, cut and paste (asked for
   along the way).
6. ~~**Export:**~~ Done 2026-12-12: Fountain outline, print dialog, index
   cards and beat sheet. Later cut back to the beat sheet alone (asked for).
7. ~~**Polish:**~~ Done 2026-12-12: middle-drag pans and left-drag
   box-selects in the scratch area (asked for), Ctrl+A, mouse and keyboard
   help sheet, empty-area hints, board name and icon in the browser tab, a
   message on unexpected errors. Then, after a first look: plain "Timeline"
   and "Scratch" headers, no scene count, no "+ Scene" button or "+ New
   scene" tile (double-click the timeline instead), "+ Act break" renamed
   **Add Section**, undo/redo buttons gone, no faded copy left behind when
   dragging (scratch or timeline), placeholders cut to "Heading" and "Summary",
   box select in the timeline too.

## Still to check by hand

The automated tests can't reach these, because they belong to Chrome
itself rather than the page:

- Chrome lets the app have these shortcuts instead of doing its own thing:
  Ctrl+S (not "Save page"), Ctrl+O (not "Open file"), Ctrl+P (the beat sheet,
  not the screen as it looks), Ctrl+0 (not "reset page zoom"), Ctrl+D (not
  "bookmark").
- Real file dialogs: New board, Ctrl+S to name its file, then close the
  tab, open the page again and open it from the top of the list (expect one
  permission click). After
  Open board…, does the first edit ask for permission again? (Works either
  way.)
- The beat sheet on your own printer and paper.
- On the real website: Install works, the app opens offline, and the
  permission prompts behave as described under "Hosting".
- Middle-drag with your mouse moves the scratch area, without Windows'
  middle-click scrolling taking over.
- In Firefox (not tested yet: the tests run in Chrome with its file access
  taken away, and a check by machine ran in WebKit, Safari's engine, not
  Safari itself): New board, Open board…, Ctrl+S downloading a copy,
  opening it from the list after closing Firefox; the shortcuts above, and Ctrl+Shift+S
  (Firefox's own screenshot key; it downloads a copy too); Ctrl+wheel zooms
  the scratch area, not the page; the
  beat sheet without Firefox's own headers and footers; one prompt about
  keeping data, on the first New board.
- In Safari, the same. Safari clears a website's stored data after seven
  days of using Safari without visiting it; adding Scenery to the Dock (File →
  Add to Dock) exempts it.

## File-saving test (2026-12-12)

`spike/fs-spike.html`, opened by double-click in Chrome 158, plus a headless
test of the page's own logic (14/14 passed).

| Check, in real Chrome from disk | Result |
|---|---|
| Page can use the file pickers and IndexedDB | Yes |
| New board creates the file | Yes |
| Typing autosaves; read-back matches | Yes |
| File remembered across a reload; Reopen works | Yes, after one permission click |
| Notepad edit detected; autosave pauses instead of overwriting | Yes |
| "Overwrite with mine" after that | Yes |
| Save As dialog and write | Yes |
| Open board…, then edit: is an extra permission click needed? | Not tested; handled either way |
| "Allow on every visit" offered for a page from disk | Not known |

Chrome's private in-browser file system is blocked for pages opened from
disk. The app doesn't use it.

## Hosting (Cloudflare Pages)

The site is static: `dist/` after `npm run build`. Nothing runs on a server
and nothing about your boards is ever sent anywhere: they're kept in your
browser's own storage on your computer and, in Chrome, saved as files on
your disk. The website only delivers the app.

What's in it:
- `index.html`: the app, with its own Content Security Policy written in
  at build time. Only the app's own code may run (by its hash), and the
  page can't send anything to another site.
- `manifest.webmanifest` and the icons: Chrome can install it as an app
  (its own window, Start menu and taskbar).
- `sw.js`: once visited, it opens with no network. It always fetches the
  latest version first when online, so updates aren't held back.
- `_headers`: extra security headers Cloudflare Pages sends (no framing
  by other sites, no sniffing, no referrer, unused browser features off).
- `.node-version` (24) tells Cloudflare's build which Node to use. The
  lockfile already includes the Linux builds of the native build tools.

### First deploy
1. Put the repository on GitHub (private is fine): create an empty
   repository named `scenery` on github.com, then
   `git remote add origin https://github.com/<you>/scenery.git` and
   `git push -u origin main`.
2. In the Cloudflare dashboard: Workers & Pages → Create → Pages →
   connect to Git, and pick the repository.
3. Build settings: framework preset **None**, build command
   `npm run build`, build output directory `dist`.
4. Save and deploy. The site appears at `https://<project>.pages.dev`; a
   custom domain can be added later.

Without GitHub: `npx wrangler pages deploy dist --project-name scenery`
uploads the built folder directly (it asks you to log in to Cloudflare).

### After that
- Every push to `main` rebuilds and publishes the site. Other branches get
  their own preview addresses.
- Open the site in Chrome and choose **Install** (the icon at the right of
  the address bar) to get Scenery as an app.
- The website is a new address to the browser, so the boards kept for the
  page opened from disk aren't on its list: use Open board… once for each
  board file. Chrome may offer **Allow on every visit**, which saves the
  permission click from then on.
- The address is public, but there's nothing behind it except the app
  itself. (Cloudflare Access can put a login in front if you ever want.)

## Working on it

| Command | Does |
|---|---|
| `npm run dev` | Live-reloading dev server while changing code |
| `npm run build` | Type-checks, then writes the site to `dist/`: `index.html` (the whole app, which also opens from disk) plus the install, offline and header files from `public/` |
| `npm test` | Unit tests (`src/**/*.test.ts`) |
| `npm run e2e` | Builds, then drives the built file in your installed Chrome (`e2e/`) |

The browser tests can't click Chrome's real file dialogs, so they serve
the built file on `http://localhost:4179` and swap the dialogs for files in
Chrome's private in-browser file system (`e2e/fakeFiles.ts`). Everything
after the dialog (writes, timestamps, remembering the file across a reload)
is Chrome's real code. Most tests start by writing a made-up board
(`src/sample.ts`, test data only; the app doesn't include it) to such a
file and opening it with Open board….

`e2e/browser.spec.ts` covers browsers that can't write into files: it takes
Chrome's file access away before the app starts, which is how Firefox and
Safari look to the app, and uses Chrome's real file chooser and downloads.
`fakeFiles.ts` can also make the browser's storage refuse changes, as when
it's full. The unit tests (`src/files.test.ts`) run the same logic against
stand-in files and an in-memory stand-in for that storage.

Tech: Vite + TypeScript + Preact (small, React-style components), with a
hand-written pointer-based drag system (one system for scratch, timeline and
cross-area drags, which off-the-shelf drag libraries handle poorly together
with pan/zoom). Built into a single `index.html` page; the rest of the site
(`public/`) is the install manifest, icons, offline worker and headers file.
Redraw the icons with `node scripts/make-icons.mjs`.
