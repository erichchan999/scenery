# Scenery — scope

**Scenery** is a local, single-user app for a screenplay, with two tabs:
**Script**, where you write it in standard screenplay format, and **Cards**,
where you lay out its scenes as index cards: a freeform **scratch area** for
loose ideas, and an ordered **timeline** that is the story. The two are
separate, and either can be used alone. Every change is kept in the browser
as you go and, in Chrome or Edge, autosaves to a file you choose (unless you
switch that off).

## Decisions

| Area | Decision |
|---|---|
| Form | A website on Cloudflare Pages, installable as an app in Chrome and usable offline. One self-contained page, which also opens straight from disk |
| Browser | Every project is kept in the browser's storage on your computer as you go. Chrome (or Edge) also autosaves it straight into its file on disk. Firefox and Safari can't write into files, so there Open project… brings a file in and Ctrl+S downloads a copy |
| Privacy | Projects never leave your computer; the website only delivers the app |
| Users | Just you, one Windows PC, mouse and keyboard |
| Tabs | Cards and Script, in one project and one file: one at a time over the whole window, or side by side, arranged by dragging the tabs. Nothing passes between them: cards don't make scenes in the script, nor the script cards |
| Layout | Cards: timeline on top, scratch area below, draggable divider between. Script: the page as it prints. Side by side: each with its own tab bar, a draggable divider between |
| Timeline | Wrapping rows (whole story visible at once), cards numbered 1..N, Ctrl+wheel zoom |
| Structure | Named dividers ("ACT II", "Midpoint") placed and moved like cards |
| Scratch area | Infinite canvas, pan + Ctrl+wheel zoom, cards anywhere |
| Card content | One text, as many lines as you like: a slugline, a beat, a note. Nothing else |
| Editing | Inline: click the text on the card and type |
| Script | Standard screenplay format as you type: scene, action, character, parenthetical, dialogue, transition, shot, each with its icon. Enter goes on to what usually comes next; suggestions for headings, names and transitions; (CONT'D) by itself |
| Pages | US Letter, Courier 12pt, 54 lines a page, spaced and broken as Final Draft's standard template does it, and shown as you write. An optional title page |
| Organising | Colour per card from a fixed palette; no named legend |
| Delete | Card is removed; Ctrl+Z / Ctrl+Y undo and redo. No bin |
| Saving | Always kept in the browser. Chrome: Ctrl+S saves to the project's file (the first time, choose it); Auto save writes it live (a switch turns it off); Save As makes a copy; Revert to saved |
| Versions | Your own Save As copies (draft1, draft2...). No in-app snapshots |
| Export | Cards: print a beat sheet. Script: print or save as PDF; Final Draft (`.fdx`) and Fountain (`.fountain`) files, title page and all |
| Import | Script: Final Draft (`.fdx`), Fountain, or text laid out as a screenplay, in place of the script (plain text also pastes into either tab) |
| Look | Dark (to begin with) or Light, switched by a sun-and-moon switch in the top bar. A choice for this browser, not saved with the project |

## How it behaves

### Tabs
- A project has two parts, each on its own tab: **Cards** (the timeline and
  scratch area) and **Script** (the screenplay). They are kept apart on
  purpose: nothing on one tab reads or changes the other, so either can be
  used alone, or both.
- The tabs sit in a tab bar under the top bar, as in a browser. To begin
  with both are in the one bar, and the one clicked fills the window.
- **Side by side.** Drag a tab to the left or right of the page below: the
  half it would take lights up, and letting go there shows the two side by
  side, each with its own tab bar and working just as it does alone. The
  button at the right end of the tab bar does the same, and so does
  **Ctrl+\\**, from either tab.
- **Back to one at a time.** Drag a tab onto the other side's tab bar (a
  line shows where it would go), or onto the middle of the other side's
  page; or press the button at the right of the tab bar, or Ctrl+\\ again.
  The tab worked in last is the one that shows.
