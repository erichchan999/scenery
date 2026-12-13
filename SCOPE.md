# Scenery — scope

**Scenery** is a local, single-user board for laying out screenplay scenes
as index cards: a freeform **scratch area** for loose ideas, and an ordered
**timeline** that is the story. Every change is kept in the browser as you
go and, in Chrome or Edge, autosaves to a file you choose (unless you switch
that off).

## Decisions

| Area | Decision |
|---|---|
| Form | A website on Cloudflare Pages, installable as an app in Chrome and usable offline. One self-contained page, which also opens straight from disk |
| Browser | Every board is kept in the browser's storage on your computer as you go. Chrome (or Edge) also autosaves it straight into its file on disk. Firefox and Safari can't write into files, so there Open board… brings a file in and Ctrl+S downloads a copy |
| Privacy | Boards never leave your computer; the website only delivers the app |
| Users | Just you, one Windows PC, mouse and keyboard |
| Layout | Timeline on top, scratch area below, draggable divider between |
| Timeline | Wrapping rows (whole story visible at once), cards numbered 1..N, Ctrl+wheel zoom |
| Structure | Named dividers ("ACT II", "Midpoint") placed and moved like cards |
| Scratch area | Infinite canvas, pan + Ctrl+wheel zoom, cards anywhere |
| Card content | One text, as many lines as you like: a slugline, a beat, a note. Nothing else |
| Editing | Inline: click the text on the card and type |
| Organising | Colour per card from a fixed palette; no named legend |
| Delete | Card is removed; Ctrl+Z / Ctrl+Y undo and redo. No bin |
| Saving | Always kept in the browser. Chrome: Ctrl+S saves to the board's file (the first time, choose it); Auto save writes it live (a switch turns it off); Save As makes a copy; Revert to saved |
| Versions | Your own Save As copies (draft1, draft2...). No in-app snapshots |
| Export | None. Print a beat sheet |
| Import | None; you start fresh |
| Look | Three themes: Dark (to begin with), Light, and Sketch (hand-drawn sticky notes). A choice for this browser, not saved with the board |

## How it behaves

### Screen
- Top: **timeline**. Cards wrap onto new rows like words in a paragraph.
  Sections (act breaks) sit between cards as a labelled break and start a
  new row. Its header is just the word "Timeline", its zoom buttons and an
  **Add Section** button; the scratch area's is just "Scratch". No undo/redo
  buttons: use Ctrl+Z / Ctrl+Y.
- The timeline zooms too, to see more of the story at once or read the
  cards bigger: Ctrl+wheel over it, or **−** / **+** in its header (20%–200%;
  the percentage between them goes back to 100%). The cards change size,
  lettering and all, and re-wrap to the width; section names and the gaps
  between cards stay as they are. Ctrl+wheel keeps the scene or section
  under the pointer where it is on screen; the buttons keep the top of the
  view where it is (so, scrolled to the top, they stay under the pointer).
  A selected card's ring stays as thick as ever. **Fit** (or Ctrl+0 with
  the pointer over the timeline) makes the cards just small enough for the
  whole story to show without scrolling, never past 100% (and no smaller
  than 20%; with no scenes yet, 100%). Remembered in the file, as the
  scratch area's zoom is.
- Bottom: **scratch area**, an endless canvas. Middle-drag anywhere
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
- Fixed size, like a real index card. Face shows the card's text, line
  breaks and all (scene number in front of it in the timeline), as many
  lines as fit (5 in the timeline, 6 in the scratch area), then "…". There
  is no separate heading: how to use the lines is up to you. While editing,
  the card grows to show all of it.
- Create: double-click empty space. In scratch the card appears centred
  there; in the timeline the scene goes in where you double-clicked (the
  same spot a drop there would choose: between two scenes, or after the
  last). You're typing straight away; the empty card just says "Write
  something". A card stays even if you write nothing on it (it shows
  "Untitled"); Ctrl+Z takes it away, even straight away, before anything
  is typed.
- Or **Tab**, as in Houdini's network editor: with the pointer over the
  timeline or the scratch area, a small menu opens right there: a search
  box and what can go there, nothing else. **Card** anywhere; **Section**
  (an act break) over the timeline only. Typing narrows the list (by name
  or another word for it: "scene" finds Card, "act" finds Section); arrows
  or Tab move through it, Enter or a click adds the thing where the pointer
  was: a card exactly as a double-click there would, a section at that
  spot in the timeline with its name ready to type (as Add Section does).
  Esc, pressing elsewhere or the wheel (the board would move under it)
  closes it.
  With the pointer anywhere else (over the File menu, or the timeline's
  header and its buttons, say), while typing,
  or going from button to button with the keyboard, Tab moves the focus as
  usual.
- Edit: click selects a card; click its text again (or double-click, or
  press Enter) to edit in place, caret where you clicked; the text doesn't
  move. Enter starts a new line; Esc, Ctrl+Enter or clicking elsewhere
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
  paragraph per card (its lines, without blank ones), act breaks as
  `# Act II`. Plain text pasted onto a board becomes cards the same way.
  While typing in a card, these keys work on the text as usual.