- Side by side, dragging a tab to the far side of the other's page swaps
  them round, and dragging a tab along its own bar changes the order the
  tabs go in (and so which goes on the left when they're split). Esc while
  dragging leaves the tab where it was; letting go where it already is
  changes nothing.
- Side by side, the side last clicked or tabbed into is the one being worked
  in, marked by a line of the accent colour along the top of its tab. The
  keys go to it, and so do Ctrl+Z, Ctrl+P and the **?** sheet. Clicking a card takes the keyboard out of the
  script; clicking the script puts the caret where it's clicked.
- The bar between the sides shares out the width (each keeps at least a
  fifth): drag it, or focus it and press ← →; double-click shares it evenly.
  Dragged right up to an edge, the side there says it will go; letting go
  there puts its tab back in with the other's, which shows, and splitting
  them again brings it back as it was.
- Both are in the one project and its one `.scenery` file, and share
  everything about it: the start screen, saving and Auto save, the title,
  the theme.
- A project opens as it was when last saved: the tabs arranged the same,
  the width shared out the same, the same one worked in. A new project
  opens as the last one was left in this browser.
- With a tab focused, ← and → move between the tabs (across both sides),
  the keyboard staying on them.
  Switching finishes any edit of a card. Only two sides, left and right:
  not one above the other.
- Each tab has its own undo (see Undo). Ctrl+P prints the tab showing
  (side by side, the side being worked in), and the **?** sheet is that
  tab's. The File menu has both tabs' own printing and exports whichever is
  showing.

### The Cards tab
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
  and shortcut. The browser tab shows the project's name and a card icon.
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
  Esc, pressing elsewhere or the wheel (the cards would move under it)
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
  of a card already there. Copies can be pasted into another project (colour
  and layout come along), and into other programs as plain text: a
  paragraph per card (its lines, without blank ones), act breaks as
  `# Act II`. Plain text pasted on the Cards tab becomes cards the same way.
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

### The Script tab
- The script is written on a page that looks like the printed one: the
  width of US Letter, in Courier 12pt (Courier Prime, built in), with the
  usual margins and each element in its place. Dark shows a dark page,
  Light a white one; it prints the same whatever the theme.
- Above it, a toolbar: the seven elements as buttons, each with its icon
  (a clapperboard for a scene, lines of text for action, a person for a
  character, brackets for a parenthetical, a speech bubble for dialogue, an
  arrow to a line for a transition, a camera for a shot), the one the caret
  is in lit up (a click makes the line, or every line selected, that
  element); **Page 3 of 34**, the page the caret is on; and the zoom
  buttons. Where it's narrow (side by side), the elements are shortened
  (Char., Paren., Dial., Trans.) and the page count is **3 of 34**; narrower
  still, the icons alone, each naming itself when pointed at.
- Ctrl+wheel zooms the page around the pointer (50%–200%), as do **−** and
  **+** in the toolbar; the percentage between them, or Ctrl+0, goes back to
  100%; **Fit** makes the page as wide as the room it has, and keeps it so
  as the window or the divider moves, until it's zoomed by hand (or another
  project opens, at its own zoom). Remembered in the file.
- Side by side, a page too wide for its half is made just narrow enough,
  and follows the divider; given more room, it grows back, never past the
  zoom it had.
- Every page shows whole, its full 11" down, a little apart from the next,
  and the text goes over to the next page where the printout does (see
  Pages). A click on the page beside the text, or below it, puts the caret
  in the nearest place in the text.
- The empty line the caret is on says in grey what it is ("Action",
  "Character"...), so you can see what you're about to type. A new project's
  script is one empty scene.

| Element | Where it sits on the paper | Capitals | Enter goes on to |
|---|---|---|---|
| Scene | 1.5" from the left edge, 6" wide | Yes | Action |
| Action | 1.5", 6" wide | No | Action |
| Character | 3.7" | Yes | Dialogue |
| Parenthetical | 3.1", 2.5" wide, in brackets | No | Dialogue |
| Dialogue | 2.5", 3.5" wide | No | Action |
| Transition | Ending 1" from the right edge; the one that opens the script, and FADE IN: (FADE UP:, OPEN ON:, OPEN IN:) anywhere, at 1.5" like action | Yes | Scene |
| Shot | 1.5", 6" wide | Yes | Action |

The space between them is Final Draft's standard template's: **two** blank
lines before a scene or a shot, so each new scene stands apart; one blank
line before anything else (so one between a scene heading and the action
under it); none between a character's name and the parentheticals and
dialogue under it. Nothing above whatever starts a page.

### Writing a script
- **Enter** ends the line and starts the next one as what usually comes
  next (see the table). **Shift+Enter** starts another line of the same
  element.
- **Enter on an empty line** opens a list of the elements, each with its
  icon and letter: **S** scene, **A** action, **C** character, **P**
  parenthetical, **D** dialogue, **T** transition, **H** shot. The letter
  (or ↑ ↓ and Enter, or a click) makes the line that element; Esc closes the
  list; any other key closes it and types.