- Colour: pick from 8 swatches; the colour shows wherever the card is.
- A card lives in exactly one place: the scratch area or the timeline.
  Dragging moves it, never copies it.
- Timeline cards get scene numbers 1..N, counted straight through the acts.
  Scratch cards are unnumbered.

### Moving things
- Press on a card and move a few pixels to drag it. A preview follows the
  pointer and the original disappears from its old spot. In the timeline
  its spot stays open until the drop, so the other cards don't shift under
  the pointer; nothing changes until you let go, and the drop is one undo
  step. Esc cancels; letting go anywhere but the timeline or scratch area
  does nothing.
- Drag within scratch: card goes where you drop it, in front of the others.
- Drag within the timeline: a bright marker shows where it will land; the
  rest reflow and renumber.
- Drag scratch → timeline to commit a scene; timeline → scratch to pull one
  back out (it loses its number and lands where you drop it).
- Hold the pointer near the timeline's top or bottom edge for a moment to
  scroll it while dragging. Just passing through doesn't scroll.
- Select several (Shift-click; drag a box on empty space in either area,
  which replaces the selection, or Shift+drag one, which adds to it; or
  Ctrl+A for everything in the area under the pointer) and move them
  together. Into the timeline they go as one block: timeline cards in story
  order, then scratch cards top to bottom. Into the scratch area, scratch
  cards keep their arrangement and timeline cards fan out from the one you
  grabbed.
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
  with Ctrl+Z / Ctrl+Y (or Ctrl+Shift+Z) for the whole session, up to 500
  steps. Undo history is not saved in the file.
- Everything typed in one go into a card or act break is one undo step.
  While typing, Ctrl+Z undoes letters inside the text box instead; with
  nothing typed into it yet, it's the board's Ctrl+Z (it ends the edit).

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
  removed, none is picked out.) Click one to open it. An **×** takes a
  board off the list. That asks first: a board with a file only leaves the
  list (the file stays where it is); one without is gone for good.
- The website and the page opened from disk are different addresses to the
  browser, so each has its own list of boards.
- **New board** starts "Untitled" (or "Untitled 2"...) straight away, with
  its title ready to retype; no dialog. It has no file until you first save
  it.
- The top bar shows the board's file name (**No file yet** before it has
  one) and an **Auto save** switch. A dot after the name means there are
  changes the file doesn't have that won't get there by themselves (no file
  yet, or Auto save off); scrolling and zooming alone don't count. There's
  no "Saving…" / "Saved" text: nothing in the top bar moves as it saves. If
  saving has stopped (see below), the dot shows in red.
- **Save** (Ctrl+S): the first time, Chrome's Save dialog names the file
  (it suggests the board's title), which becomes the board's file; after
  that, it writes to that file at once.
- **Auto save** on (to begin with): every change is written to the file
  0.8 s after you stop. Off: changes wait for Ctrl+S, with the dot; they're
  still kept in the browser, so leaving doesn't ask, and opening the board
  again brings them back. Turning it back on saves them. Greyed out until
  the board has a file. Remembered in this browser.
- **Save As…** (Ctrl+Shift+S) writes a copy to a new file and carries on in
  it, like Word. The old file stays as it was. Saving over another board's
  file takes that file from it: that board is then only kept in the browser.
- **Revert to saved** goes back to what's in the file, dropping changes
  that are only in the browser (Ctrl+Z gets them back). Greyed out when
  there's nothing to revert.
- **Open board…** (Ctrl+O): the chosen file becomes the board's file.
  Opening a file that's already in the list opens that board.
- The **File** menu: New board, Open board…, Save, Save As…, Revert to
  saved, Export… (Ctrl+P), and the themes (see Themes).
- Clicking the app's name, **Scenery**, at the top left closes the board
  and goes straight back to the start screen; what's waiting is saved
  behind it, without holding the click up. With a banner showing (saving
  has stopped), it stays on the board until it's saved what it can, since
  leaving may first ask about changes that would be lost.
- The board's title stands out in the top bar: bigger and bolder than the
  buttons beside it, in the cards' lettering, set apart from them by a
  thin rule. Click it to rename the board (undoable).
- Opening a board from the list opens the copy kept in the browser. For a
  board with a file, Chrome asks once for permission to edit the file (Auto
  save can't ask by itself); clicking the board in the list is what asks,
  so it costs no extra click. If permission is refused, the board opens
  anyway, with a banner and **Allow saving** (Ctrl+S asks again too).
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

### Themes
- **Dark** (to begin with), **Light**, and **Sketch**: a whiteboard in the
  manner of Excalidraw. Sketch's cards are pastel sticky notes, square to
  the page, each with its own hand-drawn outline (one wobbly line, rounded
  corners), and what's written on them, section names and pane names are in
  a handwriting font (Virgil). Menus, buttons and dialogs keep the plain
  font.
- Picked from the File menu (it stays open, to try each in turn) or the row
  under the start screen's buttons. Remembered in this browser; other open
  tabs switch too. Only colours and lettering change: cards keep their size
  and place in every theme.
- The beat sheet prints the same whatever the theme.

### Export (print)
- **Export** (Ctrl+P, or File → Export…) goes straight to the browser's
  print dialog, where you can print or choose "Save as PDF", showing the
  **beat sheet**: the title, date and scene count, then each section with
  its numbered scenes: colour dot, then the card's text, line by line. Only
  the timeline prints, not the scratch area. 12 scenes fit easily on one
  page; a long story runs on, with margins on every page.
- With no scenes in the timeline it says there's nothing to print.
  Printing from the browser's own menu prints the beat sheet too.
- The browser's own headers and footers (date, file path) are left off:
  the page sets its own margins.

### Keyboard
| Keys | Action |
|---|---|
| Ctrl+Z / Ctrl+Y | Undo / redo |
| Delete | Delete selected cards or divider |
| Ctrl+D | Duplicate selected |
| Ctrl+A | Select all in the area under the pointer (timeline or scratch; elsewhere, everything) |
| Ctrl+C / Ctrl+X / Ctrl+V | Copy / cut / paste cards and act breaks |
| Tab | Add a card or section where the pointer is (over the timeline or scratch area): type to search, Enter to add |
| Enter | Edit the selected card or act break |
| Esc | Stop editing / clear selection / cancel a drag |
| Ctrl+S | Save to the board's file (the first time, choose the file). In Firefox and Safari: download a copy |
| Ctrl+O | Open board |
| Ctrl+Shift+S | Save As (Chrome and Edge) |
| Ctrl+P | Print the beat sheet |
| Ctrl+0 | Fit the area under the pointer to view (timeline or scratch; elsewhere, the scratch area) |
| ? | Mouse and keyboard help |

## File format

A board file is `Title.scenery`: readable JSON, marked
`"format": "scenery"`. The file dialogs show only `.scenery` files. The app
was first called "Scene Cards", and what the browser stores keeps that name
on purpose: its database (renaming it would lose every board kept there),
the Auto save setting and the folder the file dialogs remember.

```json
{
  "format": "scenery",
  "version": 2,
  "title": "Heist",
  "cards": {
    "c1": { "text": "INT. DINER - NIGHT\nMaya meets the fixer.", "color": "yellow" },
    "c2": { "text": "Rooftop idea", "color": null }
  },
  "timeline": [
    { "type": "divider", "id": "d1", "label": "ACT I" },
    { "type": "card", "id": "c1" }
  ],
  "scratch": { "c2": { "x": 140, "y": 320 } },
  "view": { "split": 0.45, "pan": { "x": 0, "y": 0 }, "zoom": 1, "timelineZoom": 1 }
}
```

A card is its `text` and `color`. Version 1 files gave a card a
`heading` and a `summary` instead; they open with the heading as the
text's first line and the summary after it, and are saved as version 2
(which the app before this change can't open).

`view` is where you were looking: `split` is the timeline's share of the
height, `pan` and `zoom` the scratch area's, `timelineZoom` the timeline's
(a file without it opens at 100%).

## Out of scope

Collaboration or sync; phone, tablet or touch; notes, characters or
other metadata on cards; regions, stacks or arrows in scratch; named colour
legend; parallel storyline lanes; in-app snapshots; a deleted-cards bin;
importing script files (pasting plain text does make cards, a paragraph
each); exporting to Fountain, Markdown or images; printing index cards.

## Still to check by hand

The automated tests can't reach these, because they belong to the browser
itself rather than the page:

- Chrome lets the app have these shortcuts instead of doing its own thing:
  Ctrl+S (not "Save page"), Ctrl+O (not "Open file"), Ctrl+P (the beat sheet,
  not the screen as it looks), Ctrl+0 (not "reset page zoom"), Ctrl+D (not
  "bookmark").
- Real file dialogs: New board, Ctrl+S to name its file, then close the
  tab, open the page again and open it from the top of the list (expect one
  permission click). After Open board…, does the first edit ask for
  permission again? (Works either way.) On the website, Chrome may offer
  **Allow on every visit**, which saves that click from then on.
- The beat sheet on your own printer and paper.
- An installed app's title bar takes the theme's colour when you switch.
- On the real website: Install works and the app opens offline.
- Middle-drag with your mouse moves the scratch area, without Windows'
  middle-click scrolling taking over.
- In Firefox (the tests run in Chrome with its file access taken away, not
  in Firefox itself): New board, Open board…, Ctrl+S downloading a copy,
  opening it from the list after closing Firefox; the shortcuts above, and
  Ctrl+Shift+S (Firefox's own screenshot key; it downloads a copy too);
  Ctrl+wheel zooms the scratch area, not the page; the beat sheet without
  Firefox's own headers and footers; one prompt about keeping data, on the
  first New board.
- In Safari, the same. Safari clears a website's stored data after seven
  days of using Safari without visiting it; adding Scenery to the Dock (File →
  Add to Dock) exempts it.