- **Tab** makes the line the next element in the toolbar's order,
  **Shift+Tab** the one before; **Ctrl+1** … **Ctrl+7** (or **Alt+1** …
  **Alt+7**, except on a Mac, where Option and a digit types a character)
  or the toolbar pick one, in the toolbar's order: scene, action,
  character, parenthetical, dialogue, transition, shot. With several lines
  selected, they all change.
- Text is kept as you typed it; scenes, character names,
  transitions and shots show and print in capitals.
- Brackets look after themselves: `(` on an empty line of dialogue starts a
  parenthetical with the caret inside its brackets; `)` at the closing
  bracket steps over it; Backspace in empty brackets goes back to
  dialogue. Making a line a parenthetical puts it in brackets; making it
  anything else takes them off.
- Action typed to start with INT. or EXT. (or EST., INT./EXT., I/E) becomes
  a scene.
- **(CONT'D)** follows a character's name by itself when they were the last
  to speak in the scene, with no one else speaking in between. It isn't
  typed or saved: it comes and goes as the script changes, and a name that
  already says CONT'D doesn't get another.
- **Suggestions** show under the caret while typing at the end of a line:
  - in a scene, INT. / EXT. / INT./EXT. / EST. to begin with; then
    the places already used in the script; then, after the dash, times of
    day (DAY, NIGHT, CONTINUOUS, LATER...) and any others already used;
  - in a character's name, the names already used, the one who spoke
    before last first (in a conversation, the one who'd answer), then those
    who only appear further on; after a bracket, V.O., O.S. and O.C.;
  - in a transition, the usual ones (CUT TO:, DISSOLVE TO:, FADE OUT....)
    and any others already used.

  ↑ ↓ choose; Enter or a click takes one and, where that finishes the line,
  goes on to the next; Tab takes one and carries on typing. Esc hides them
  until the line changes.
- Copy, cut and paste: lines copied in the script keep their elements when
  pasted into a script, this project's or another's. Other programs get
  plain text, set out as it reads on the page. Plain text from elsewhere:
  one line goes in as it is; several become lines of the element the caret
  is in (blank lines dropped).
- A whole line, selected with a triple-click or Shift+↓ from its start,
  goes with its line break: Ctrl+X then Ctrl+V at the start of another line
  moves it above that line, and Delete takes it out altogether. Typing over
  it replaces its text, and the line after stays as it was.
- Ctrl+A selects the whole script. Dragging text around isn't part of it,
  nor are bold, italics or underlining.
- The browser's spell check underlines words in action, dialogue and
  parentheticals; not in scenes, names, transitions or shots.

### Pages
- The script is laid out on pages as it prints: US Letter (8.5" × 11"),
  Courier 12pt at 6 lines an inch, 54 lines of text a page between 1"
  margins, each element wrapped to its own width. The page number is at the
  top right, half an inch from the top, from page 2 ("2."); the first page
  has none, nor does the title page.
- Pages break the way screenwriting programs break them:
  - a scene or shot never ends a page: it goes over with what
    follows;
  - action that doesn't fit breaks at the end of a sentence, leaving at
    least two lines on each page, or else goes over whole;
  - a character's name always has at least the start of what's said under
    it;
  - a speech that doesn't fit breaks at the end of a sentence, with
    **(MORE)** under the part on the page and the name again, with
    **(CONT'D)**, over the rest. These show on the page, as they print.
- Empty lines don't take up room on the page.
- The page count is the printed one: the editor and the printout use the
  same layout.

### Where the format comes from
There's no single official standard. Final Draft's defaults are the
nearest thing, and the rest comes from the guides below. "None found"
marks the app's own choice.

| Rule | Source |
|---|---|
| US Letter, 8.5" × 11" | [FD margins] |
| Courier 12pt | [FD format] |
| Margins: 1.5" left, 1" top, right and bottom | [FD margins] |
| 54 lines a page | None found: 9" between the margins at 6 lines an inch ([StudioBinder] says about 55) |
| Scene heading at 1.5", in capitals | [FD margins]; [Wikibooks] for capitals |
| Action from 1.5" to 1" from the right edge | [FD margins] |
| Character at 3.7", in capitals | [FD margins]; [StudioBinder] for capitals |
| Parenthetical at 3.1", 2.5" wide, in parentheses, under the name | [FD margins]; [Wikibooks] |
| Dialogue at 2.5", 3.5" wide | [FD margins] |
| Transition ending at the 1" right margin | [FD margins]. Capitals: in every source's examples, none states it |
| The opening transition (FADE IN:) at the left margin | [Wikibooks] ("in the upper left hand corner of the first page"); [FD fade in] shows how. Other wordings that open a script (FADE UP:, OPEN ON:, OPEN IN:), and FADE IN: later on: none found, treated alike |
| Shot at 1.5", in capitals | None found: placed like a scene heading |
| Two blank lines before a scene heading or shot | [FD two lines], [FD transitions]. [Wikibooks] gives one, the older convention |
| One blank line before action or a character | [Wikibooks] |
| One blank line before a transition | None found |
| No blank lines inside a speech | [Wikibooks]; [FD margins] ("directly beneath the character name") |
| Page number top right, 0.5" down, ending at the right margin, with a period | [FD margins]; [FD format] for the period |
| No number on the title page or page 1 | [FD margins] |
| A scene heading, character name or parenthetical never ends a page | [Talentville]; [Scriptopus]. Shot: none found, treated as a heading |
| Action and dialogue break at the end of a sentence | [FD breaks]; [Talentville]; [Scriptopus] |
| At least two lines of dialogue on each side of a break | [Scriptopus]. For action too: none found |
| (MORE) under the dialogue, at the character's indent; the name with (CONT'D) on the next page | [FD mores]; [Talentville] for the indent |
| (CONT'D) when the same character speaks again after action, within a scene only | [FD mores] |
| Title page: title centred a third of the way down | [WriterDuet]. In capitals: none found ([Script Reader Pro] says case doesn't matter) |
| "Written by" under the title, the names under it, four lines below the title | [Quote Unquote]; [Script Reader Pro] |
| "Based on" four lines below the names | [Script Reader Pro] |
| Contact bottom left, draft bottom right | [FD title page], [WriterDuet], [Quote Unquote]; [Quote Unquote] for the draft |
| Fountain import and export | [Fountain] |
| Final Draft export | None found: no published spec; Final Draft lays it out |

[FD margins]: https://www.finaldraft.com/blog/what-are-the-margins-for-a-screenplay
[FD format]: https://www.finaldraft.com/learn/how-to-format-a-screenplay
[FD two lines]: https://kb.finaldraft.com/hc/en-us/articles/15575271650452-Why-are-there-two-blank-lines-above-a-Scene-Heading-and-a-Shot
[FD transitions]: https://kb.finaldraft.com/hc/en-us/articles/15575250899732-Should-there-be-two-blank-lines-between-transitions-and-scenes
[FD breaks]: https://kb.finaldraft.com/hc/en-us/articles/15575343691284-I-don-t-want-dialogue-and-action-to-break-at-the-end-of-a-sentence-at-the-bottom-of-the-page
[FD mores]: https://kb.finaldraft.com/hc/en-us/articles/44647566253588-Mores-and-Continueds-settings-in-Final-Draft-Writer
[FD fade in]: https://kb.finaldraft.com/hc/en-us/articles/15575062973076-If-I-use-a-Transition-element-for-FADE-IN-how-can-I-set-it-to-be-on-the-left-hand-side
[FD title page]: https://www.finaldraft.com/blog/tech-tips-title-page
[StudioBinder]: https://www.studiobinder.com/blog/screenplay-margins/
[Wikibooks]: https://en.wikibooks.org/wiki/Movie_Making_Manual/Writing/Screenplay_Format
[Talentville]: https://www.talentville.com/snippet/screenplay-page-break-rules
[Scriptopus]: https://scriptopus.com/how-to-format-a-screenplay
[WriterDuet]: https://writerduet.com/blog/how-to-make-a-screenplay-title-page
[Script Reader Pro]: https://www.scriptreaderpro.com/screenplay-title-page/
[Quote Unquote]: https://blog.quoteunquoteapps.com/title-page-essentials-make-your-script-look-professional/
[Fountain]: https://fountain.io/syntax

### Undo
- Every change (on the Cards tab: create, edit, move, colour, delete; on
  the Script tab, any change to the script) can be undone and redone with
  Ctrl+Z / Ctrl+Y (or Ctrl+Shift+Z) for the whole session, up to 500 steps
  on each tab. Undo history is not saved in the file.
- Each tab has its own history: Ctrl+Z on the Cards tab never takes back
  something done on the Script tab, and the reverse. Renaming the project
  goes in the history of the tab it was renamed on.
- Everything typed in one go into a card or act break is one undo step.
  While typing, Ctrl+Z undoes letters inside the text box instead; with
  nothing typed into it yet, it's the Cards tab's Ctrl+Z (it ends the edit).
- In the script, typing in one line is one undo step until you pause
  (1.5 s) or go to another line; Enter, a change of element, a paste or a
  cut are steps of their own. Undo puts the caret back where it was before
  the change, redo where it was after.

### Files
- Every project is kept in the browser's own storage on your computer
  (IndexedDB), a moment (0.8 s) after each change, in every browser, along
  with where you'd scrolled and zoomed. Closing the tab doesn't lose work,
  so it doesn't ask (unless the last change was under a second ago, or the
  browser couldn't keep it; see below).
- On start: **New project**, **Open project…**, and below them **Your
  projects**: every project kept in this browser in one list, each shown by
  its title with what it holds and its file's name underneath (**17 cards ·
  34 pages · Heist.scenery**: only the parts with something in them, or
  **Empty**; **No file yet** if it has no file; **In this browser** where
  the browser can't write files), and when it was last changed. Only the
  file's name: a web page isn't told which folder a file is in, so a full
  path can't be shown here or in the top bar. The last
  one opened is at the top, picked out and labelled **Last opened**; the
  rest follow, most recently changed first. (If that project has since been
  removed, none is picked out.) Click one to open it. An **×** takes a
  project off the list. That asks first: a project with a file only leaves the
  list (the file stays where it is); one without is gone for good.
- The website and the page opened from disk are different addresses to the
  browser, so each has its own list of projects.
- **New project** starts "Untitled" (or "Untitled 2"...) straight away, with
  its title ready to retype; no dialog. It has no file until you first save
  it.
- The top bar shows the project's file name (**No file yet** before it has
  one) and an **Auto save** switch. A dot after the name means there are
  changes the file doesn't have that won't get there by themselves (no file
  yet, or Auto save off); scrolling and zooming alone don't count. There's
  no "Saving…" / "Saved" text: nothing in the top bar moves as it saves. If
  saving has stopped (see below), the dot shows in red.
- **Save** (Ctrl+S): the first time, Chrome's Save dialog names the file
  (it suggests the project's title), which becomes the project's file; after
  that, it writes to that file at once.
- **Auto save** on (to begin with): every change is written to the file
  0.8 s after you stop. Off: changes wait for Ctrl+S, with the dot; they're
  still kept in the browser, so leaving doesn't ask, and opening the project
  again brings them back. Turning it back on saves them. Greyed out until
  the project has a file. Remembered in this browser.
- **Save As…** (Ctrl+Shift+S) writes a copy to a new file and carries on in
  it, like Word. The old file stays as it was. Saving over another project's
  file takes that file from it: that project is then only kept in the browser.
- **Revert to saved** goes back to what's in the file, dropping changes
  that are only in the browser (Ctrl+Z gets them back). Greyed out when
  there's nothing to revert.
- **Open project…** (Ctrl+O): the chosen file becomes the project's file.
  Opening a file that's already in the list opens that project.
- The **File** menu, in three parts, all of them there whichever tab is
  showing: **Project** (New project, Open project…, Save, Save As…, Revert
  to saved); **Script** (Import…, Title page…, Print…, Export as Final
  Draft…, Export as Fountain…); **Cards** (Print beat sheet…). Ctrl+P is
  shown beside the one the tab being worked in prints.
- Clicking the app's name, **Scenery**, at the top left closes the project
  and goes straight back to the start screen; what's waiting is saved
  behind it, without holding the click up. With a banner showing (saving
  has stopped), it stays on the project until it's saved what it can, since
  leaving may first ask about changes that would be lost.
- The project's title stands out in the top bar: bigger and bolder than the
  buttons beside it, in the cards' lettering, set apart from them by a
  thin rule. Click it to rename the project (undoable).
- Opening a project from the list opens the copy kept in the browser. For a
  project with a file, Chrome asks once for permission to edit the file (Auto
  save can't ask by itself); clicking the project in the list is what asks,
  so it costs no extra click. If permission is refused, the project opens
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
- The same project open in two tabs: a change in one is picked up on coming
  back to the other. With changes in both, the second to save gets a
  banner, **Load the other tab's version** (Ctrl+Z gets yours back) or
  **Keep mine**, and keeps nothing more until you choose. A project removed
  from the list in another tab: **Keep it in this browser** puts it back.
- If saving to the file fails, saving to it stops (the browser keeps
  everything) and a banner says why, with a way out: **Allow saving** if
  Chrome withdrew permission, **Try again** for other errors, **Save As…**
  if the file was moved or deleted.
- If the browser can't keep the project (its storage is full, say), a banner
  says so, with **Try again**; then leaving the project or closing the tab
  asks first, since changes would be lost.
- Opening a file that isn't a project says so and changes nothing. An empty
  file opens as an empty project; small inconsistencies in a file are
  repaired on opening without losing any card or line of the script.
- The first New or Open asks the browser to keep the projects even if the
  disk runs low (Firefox asks you once; others decide by themselves).

### In browsers that can't save into files

Firefox and Safari (and Brave, which turns it off) can't write into a file
on disk. Projects are kept in the browser all the same and everything above
works, except what needs a file:

- The start screen says so in one line under the buttons.
- The top bar shows **In this browser** where the file name would be.
  **Auto save** is shown off and greyed out ("Not available in this
  browser").
- **Ctrl+S** (File → **Download a copy**) saves the project as it is now as
  `Title.scenery`, the browser's usual way: into Downloads, a new file
  each time ("(1)" is added if the name is taken). It clears the dot. The
  project carries on in the browser. That's the way to back up, version, or
  move a project to Chrome.
- No Save As or Revert to saved.
- **Open project…** shows the browser's Open dialog and keeps a *copy* of the
  file in the browser; the file itself isn't changed afterwards. Opening
  the same file again unchanged opens the copy already kept.
- When a project can't be kept (removed in another tab, storage full), the
  banner offers **Download a copy** too.

### Night and day
- **Dark** (to begin with) or **Light**, switched by the sun-and-moon switch
  at the right of the top bar, beside **?**, and in the start screen's top
  right corner: a knob over the sun for day, over the moon for night.
  Remembered in this browser; other open tabs switch too. Only colours
  change: cards keep their size and place in both.
- Someone who had the old Sketch theme (since taken out) gets Light, which
  is white like it was.
- The beat sheet and the script print the same either way.

### Print and export
Ctrl+P, and printing from the browser's own menu, print what the tab
showing prints. The browser's own headers and footers (date, file path) are
left off: the page sets its own margins.

For the **cards**:
- **Print beat sheet…** (File → Cards, or Ctrl+P on the
  Cards tab) goes straight to the browser's
  print dialog, where you can print or choose "Save as PDF", showing the
  **beat sheet**: the title, date and scene count, then each section with
  its numbered scenes: colour dot, then the card's text, line by line. Only
  the timeline prints, not the scratch area. 12 scenes fit easily on one
  page; a long story runs on, with margins on every page.
- With no scenes in the timeline it says there's nothing to print.

For the **script**, File → Script has:
- **Print…** (Ctrl+P on the Script tab): the browser's print
  dialog, showing the title page (if it has one) and the script's pages as
  laid out above, on US Letter; choose "Save as PDF" there for a PDF.
- **Export as Final Draft…** (`.fdx`): Final Draft's own file format, which
  most screenwriting programs open too. Each line goes in as a paragraph of
  its element (the opening transition as General, which Final Draft puts at
  the left), and the title page as Final Draft keeps one; Final Draft lays
  out its own pages, spacing, (MORE) and (CONT'D).
- **Export as Fountain…** (`.fountain`): the plain-text screenplay format
  that many screenwriting programs open. Lines Fountain would take for
  something else are marked as what they are (`.` before a heading that
  doesn't start INT. or EXT., `!` before action that looks like a heading,
  `@` before a name it wouldn't know as one, `>` before a transition that
  doesn't end in TO:; the opening transition goes as action, at the left),
  and the automatic (CONT'D)s are written in, since
  Fountain doesn't add them. The title page goes at the top as Fountain's
  keys (Title, Credit, Author, Source, Draft date, Contact).
- Chrome shows its Save dialog, suggesting the project's title
  (`Heist.fdx`); the project carries on in its own file. Firefox and Safari
  download the file.
- With nothing in the script, each says there's nothing to print or export.
- No scene numbers or revision marks (see Out of scope).

### Title page
- File → Script → **Title page…**: the title (the project's own, so
  changing it here renames the project), the credit (**Written by** unless
  you put another, such as Screenplay by), who wrote it (a name to a
  line), what it's based on, the draft, and contact details. Save (or
  Ctrl+Enter) keeps it as one change to the script, which Ctrl+Z on the
  Script tab takes back; Cancel or Esc leaves it as it was.
- With any of who wrote it, what it's based on, the draft or the contact
  details filled in, the script prints and exports with a title page in
  front of it; left empty, it has none. It's laid out as a screenplay's is:
  the title in capitals a third of the way down, centred, with the credit
  and the names under it and the source four lines under them; contact details at the
  bottom left and the draft at the bottom right, both ending 1" from the
  bottom. No page number, and the script's pages count from 1 after it.

### Importing a script
- File → Script → **Import…**, or a file dropped onto the
  script's page, reads a screenplay written in another program into the
  Script tab, in place of what's there. If the script has anything in it,
  it asks first; Ctrl+Z on the Script tab puts the old one back.
- **Final Draft** (`.fdx`): each paragraph comes in as a line of its
  element (General, act breaks and others as action; both speeches of dual
  dialogue, one after the other), and its title page.
- **Fountain** (`.fountain`, `.spmd`): the title page's keys, then each
  element as Fountain knows it, by its place and capitals or by its mark.
  Notes, the boneyard, sections and synopses are left out; bold, italics and
  underlining come in as plain text.
- **Text** (`.txt`): laid out as a screenplay (copied out of a PDF, or
  saved as text by another program), each element is known by how far in
  it starts; page numbers, (MORE), CONTINUED and the scene numbers of a
  shooting script are left out, a speech broken over a page is joined back
  up, and a title page at the top is read too. Text that isn't laid out is
  read as Fountain, which plain screenplay text usually is.
- Lines a paragraph was wrapped onto join back into one line, as the
  Script tab wraps it itself.
- The title page comes in with it, if the file has one; so does its title,
  if the project still has the name a new one gets ("Untitled").
- A PDF, a Word file or anything else it can't read says so, and what to
  do instead (save it from its program as Final Draft or Fountain), and
  changes nothing.

### Keyboard
On both tabs:

| Keys | Action |
|---|---|
| Ctrl+S | Save to the project's file (the first time, choose the file). In Firefox and Safari: download a copy |
| Ctrl+O | Open project |
| Ctrl+Shift+S | Save As (Chrome and Edge) |
| Ctrl+P | Print the beat sheet, or the script (with its title page) |
| Ctrl+\ | The two tabs side by side, or back to one at a time |
| ? | Mouse and keyboard help, for the tab showing |

On the Cards tab:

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
| Ctrl+0 | Fit the area under the pointer to view (timeline or scratch; elsewhere, the scratch area) |

On the Script tab:

| Keys | Action |
|---|---|
| Enter | A new line, of what usually comes next |
| Enter on an empty line | Choose what it is: S, A, C, P, D, T, H |
| Shift+Enter | A new line of the same element |
| Tab / Shift+Tab | Make the line the next / the previous element |
| Ctrl+1 … Ctrl+7 (or Alt+1 … Alt+7, not on a Mac) | Scene, action, character, parenthetical, dialogue, transition, shot |
| ( on an empty line of dialogue | Start a parenthetical |
| ↑ ↓, Enter, Tab, Esc | With suggestions showing: choose, take and go on, take and keep typing, hide them |
| Ctrl+Z / Ctrl+Y | Undo / redo the script's changes |
| Ctrl+C / Ctrl+X / Ctrl+V | Copy / cut / paste lines, keeping their elements |
| Ctrl+A | Select the whole script |
| Ctrl+wheel / Ctrl+0 | Zoom the page / back to 100% |

## File format

A project file is `Title.scenery`: readable JSON, marked
`"format": "scenery"`. The file dialogs show only `.scenery` files. The app
was first called "Scene Cards", and what the browser stores keeps that name
on purpose: its database (renaming it would lose every project kept there),
the Auto save setting and the folder the file dialogs remember.

```json
{
  "format": "scenery",
  "version": 4,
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
  "script": [
    { "type": "scene", "text": "INT. DINER - NIGHT" },
    { "type": "action", "text": "Rain on the windows." },
    { "type": "character", "text": "Maya" },
    { "type": "dialogue", "text": "He's not coming." }
  ],
  "titlePage": { "credit": "", "authors": "Maya Reyes", "source": "", "draft": "First draft", "contact": "maya@example.com" },
  "view": { "split": 0.45, "pan": { "x": 0, "y": 0 }, "zoom": 1, "timelineZoom": 1, "tab": "script", "groups": [["cards"], ["script"]], "sideSplit": 0.5, "scriptZoom": 1 }
}
```

(The app writes `titlePage` and `view` over several lines.)

A card is its `text` and `color`. Version 1 files gave a card a
`heading` and a `summary` instead; they open with the heading as the
text's first line and the summary after it.

`script` is the screenplay, a line of the file for each of its lines: the
element (`scene`, `action`, `character`, `parenthetical`, `dialogue`,
`transition` or `shot`) and the text as typed. Capitals, a
parenthetical's brackets and the automatic (CONT'D)s are added when it's
shown, so they're only in the text if you typed them. A line of an element
the app doesn't know opens as action; a file without `script` (version 2
and before) opens with an empty one, on the Cards tab.

`titlePage` is the script's title page, each part as typed (several lines
where it has several): `credit` (empty for Written by), `authors`,
`source`, `draft` and `contact`. Its title is the project's `title`. A
file without it (version 3 and before) opens with an empty one. Every file
is saved as version 4, which versions of the app from before the title page
can't open: they say it was saved by a newer version.

`view` is where you were looking: `split` is the timeline's share of the
height, `pan` and `zoom` the scratch area's, `timelineZoom` the timeline's
(a file without it opens at 100%), `tab` the tab showing (side by side,
the side being worked in), `groups` how the tabs are arranged, left to
right (`[["cards", "script"]]` one at a time, `[["cards"], ["script"]]`
side by side; a file without it, or with one that leaves a tab out, has
them one at a time), `sideSplit` the left side's share of the width side
by side, and `scriptZoom` the script page's zoom.

## Out of scope

Collaboration or sync; phone, tablet or touch; notes, characters or
other metadata on cards; regions, stacks or arrows in scratch; named colour
legend; parallel storyline lanes; in-app snapshots; a deleted-cards bin;
exporting cards to Markdown or images; printing index cards.

For the script: importing PDFs (copy their text into a `.txt` file
instead), Word files or other programs' own formats; scene numbers;
revisions (coloured pages, locked page numbers, marks in the margin); dual
dialogue; act breaks or sections in the script; notes or comments; an
outline or mind map; statistics and reports; A4 paper; bold, italics and
underlining; a spell check of its own (the browser's does the job).

Between the tabs: anything at all. The cards don't make or follow scenes in
the script, and the script doesn't make or follow cards.

## Still to check by hand

The automated tests can't reach these, because they belong to the browser
itself rather than the page:

- Chrome lets the app have these shortcuts instead of doing its own thing:
  Ctrl+S (not "Save page"), Ctrl+O (not "Open file"), Ctrl+P (the beat sheet
  or the script, not the screen as it looks), Ctrl+0 (not "reset page
  zoom"), Ctrl+D (not "bookmark"), Ctrl+1 … Ctrl+7 in the script (not
  "go to the first tab"... of the browser), Alt+1 … Alt+7, Ctrl+\\.
- Typing in the script with an input method that composes characters
  (Japanese, Chinese, Korean), and with dead keys (é, ñ).
- The script printed on your own printer, on Letter paper; and saved as a
  PDF from Chrome's print dialog, which should pick Letter by itself.
- The exported `.fdx` opened in Final Draft (or another program that opens
  it), and the `.fountain` in a Fountain app: the elements and the title
  page come through as they were.
- Scripts written in Final Draft, Highland, WriterDuet and others imported
  from their `.fdx` and `.fountain` files, and from text copied out of
  their PDFs.
- Real file dialogs: New project, Ctrl+S to name its file, then close the
  tab, open the page again and open it from the top of the list (expect one
  permission click). After Open project…, does the first edit ask for
  permission again? (Works either way.) On the website, Chrome may offer
  **Allow on every visit**, which saves that click from then on.
- The beat sheet on your own printer and paper.
- An installed app's title bar takes the theme's colour when you switch between night and day.
- On the real website: Install works and the app opens offline.
- Middle-drag with your mouse moves the scratch area, without Windows'
  middle-click scrolling taking over.
- In Firefox (the tests run in Chrome with its file access taken away, not
  in Firefox itself): New project, Open project…, Ctrl+S downloading a copy,
  opening it from the list after closing Firefox; the shortcuts above, and
  Ctrl+Shift+S (Firefox's own screenshot key; it downloads a copy too);
  Ctrl+wheel zooms the scratch area, not the page; the beat sheet and the
  script without Firefox's own headers and footers; writing in the script
  (Firefox edits text a little differently); exports downloading; one
  prompt about keeping data, on the first New project.
- In Safari, the same. Safari clears a website's stored data after seven
  days of using Safari without visiting it; adding Scenery to the Dock (File →
  Add to Dock) exempts it.
