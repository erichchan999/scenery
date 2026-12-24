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
| Privacy | Projects never leave your computer; the website only delivers the app. A Spotify song put in a note or comment plays in Spotify's own player, which comes from Spotify: it's told which song, nothing else |
| Users | Just you, one Windows PC, mouse and keyboard |
| Tabs | Script and Cards, in one project and one file: one at a time over the whole window, or side by side, arranged by dragging the tabs. Nothing passes between them: cards don't make scenes in the script, nor the script cards |
| Layout | Cards: timeline on top, scratch area below, draggable divider between. Script: the page as it prints. Side by side: each with its own tab bar, a draggable divider between |
| Timeline | Wrapping rows (whole story visible at once), cards numbered 1..N, Ctrl+wheel zoom |
| Structure | Named dividers ("ACT II", "Midpoint") between the cards. Dragged, one takes its cards with it, to go before or after another's |
| Scratch area | Infinite canvas, middle-drag to pan, wheel to zoom, cards anywhere |
| Card content | One text, as many lines as you like: a slugline, a beat, a note. Nothing else |
| Editing | Inline: click the text on the card and type |
| Script | Standard screenplay format as you type: scene, action, character, parenthetical, dialogue, transition, shot, each with its icon. Enter goes on to what usually comes next; suggestions for headings, names and transitions; (CONT'D) by itself |
| Pages | US Letter, Courier 12pt, 54 lines a page, spaced and broken as Final Draft's standard template does it, and shown as you write. A title page, always printed and exported (hidden on screen if you like) |
| Organising | Colour per card from a fixed palette; no named legend |
| Delete | Card is removed; Ctrl+Z / Ctrl+Y undo and redo. No bin |
| Saving | Always kept in the browser. Chrome: Ctrl+S saves to the project's file (the first time, choose it); Auto save writes it live (a switch turns it off); Save As makes a copy; Revert to saved |
| Drafts | The script has drafts, all in the one project and file: a new one copies the draft you're on (its notes and open comments too), and every draft stays editable. ‹ › and a menu in the Script tab's toolbar go from one to another. Two drafts compare side by side, scene by scene. Save As copies the whole project, drafts and all |
| Comments | On the script only, Google Docs style: select some text, comment, reply, resolve. A comment can have some script in it (a change you'd make, in the script's own format, to copy into the script), pictures and songs on Spotify. Each comment belongs to its draft. Everyone is **Guest** until there are accounts; the file keeps who wrote what for when there are. A copy of the project sent out to be read and sent back comes in with **Import new draft…** in the drafts menu: its drafts as new drafts, comments and all, beside yours |
| Notes | The writer's own, beside the script: pictures, songs on Spotify, script, words, on some of the text or a whole element, with a dotted line from it to the note. Notes can be commented on |
| Export | Cards: print a beat sheet. Script: print the draft you're on or save it as PDF; Final Draft (`.fdx`), Fountain (`.fountain`) and Word (`.docx`) files, title page and all; or that draft by itself as a new project (`.scenery`), its notes and comments too |
| Import | Script: Final Draft (`.fdx`), Fountain, Word (`.docx`), or text laid out as a screenplay, as a new draft; another project's drafts, those you choose (plain text also pastes into either tab) |
| Look | Light (to begin with) or Dark, switched by a sun-and-moon switch in the top bar. A choice for this browser, not saved with the project |

## How it behaves

### Tabs
- A project has two parts, each on its own tab: **Script** (the screenplay)
  and **Cards** (the timeline and scratch area). They are kept apart on
  purpose: nothing on one tab reads or changes the other, so either can be
  used alone, or both.
- The tabs sit in a tab bar under the top bar, as in a browser. To begin
  with both are in the one bar, Script first and showing, and the one clicked
  fills the window. A project opens as it was left, and a new one with the
  tabs as they were last arranged in this browser.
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
  keys go to it, and so do Ctrl+Z, Ctrl+P and the **?** sheet. Clicking a
  card takes the keyboard out of the script; clicking the script puts the
  caret where it's clicked.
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
- With a tab focused, ← and → move between the tabs (across both sides), the
  keyboard staying on them. Switching finishes any edit of a card. Only two
  sides, left and right: not one above the other.
- Each tab has its own undo (see Undo). Ctrl+P prints the tab showing
  (side by side, the side being worked in). Each tab has its own menu
  (**Script ▾** at the start of the Script tab's toolbar, for what's the
  script's whichever draft; **Cards ▾** at the start of the Cards tab's,
  for printing the beat sheet: both at the top left) and its own **?** for
  its help; the File menu is the project's. The script's printing, exports
  and imports are a draft's, so they're in the drafts menu (see Drafts).

### The Cards tab
- Top: **timeline**. Cards wrap onto new rows like words in a paragraph.
  Dividers (act breaks, sequences) sit between cards as a labelled break and
  start a new row. Each is its name and a line from there to the edge, nearer
  to the cards it starts than to those before it. Pointed at anywhere along
  its row, it shows dots to take hold of it by and a pencil that renames it; a
  name too long for the row is cut off with "…" and said in full in its
  tooltip. Its header is just the word "Timeline" (**Add Divider** and its
  zoom buttons are in the bar above it); the scratch area's is just "Scratch".
  No undo/redo buttons: use Ctrl+Z / Ctrl+Y.
- The timeline zooms too, to see more of the story at once or read the cards
  bigger: Ctrl+wheel over it, or **−** / **+** in the bar above it, by the ?
  (20%–200%; the percentage between them goes back to 100%). The cards change
  size, lettering and all, and re-wrap to the width; divider names and the
  gaps between cards stay as they are. Ctrl+wheel keeps the scene or divider
  under the pointer where it is on screen; the buttons keep the top of the
  view where it is. A selected card's ring stays as thick as ever, in the
  scratch area too, and a card's outline never gets thinner than a pixel.
  **Fit** (or Ctrl+0 with the pointer over the timeline) makes the cards just
  small enough for the whole story to show without scrolling, never past 100%
  (and no smaller than 20%; with no scenes yet, 100%). Remembered in the file,
  as the scratch area's zoom is.
- Bottom: **scratch area**, an endless canvas. Middle-drag anywhere (even
  starting on a card) to move around, wheel to zoom around the cursor
  (20%–200%; with Ctrl too, as everywhere else), Shift+wheel to go sideways,
  a button or Ctrl+0 to fit everything in view. The wheel does nothing while
  it's held to move around, or while a selection box is being drawn.
  Left-drag on empty space draws a selection box. Its dots move and zoom with
  the cards, every second one fading away before they'd crowd. "Scratch" is
  written on the board itself, so cards lie over it. Writing in a card past
  the area's edge moves the view along.
- Empty areas show faint outlines of the cards to come (numbered, in a row, in
  the timeline; scattered in the scratch area) and say what to do:
  double-click or, for the timeline, drag cards up. The outlines aren't
  buttons: a double-click on one adds a card where it lands, as anywhere else.
  A card held over the empty timeline lights up the first one, where it will
  go.
- A bar along the top, as the Script tab has, over the timeline: **Cards ▾**
  (Print beat sheet…) at its start, then **Add Divider**; at its end the
  timeline's zoom (− 100% + Fit) and **?**, which (as the ? key does) lists
  every mouse action and shortcut. In a narrow side it goes on in a second
  row. The browser's own tab shows the project's name beside the app's mark.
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
  timeline or the scratch area, a small menu opens right there: a search box
  and what can go there, nothing else. **Card** anywhere; **Divider** (an
  act break) over the timeline only. Typing narrows the list (by name or
  another word for it: "scene" finds Card, "act" or "section" finds
  Divider); arrows or Tab move through it, Enter or a click adds the thing
  where the pointer was: a card exactly as a double-click there would, a
  divider at that spot in the timeline with its name ready to type (as Add
  Divider does). Esc, pressing elsewhere or the wheel (the cards would move
  under it) closes it. With the pointer anywhere else (over the File menu,
  or the timeline's header and its buttons, say), while typing, or going
  from button to button with the keyboard, Tab moves the focus as usual.
- Edit: click selects a card; click its text again (or double-click, or
  press Enter) to edit in place, caret where you clicked; the text doesn't
  move. Enter starts a new line; Esc, Ctrl+Enter or clicking elsewhere
  finishes. The editing card grows over its neighbours, not pushing them.
- Selection toolbar (top bar, appears when something is selected): how many
  are selected, colour swatches (8 colours + none), **Duplicate** (Ctrl+D),
  **Delete**. In a narrower window it says less rather than run into the
  project's title or the file's name: the buttons go without their words, then
  the count without its; then the file's name is cut shorter, and the title
  last. Duplicates land right after the original in the timeline, or 24px down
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
- Colour: pick from 8 swatches; the whole card is on stock of that colour,
  wherever it is (deep at night, pale by day).
- A card lives in exactly one place: the scratch area or the timeline.
  Dragging moves it, never copies it.
- Timeline cards get scene numbers 1..N, counted straight through the acts.
  Scratch cards are unnumbered.

### Moving things
- Press on a card and move a few pixels to drag it. A preview follows the
  pointer and the original disappears from its old spot. In the timeline its
  spot stays open, shaded, until the drop (a divider's keeps its line), so the
  other cards don't shift under the pointer; nothing changes until you let go,
  and the drop is one undo step. Esc cancels; letting go anywhere but the
  timeline or scratch area does nothing, and there what's dragged fades and
  the pointer says so (for a divider, over the scratch area too, unless
  there are cards picked out with it: those go).
- Drag within scratch: card goes where you drop it, in front of the others.
- Drag within the timeline: a bright bar, in front of what's dragged, shows
  where it will land; the rest reflow and renumber.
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
- Dividers live only in the timeline. **Add Divider**, in the Cards tab's bar
  just after Cards ▾, adds one before the selected scene (else at the end),
  named "New divider" and ready to retype. Select it like a card; click its
  name again, double-click it, or click the pencil it shows when pointed at,
  to rename; Delete to remove (its cards stay).
- Drag a divider to move it, with all the cards it starts (up to the next
  divider), within the timeline only. It goes before or after another
  divider's cards, whichever is nearest, and never in among them: a line
  across the timeline shows where. Cards before the first divider stay first.
- A box in the timeline selects the scenes it touches, and a divider only
  if it touches the divider's name (so a box from one row of scenes to the
  next doesn't pick up the divider between them). Holding the pointer past
  the timeline's top or bottom edge scrolls it, and the box keeps growing.
  The box can't start on a card, a divider's row or the header; a press on
  the timeline's scrollbar scrolls as usual.
- Clicking empty space or pressing Esc clears the selection.

### The Script tab
- The script is written on a page that looks like the printed one: the
  width of US Letter, in Courier 12pt (Courier Prime, built in), with the
  usual margins and each element in its place. Dark shows a dark page,
  Light a white one; it prints the same whatever the theme.
- Above it, a toolbar: the **Script** menu (what's the script's, whichever
  draft: Show title page); the draft you're on and its menu, where its title
  page, importing, printing and exporting are (see Drafts); the seven elements
  as buttons, each with its icon (a clapperboard for a scene, lines of text
  for action, a person for a character, brackets for a parenthetical, a speech
  bubble for dialogue, an arrow to a line for a transition, a camera for a
  shot), the one the caret is in lit up (a click makes the line, or every line
  selected, that element); **Notes** and **Comments**, with how many there are
  on the draft (see Notes, Comments); **Page 3 of 34**, the page the caret is
  on; the zoom buttons; and **?**, the Script tab's help. The drafts and the
  elements are each one control, set apart from the rest by space, and a thin
  line comes before how the page is seen (its count, the zoom, the help). A
  long draft name is cut short to make room for the rest, and has what room is
  left over. Where that doesn't all fit on one row, Notes and Comments are
  their icons alone and the page count is **3 of 34**; where even that
  doesn't, the elements are shortened (Char., Paren., Dial., Trans.); and
  where that doesn't either (side by side), the elements go on a row of their
  own under the rest, their names in full again if they fit there, then
  shortened, then their icons alone, each naming itself when pointed at, with
  Notes and Comments beside them. What fits is found by trying, so it holds
  whatever the draft's name, the counts or the system's font.
- The title page shows before page 1, as it prints (see Title page), to begin
  with; a click on it changes it. Pointed at, it has a pencil in its corner to
  say so (a padlock, on a locked draft). Script → **Show title page** hides it
  on screen, remembered in this browser; it still prints and exports.
- Ctrl+wheel zooms the page around the pointer (50%–200%), as do **−** and
  **+** in the toolbar; the percentage between them, or Ctrl+0, goes back to
  100%; **Fit** makes the page as wide as the room it has, and keeps it so
  as the window or the divider moves, until it's zoomed by hand (or another
  project opens, at its own zoom). Remembered in the file.
- Side by side, or beside the comments' margin, a page too wide for the
  room is made just narrow enough, and follows the divider; given more
  room, it grows back, never past the zoom it had.
- Every page shows whole, its full 11" down, a little apart from the next,
  and the text goes over to the next page where the printout does (see
  Pages). A click on the page beside the text, or below it, puts the caret
  in the nearest place in the text.
- The tab opens with the line the caret is on a third of the way down, what
  comes before it above it. So too when another draft, or an undo, puts the
  caret somewhere out of sight; if it's in sight already, nothing moves.
- The empty line the caret is on says in grey what it is ("Action",
  "CHARACTER"...), each letter just where it would be if you typed the word
  there, so you can see what you're about to type. A new project's script is
  one empty scene.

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
- Text is kept as you typed it; scenes, character names, transitions and
  shots show and print in capitals.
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
  - in a scene, INT. / EXT. / INT./EXT. / EST. to begin with; then the
    places already used in the script; then, after the dash, times of day
    (DAY, NIGHT, CONTINUOUS, LATER...) and any others already used;
  - in a character's name, the names already used, the one who spoke
    before last first (in a conversation, the one who'd answer), then those
    who only appear further on; after a bracket, V.O., O.S. and O.C.;
  - in a transition, the usual ones (CUT TO:, DISSOLVE TO:, FADE OUT....)
    and any others already used.

  One typed in full already (MAYA, where there's a MAYA'S MOM too) comes
  first, so Enter keeps to it. ↑ ↓ choose; Enter or a click takes one and,
  where that finishes the line, goes on to the next; Tab takes one and
  carries on typing. Esc hides them until the line changes.
- Copy, cut and paste: lines copied in the script keep their elements when
  pasted into a script, this project's or another's. Other programs get
  plain text, set out as it reads on the page. Plain text from elsewhere:
  one line goes in as it is; several become lines of the element the caret
  is in (blank lines dropped), those ended with a soft return in Pages,
  Keynote or PowerPoint too. What can't be seen in it, such as a web page's
  marks for where a word may be split, is left out.
- A whole line, selected with a triple-click or Shift+↓ from its start,
  goes with its line break: Ctrl+X then Ctrl+V at the start of another line
  moves it above that line, and Delete takes it out altogether. Typing over
  it replaces its text, and the line after stays as it was.
- Ctrl+A selects the whole script. Dragging text around isn't part of it.
- The browser's spell check underlines words in action, dialogue and
  parentheticals; not in scenes, names, transitions or shots.

### Bold, italic and underline
- **Ctrl+B**, **Ctrl+I** and **Ctrl+U** make what's selected bold, italic
  or underlined, or plain again if all of it already is; with nothing
  selected, they turn it on or off for what's typed next, there. Text
  typed goes on as the letter before it (the first letter, at the start
  of a line).
- They're kept on the letters: through copying and pasting (into a
  comment's script too), printing, and exporting to Final Draft, Fountain
  and Word; and read from Final Draft and Fountain files imported.
- Ctrl+Z takes them back like any other change.

### Finding text
- **Ctrl+F** on the Script tab opens a panel over the top right of the page,
  which moves nothing: what's typed in it is found in the draft's script,
  capitals or not, each place marked on the page and the one looked at more
  strongly, with **2 of 7** (or **Not found**) in the box. It starts from the
  caret; Enter (or the ↓ button) goes to the next, Shift+Enter (or ↑) the one
  before, going round, scrolling it into sight and never leaving it under the
  panel.
- Opened with some of one line selected, it looks for that.
- ↓ and ↑ clicked, the keyboard stays in the box: what's typed next is what's
  looked for. Esc (or ×) closes it and selects the place looked at, ready to
  type over.

### Pages
- The script is laid out on pages as it prints: US Letter (8.5" × 11"),
  Courier 12pt at 6 lines an inch, 54 lines of text a page between 1"
  margins, each element wrapped to its own width. The page number is at the
  top right, half an inch from the top, from page 2 ("2."); the first page
  has none, nor does the title page.
- A line ends on screen where it does in print, at any zoom: at a space, at
  a dash or an ellipsis inside a word ("it--|that", "wall|—|and"), or
  between Chinese, Japanese or Korean characters, each as wide as it's
  tall. A closing quote or a full stop stays with the word before it.
  Firefox ends a few lines elsewhere than Chrome and Safari do (after a
  slash, "INT./|EXT.", and never inside a phone number), so its pages are
  laid out, and print, that way: now and then a page there ends a line
  sooner or later.
- Pages break the way screenwriting programs break them:
  - a scene or shot never ends a page: it goes over with what follows;
  - action that doesn't fit breaks at the end of a sentence, leaving at
    least two lines on each page, or else goes over whole;
  - a character's name always has at least the start of what's said under
    it;
  - a speech that doesn't fit breaks at the end of a sentence, with
    **(MORE)** under the part on the page and the name again, with
    **(CONT'D)**, over the rest. These show on the page, as they print.
- Empty lines aren't printed. On screen each takes its room while it's
  there to be typed in, so a script with some in it can run to more pages
  there than it prints on.
- The page count is otherwise the printed one: the editor and the printout
  use the same layout.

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

### Drafts
- A script has one draft or more, each a whole script with its own title
  page and its own comments. A new project has one, **Draft 1**.
- The toolbar shows the draft you're on, **‹ Draft 2 ▾ ›**: ‹ and › go to the
  draft before and after it; the name opens a menu of every draft, by name
  (many scroll by themselves, opening at the one you're on, with the rest of
  the menu always under them), then three groups: what makes drafts, **New
  draft** and **Import new draft…** (see Importing a script, Importing a
  draft); what sends the one you're on out, **Print…** and **Export…** (see
  Print and export); and the rest, **Compare drafts…** (see Comparing
  drafts), **Title page…** (see Title page), **Rename draft…**, **Lock
  draft** and **Delete draft…**.
- **New draft** copies the draft you're on, its title page, its notes and
  its comments still open (copies of them: dealing with one in the new
  draft leaves the old draft's as it was). It goes at the end, named **Draft 3**
  (one more than the highest number so far), and you're on it, the caret
  where it was. It isn't undone with Ctrl+Z: delete it to take it back.
- Every draft stays editable, older ones too: a draft isn't frozen when a
  newer one is made, and an older one changed stays that draft. You can go
  back and forth between them freely.
- **Lock draft** sets a draft in stone until it's unlocked (the same menu
  item, ticked while it's locked, a padlock by its name, and by its name in
  the list of drafts; its pages are a little duller, with a padlock in the
  margin that stays in view, and the toolbar's elements only say which one the
  caret is in): its script, title page and notes can't be changed (importing
  while you're on it makes a new draft, as always), but it can still be read,
  selected, copied, printed, exported and commented on (comments can be
  replied to, resolved and deleted as usual). Trying to type in it says it's
  locked. Locking and unlocking is a change that Ctrl+Z on the Script tab
  takes back; it's saved with the project.
- **Rename draft…** names it as you like ("Producer's pass"); Ctrl+Z on
  the Script tab takes a rename back. **Delete draft…** asks first ("Delete
  “Draft 2”? Its 2 notes and 3 comments go with it. This can't be undone."),
  then you're on the one before it. The last draft can't be deleted.
- Which draft you're on is saved with the project, and it opens on it.
  Printing, exporting, the title page and the page count are the draft
  you're on; the start screen says how many drafts a project has.
- A Save As copy of the project (draft1.scenery, draft2.scenery...) still
  works as before; it copies every draft. For one draft in a file of its
  own, export it (see Print and export).

### Comments
- On the Script tab only, like a shared document's: select some text and
  press **Ctrl+Alt+M** (or the speech bubble beside the selection, or
  Comments → Comment), write, and **Comment** or Ctrl+Enter posts it; Esc
  or Cancel leaves it unwritten. With nothing selected, it's on the line
  the caret is in.
- There's one kind of comment, and it can say more than words: it's text,
  with things put in it. The buttons along the foot of what you're
  writing, **Script**, **Image** and **Spotify**, put one in where the
  caret is (the text after it carries on below it):
  - **Script**: some script, in the script's own format, starting as the
    lines the comment is on, to change as you'd have them (a line
    rewritten, a scene, some dialogue). Type, Enter, Tab and Ctrl+1 … 7
    work as in the script, and the toolbar's elements show and change the
    line you're on in it; Ctrl+A and Ctrl+Z work inside it. Lines copied
    from a script, pasted into a comment, come in as script too.
  - **Image**: a picture from a file, or pasted, or dropped on the comment.
    It's kept in the project itself (so it goes wherever the file goes, and
    shows offline), shrunk to 1600 pixels on its longest side if it's
    bigger. A big one takes a moment to come in: what's typed meanwhile goes
    after it, and posted meanwhile, the comment goes once it's in.
  - **Spotify**: a song, album, playlist, artist, episode or show, from its
    link (Share → Copy link in Spotify). The button puts it in at once, a box
    to paste its link in, with its × to take it out again (as does Esc in it);
    pasted, the link is the player straight away (typed, Enter or **Add**,
    which shows once something is). Until it has a link it's nothing: posted
    like that, it's left out. A Spotify link pasted into the text comes in as
    a song too. It shows as Spotify's player, as wide as the words are (in a
    note, as the card is), and drawn smaller where that's narrow, as Spotify
    cuts off an album's play button in too little room. The line down a
    comment's replies goes on beside it.
  As many as you like, in any order, with words between. Pasted, one takes
  the place of any words selected; put in while some script is being written,
  it goes after that. The × at its corner takes it out; so does Backspace at
  the start of the text after it (or Delete at the end of the text before it),
  which picks it out the first time and takes it out the second. Picked out,
  Ctrl+C copies it, and Ctrl+X takes it out to paste somewhere else. ↑ and ↓
  go from the text above one to the text below it.
- What's half written, whether a comment, a reply or a change to one, is there
  again after a look at the cards or at another draft, though it isn't saved
  with the project. With a new one half written, starting another goes back to
  it, and says to post it or cancel it first.
- Each comment is a card in the margin right of the page, with the notes,
  level with the text it's on, which is marked in yellow. The one picked out
  (a click on it, or the caret in its text) or being written is always level
  with its text, which is marked more strongly; the cards around it, notes
  too, move up and down out of its way. Cards show who wrote them, when, the
  comment and its replies.
- A click picks out one card at a time, note or comment (a comment on a note
  is picked out with its note). Pointing at a card marks what it's on as
  strongly as picking it out does. A card picked out or started is scrolled to
  if it isn't all in sight, and what's being written stays in sight as it
  grows, down to its buttons.
- Script in a comment reads as it would on the page. Its copy button, or some
  of it selected and Ctrl+C, copies it, and Ctrl+V in the script puts the
  lines in with their elements: that's how a change suggested in a comment
  gets into the script, as much or as little of it as you want. Nothing in a
  comment changes the script by itself, and there's nothing to accept or
  reject. A picture opens bigger with a click (Esc, its Close button or
  another click closes it); a song plays in its player.
- Pictures and songs copy too, to paste into any comment, reply or note,
  this project's or another's. Each has a copy button, at its foot; or drag
  over it, with whatever words, script and pictures are round it, and Ctrl+C
  copies the lot, in order (a picture or a song selected has a ring round
  it). Ctrl+C also copies a picture opened bigger, or the one just closed.
  Pasted into a program that isn't Scenery, a song is its link, and a picture
  is a picture where the program takes them from web pages.
- The draft's comments go with its text as you write: text typed inside
  the part commented on is in it, text typed just before or after isn't.
  If all of it is deleted, the card says so ("The text it was on is gone:
  “...”") and stays until it's dealt with.
- On the card picked out: **Reply** (Ctrl+Enter posts it; a reply can have
  script, pictures and songs too). One half written is there again when its
  card's picked out again, until the page is closed. ⋯ on a card edits it,
  **Resolve**s it (**Reopen**s it once resolved) or deletes it; it shows on
  the card picked out, as the pointer or the keyboard comes to a card, and
  always on a resolved one (and with no pointer that can hover, on every
  card); replies can be edited and deleted from their own ⋯. After an edit,
  the keyboard is back on the ⋯ it began from. Each of these is a change to
  the draft that Ctrl+Z on the Script tab takes back.
- Resolved comments are hidden to begin with. Comments → **Show resolved**
  shows them in green: a green bar down the card's side, a green tint and a ✓
  Resolved badge, and the text they're on marked in green, more strongly when
  picked out. Comments → **Show comments** hides the margin and the marks
  altogether, giving the page its room. Show comments is on to begin with and
  Show resolved off; both are remembered in this browser.
- The Comments button counts the draft's open comments.
- Everyone is **Guest**, and nobody is asked for a name: each browser is a
  guest of its own, so the project knows which guest wrote what, ready for
  accounts (see File format).

### Notes
- The writer's own, for what goes with the script but isn't in it: a
  picture of a place, a song for a scene, a thought for later. A note says
  anything a comment can (words, script, pictures, songs on Spotify, put
  in the same way).
- A note is on some of the text, or on a whole element (a scene heading,
  a line of action, a character's speech...): select some text and press
  **Ctrl+Alt+N** (or the note button beside the selection, the first of
  the two there, or Notes → Note); with nothing selected, it's on the whole
  element the caret is in. **Add note** or Ctrl+Enter posts it; Esc or
  Cancel leaves it unwritten, and one half written is kept as a comment is.
  An empty line can't have a note. What you're writing just says **Note**
  until you start; a note's card has no title, only the note's mark and its ⋯.
- Notes are violet cards in the margin right of the page, with the comments.
  The card picked out or being written, of either kind, is put level with what
  it's on first, then the notes, and the comments go where those leave room.
  Each has a dotted line from just right of the text, level with what it's on,
  to its card; the note picked out (a click on it, or the caret in what it's
  on) or pointed at has a stronger line, and its text is marked more strongly.
  Text a note is on is marked in violet; a note on a whole element is marked
  only while it's picked out or pointed at.
- A note on a whole element stays on all of it as it's written; one on
  some text goes with it as a comment does, and says so if it's gone.
- ⋯ on a note edits it, **Comment**s on it, or deletes it. A comment on a
  note is a comment like any other, just under the note, saying it's on a
  note; the note shows how many comments are on it. Deleting a note deletes
  its comments too (it asks first, if it has any); Ctrl+Z on the Script tab
  puts them back.
- Notes → **Show notes** hides the margin, the lines and the marks; it's on
  to begin with, and remembered in this browser. The Notes button counts
  the draft's notes.
- Each draft has its own notes; **New draft** copies them.

### Importing a draft
- For sending the project out to be read: someone opens a copy of the
  `.scenery` file in Scenery, adds notes and comments, and sends it back.
  **Import new draft…** in the drafts menu (the same one as for a script,
  or the file dropped on the page) takes that copy, and each draft chosen
  from it comes in as **a new draft** at the end, its notes, comments and
  replies with it, even one that looks the same as a draft here: nothing
  is laid over the drafts you have. It's named for where it's from if
  this project has a draft of that name ("Draft 1 (Back from Len)"), or
  just as its file is if that has the draft's name in it already, as one
  exported by itself does ("Heist - Draft 1"). You compare them and copy
  over what you want.
- A copy with one draft comes straight in, and says so ("Imported “Back
  from Len.scenery” as a new draft, “Draft 1 (Back from Len)”"). One with
  more asks which, in a short list headed with the file's name: **All 3
  drafts**, ticked, then each draft, ticked too, with the name it'll have
  here if that's another, and what's on it ("Draft 1 as “Draft 1 (Len)” ·
  2 comments"). Untick some, or All for none; **Import 2 drafts** says how
  many.
- Importing brings in what's chosen as one change that Ctrl+Z on the
  Script tab takes back, and goes to the first draft it brought in.
  Nothing here is taken out or written over, and a locked draft is no
  different: what comes in is new drafts beside it.

### Comparing drafts
- **Compare drafts…** in the drafts menu shows two drafts side by side,
  over the whole window: the draft you're on and the one before it, with a
  picker over each side (Older, Newer) to compare any two.
- Screenplays are rewritten a scene at a time, so it compares scene by
  scene, not word by word: each scene of the newer draft is shown beside
  the same scene in the older one, found by its heading and what's in it,
  wherever it was. A scene's header says what became of it:
  **Rewritten**, **New**, **Cut** (OMITTED beside it, as a revised script
  marks it) or **Moved from** another place. The summary at the top counts
  them.
- In a scene rewritten, its lines are lined up, the same lines level on
  both sides; lines changed, put in or taken out are tinted, and starred
  in the newer draft's margin as revision pages mark them. Nothing is
  marked word by word.
- Runs of scenes that are the same fold into a bar ("Scenes 4–9: the same
  in both"); a click unfolds them. **Previous** and **Next** go from one
  change to the next.
- Each side reads as the script does, in its format. A scene's copy button,
  or lines selected on one side and Ctrl+C, copies them, and Ctrl+V in the
  script puts them in with their elements. Esc (or ×) goes back to the
  script.

### Undo
- Every change (on the Cards tab: create, edit, move, colour, delete; on
  the Script tab, any change to the script) can be undone and redone with
  Ctrl+Z / Ctrl+Y (or Ctrl+Shift+Z) for the whole session, up to 500 steps
  on each tab. Undo history is not saved in the file.
- Each tab has its own history: Ctrl+Z on the Cards tab never takes back
  something done on the Script tab, and the reverse. Renaming the project
  goes in the history of the tab it was renamed on.
- On the Script tab each draft has its own history, so Ctrl+Z never takes
  back a change to another draft. Notes, comments, replies and importing a
  draft are steps in it too; making a new draft and deleting one aren't
  undone.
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
- On start: **New project** and **Open project…** in a painted scene, and
  below it **Your projects**: every project kept in this browser, each a small
  picture of it over its title, what it holds and its file's name (**17 cards
  · 34 pages · Heist.scenery**: only the parts with something in them, or
  **Empty**; **No file yet** if it has no file; **In this browser** where the
  browser can't write files), and when it was last changed. Only the file's
  name: a web page isn't told which folder a file is in, so a full path can't
  be shown here or in the top bar. The last one opened comes first, labelled
  **Last opened**; the rest follow, most recently changed first. (If that
  project has since been removed, none is labelled.) Click one to open it. The
  button in its corner takes a project off the list (**×** for one with a
  file, a bin for one that's only in this browser); it shows when you point at
  the project or reach it with the keyboard, and always on a touch screen.
  That asks first: a project with a file only leaves the list (the file stays
  where it is); one without is gone for good.
- A project's picture is drawn from the project: its first cards in the
  timeline's order and colours, a new row from each divider (the scratch
  area's cards if the timeline has none), and the first lines of the script,
  from the draft it was left on. An empty project is a blank page. With no
  projects yet, the scene fills the window, the app's name standing in it and
  the two buttons under that.
- The website and the page opened from disk are different addresses to the
  browser, so each has its own list of projects.
- **New project** starts "Untitled" (or "Untitled 2"...) straight away; no
  dialog, and its title is left alone until you click it to rename it. It has
  no file until you first save it.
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
- The **File** menu is the project's: New project, Open project…, Save,
  Save As…, Revert to saved. The beat sheet prints from the Cards menu,
  the script from the drafts menu (see Print and export).
- Clicking the app's name, **Scenery**, at the top left closes the project
  and goes straight back to the start screen; what's waiting is saved
  behind it, without holding the click up. With a banner showing (saving
  has stopped), it stays on the project until it's saved what it can, since
  leaving may first ask about changes that would be lost.
- The project's title stands out in the top bar: bigger and bolder than the
  buttons beside it, and set apart from them by a thin rule. Click it to
  rename the project (undoable); its box grows with what's typed in it.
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

- The start screen says so in one line: beside **Your projects**, or under the
  buttons when there are none yet.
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
- **Light** (to begin with) or **Dark**, switched by the sun-and-moon switch
  at the right of the top bar, and in the start screen's top right corner: a
  knob over the sun for day, over the moon for night. On the start screen the
  scenery changes with it: the sun goes down behind the hills and the moon
  comes up, or the other way round. Remembered in this browser; other open
  tabs switch too. Only colours change: cards keep their size and place in
  both.
- Someone who had the old Sketch theme (since taken out) gets Light, which
  is white like it was. Someone who chose Dark keeps it.
- The beat sheet and the script print the same either way.
- In one of Windows' contrast themes the app is in that theme's few colours
  instead: what's on or chosen is in its highlight colour, and a card's own
  colour is a strip along its top.

### Tooltips, menus, dialogs and movement
- Resting the pointer on a button says what it does, with its keys if it has
  any: after about half a second, then at once along a row of them. On
  anything else that has something to say (a card whose text is cut off), a
  second. Never where it would only repeat what can already be read there.
- A menu opened with the keyboard (Enter or ↓ on its button) has the
  keyboard: ↑ ↓ go through it, Esc puts it back on the menu's button, Tab
  closes it and goes on. Opened with a click, it leaves the keyboard where it
  was: in the script, say. So do a banner's buttons and those in the bars
  along the top (the zoom, the tab it's on, light and dark, one that's off):
  what's typed next still goes in the script, and Enter writes on the card
  selected instead of pressing the button again. The project renamed from the
  Script tab, it's back in the script too.
- The second click of a double click does nothing to what has only just come
  up under the pointer: the project just opened from the list, a dialog, the
  script where a menu was. So a double click where one would do does no harm.
- A dialog closes with Esc, its × or a press outside it. While one is open
  the keyboard is the dialog's: Tab goes round what's in it, and nothing
  typed reaches what's behind it. Once it's closed, the keyboard (and the
  caret in the script) is back where it was.
- What can't simply be put back is asked about first, in a dialog that names
  what would go: deleting a draft, or a note that has comments; taking a
  project off the start screen; leaving while the latest changes couldn't be
  kept. The button says what it does ("Delete draft"). It opens with the
  keyboard on **Cancel**, so an Enter pressed in passing loses nothing.
- What moves, moves briefly, to show what changed: a menu or dialog opening,
  the cards beside the script making room for the one picked out. The one
  thing that moves by itself is the scenery on the start screen, which slides
  into place once as the page opens, in under a second. With "reduce motion"
  set on the computer, nothing does.

### Print and export
Ctrl+P, and printing from the browser's own menu, print what the tab
showing prints. The browser's own headers and footers (date, file path) are
left off: the page sets its own margins.

For the **cards**:
- **Print beat sheet…** (Cards ▾ at the start of the Cards tab's bar, or
  Ctrl+P on the Cards tab) goes straight to the browser's print dialog,
  where you can print or choose "Save as PDF", showing the **beat sheet**:
  the title, date and scene count, then each divider with its numbered
  scenes: colour dot, then the card's text, line by line. Only the timeline
  prints, not the scratch area. 12 scenes fit easily on one page; a long
  story runs on, with margins on every page, and a divider goes over with
  the scene after it.
- With no scenes in the timeline it says there's nothing to print.

For the **script**, the drafts menu (‹ Draft 2 ▾ ›) has, for the draft
you're on, its title page always first (hidden on the Script tab or not):
- **Print…** (Ctrl+P on the Script tab): the browser's print dialog, showing
  the title page and the script's pages as laid out above, on US Letter;
  choose "Save as PDF" there for a PDF. Bold, italic and underline print as
  they show.
- **Export…** asks which kind of file, each named with what it's for (the
  kind last used in this browser has the keyboard, so Enter exports to it
  again); a click on one exports it:
- **Final Draft** (`.fdx`): Final Draft's own file format, which most
  screenwriting programs open too. Each line goes in as a paragraph of its
  element (the opening transition as General, which Final Draft puts at the
  left), and the title page as Final Draft keeps one; Final Draft lays out
  its own pages, spacing, (MORE) and (CONT'D).
- **Fountain** (`.fountain`): the plain-text screenplay format that many
  screenwriting programs open. Lines Fountain would take for something else
  are marked as what they are (`.` before a heading that doesn't start INT.
  or EXT., `!` before action that looks like a heading, `@` before a name it
  wouldn't know as one, `>` before a transition that doesn't end in TO:; the
  opening transition goes as action, at the left), and the automatic
  (CONT'D)s are written in, since Fountain doesn't add them. The title page
  goes at the top as Fountain's keys (Title, Credit, Author, Source, Draft
  date, Contact). Bold, italic and underline go as Fountain's `**`, `*` and
  `_`, except in headings, names and transitions, which go as plain text;
  Final Draft keeps them as its own.
- **Word** (`.docx`): a Word document laid out as the printed script, each
  element a paragraph style of its own (Scene Heading, Action, Character,
  Parenthetical, Dialogue, Transition, Shot) in Courier New 12pt on US
  Letter, with the same margins and spacing, a scene heading or a name kept
  with what follows it, the page number at the top right from page 2, and
  the title page as its own first page. Word lays out its own pages, so
  (MORE) isn't written; the automatic (CONT'D)s are.
- **Scenery** (`.scenery`): a new project with only this draft in it, to send
  out to be read, say, or to go on from: its script, title page, notes and
  comments (resolved ones too), as they are, and still locked if it is. It
  has the project's title, since that's on the title page, but not its
  cards. It opens on the Script tab, and comes back in as Importing a draft
  says.
- Chrome shows its Save dialog, suggesting the project's title
  (`Heist.fdx`), and for a Scenery file the draft's name after it
  (`Heist - Draft 2.scenery`), so that it isn't taken for the project's own.
  The project carries on in its own file; if that's the one chosen, it's
  left as it was, and a banner says to export under another name. Firefox
  and Safari download the file.
- With nothing in the script, each says there's nothing to print or export.
- No scene numbers or revision marks (see Out of scope).

### Title page
- **Title page…** in the drafts menu (or a click on the title page, before
  page 1): the title (the project's own, so changing it here renames the
  project), the credit, who wrote it (a name to a line), what it's based on,
  contact details and the draft, laid out as the page has them; beside them,
  the page as it prints, the lines of the box being typed in lit up (left
  out where the window's too narrow).
- What's in a box is what prints, and an empty box prints nothing: no
  made-up examples stand in for what you'd type. The one thing filled in is
  the credit, **Written by**, since a name on a title page always has one
  over it: change it (Screenplay by, Story by...), or empty it and it's
  Written by again. It shows only with a name under it. **+ Today's date**,
  by Draft, adds today's date as a line of its own (greyed out once it's
  there).
- Whether it shows on the Script tab isn't asked here: that's Script →
  **Show title page**, which only hides it on screen.
- Save (or Ctrl+Enter) keeps it as one change to the script, which Ctrl+Z
  on the Script tab takes back; Cancel or Esc leaves it as it was.
- The script always prints and exports with the title page in front of it,
  even with only the title on it, whether it's shown on the Script tab or
  not. It's laid out as a screenplay's is: the title in capitals a third of
  the way down, centred, with the credit and the names under it and the
  source four lines under them; contact details at the bottom left and the
  draft at the bottom right, both ending 1" from the bottom. No page number,
  and the script's pages count from 1 after it.

### Importing a script
- **Import new draft…** in the drafts menu, or a file dropped onto the script's
  page, reads a screenplay written in another program in as **a new
  draft**, at the end, named after the file ("Brick", or "Brick 2" if a
  draft has that name), and you're on it; nothing's asked, and no draft
  is replaced, a locked one neither. Ctrl+Z on the Script tab takes it out
  again and goes back to the draft you were on. The one exception: a draft
  with nothing in it at all (no script, notes or comments: a new
  project's) takes the script itself, rather than staying empty beside it.
- The same Import new draft… takes a `.scenery` file too: its drafts come in as
  Importing a draft says.
- **Final Draft** (`.fdx`): each paragraph comes in as a line of its
  element (General, act breaks and others as action; both speeches of dual
  dialogue, one after the other), and its title page.
- **Fountain** (`.fountain`, `.spmd`): the title page's keys, then each
  element as Fountain knows it, by its place and capitals or by its mark.
  Notes, the boneyard, sections and synopses are left out; bold, italics and
  underlining come in as they are.
- **Word** (`.docx`): each paragraph comes in as a line, its element known
  by its style's name (Scene Heading, Action, Character, Parenthetical,
  Dialogue, Transition, Shot, as Word's screenplay templates, Scenery's own
  export and most programs name them; a style based on one of those counts
  as it); else, in a script set out by hand with indents and tabs, by how
  far in it starts, as text is read (below); else by its capitals and
  place, as Fountain reads a line, with or without empty paragraphs between
  elements. Capitals a style puts on come in as capitals; bold, italic and
  underlining marked on the text come in as they are; deleted (tracked) and
  hidden text is left out. The title page is the first page, if the script
  starts on a page after it; else what's before the first scene heading,
  if a credit ("Written by") is among it. An older Word file (`.doc`), or
  one with a password, says to save it as `.docx` first.
- **Text** (`.txt`): laid out as a screenplay (copied out of a PDF, or
  saved as text by another program), each element is known by how far in
  it starts; page numbers, (MORE), CONTINUED and the scene numbers of a
  shooting script are left out, a speech broken over a page is joined back
  up, and a title page at the top is read too. Text that isn't laid out is
  read as Fountain, which plain screenplay text usually is.
- Lines a paragraph was wrapped onto join back into one line, as the
  Script tab wraps it itself.
- The title page comes in with it, if the file has one (else the new draft
  has the title page of the draft you were on, as New draft does); so does
  its title, if the project still has the name a new one gets ("Untitled").
- A name with a (CONT'D) written after it, as other programs write them
  in, comes in without it where the script adds its own (see Pages).
- A PDF or anything else it can't read says so, and what to do instead
  (save it from its program as Final Draft, Fountain or Word), and changes
  nothing.

### Keyboard
On both tabs:

| Keys | Action |
|---|---|
| Ctrl+S | Save to the project's file (the first time, choose the file). In Firefox and Safari: download a copy |
| Ctrl+O | Open project |
| Ctrl+Shift+S | Save As (Chrome and Edge) |
| Ctrl+P | Print the beat sheet, or the draft you're on (with its title page) |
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
| Tab | Add a card or divider where the pointer is (over the timeline or scratch area): type to search, Enter to add |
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
| Ctrl+B / Ctrl+I / Ctrl+U | Bold / italic / underline what's selected (with nothing selected, what's typed next) |
| Ctrl+F | Find in the script: Enter the next, Shift+Enter the one before, Esc closes it |
| Ctrl+wheel / Ctrl+0 | Zoom the page / back to 100% |
| Ctrl+Alt+M | Comment on the selection (or the caret's line) |
| Ctrl+Alt+N | A note on the selection (or the whole element the caret's in) |
| Ctrl+Enter / Esc | In a comment, reply or note: post it / leave it unwritten |

On a Mac, Ctrl+Alt+M and Ctrl+Alt+N are ⌘⌥M and ⌘⌥N.

## File format

A project file is `Title.scenery`: readable JSON, marked `"format":
"scenery"`. The file dialogs show only `.scenery` files. The app was first
called "Scene Cards", and what the browser stores keeps that name on
purpose: its database (renaming it would lose every project kept there), the
Auto save setting and the folder the file dialogs remember.

```json
{
  "format": "scenery",
  "version": 5,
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
  "drafts": [
    {
      "id": "d1",
      "name": "Draft 1",
      "made": "2026-12-01T09:00:00.000Z",
      "titlePage": { "credit": "", "authors": "Maya Reyes", "source": "", "draft": "First draft", "contact": "maya@example.com" },
      "script": [
        { "type": "scene", "text": "INT. DINER - NIGHT" },
        { "type": "action", "text": "Rain on the windows." },
        { "type": "character", "text": "Maya" },
        { "type": "dialogue", "text": "He's not coming." }
      ],
      "notes": [
        {
          "id": "n_2w3e4r5t6y7u8i9o0p1a",
          "element": true,
          "from": [0, 0],
          "to": [0, 18],
          "quote": "INT. DINER - NIGHT",
          "body": [
            { "type": "text", "text": "This place, at night:" },
            { "type": "image", "src": "data:image/webp;base64,UklGRk...", "alt": "Diner", "width": 1600, "height": 1067 },
            { "type": "spotify", "url": "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC" }
          ]
        }
      ],
      "comments": [
        {
          "id": "k_8f2m1q0z9x7c6v5b4n3a",
          "by": "p_3k9x0q2m7a1b5c8d4e6f",
          "at": "2026-12-02T10:15:00.000Z",
          "status": "open",
          "note": null,
          "from": [3, 0],
          "to": [3, 16],
          "quote": "He's not coming.",
          "body": [
            { "type": "text", "text": "Too blunt? Maybe:" },
            { "type": "script", "lines": [
              { "type": "dialogue", "text": "He said he'd come." }
            ] }
          ],
          "replies": [
            { "id": "r_5t4r3e2w1q0p9o8i7u6y", "by": "p_7h6g5f4d3s2a1z0x9c8v", "at": "2026-12-03T08:00:00.000Z", "body": [{ "type": "text", "text": "Agreed." }] }
          ]
        }
      ]
    }
  ],
  "people": { "p_3k9x0q2m7a1b5c8d4e6f": { "name": "Guest" }, "p_7h6g5f4d3s2a1z0x9c8v": { "name": "Guest" } },
  "deleted": ["d_0a9s8d7f6g"],
  "view": { "split": 0.45, "pan": { "x": 0, "y": 0 }, "zoom": 1, "timelineZoom": 1, "tab": "script", "groups": [["script"], ["cards"]], "sideSplit": 0.5, "scriptZoom": 1, "draft": "d1" }
}
```

(The app writes `titlePage` and `view` over several lines.)

A card is its `text` and `color`.

`drafts` are the script's drafts, in the order the menu lists them. Each
has an `id`, its `name`, when it was `made`, its `titlePage`, its
`script`, its `notes` and its `comments`.

`script` is the screenplay, a line of the file for each of its lines: the
element (`scene`, `action`, `character`, `parenthetical`, `dialogue`,
`transition` or `shot`), the text as typed, and, if any of it is bold,
italic or underlined, its `style`: a digit for each character of the text,
adding 1 for bold, 2 for italic and 4 for underline (`"3300"`: the first two
bold and italic). A draft that's locked has `"locked": true`. Capitals, a
parenthetical's brackets and the automatic (CONT'D)s are added when it's
shown, so they're only in the text if you typed them. A line of an element
the app doesn't know opens as action.

`titlePage` is the script's title page, each part as typed (several lines
where it has several): `credit` (empty for Written by), `authors`,
`source`, `draft` and `contact`. Its title is the project's `title`.

A note or comment is on its draft's text `from` one place `to` another,
each `[line, offset]`: the line of the script (from 0) and how many
characters into it. A note with `element` true is on the whole of the
element its `from` is in. `quote` is the text it was put on, to say what
it was if that's deleted. A comment's `note` is null, or the id of the note
it's on (its `from` and `to` are then where the note is, and its `quote`
empty). `status` is `open` or `resolved`. A comment's `by` is who wrote
it (an id in `people`) and `at` when, and so are a reply's. Notes are the
writer's own, so they say neither; several on the same text are in the
order they were written.

What a note, comment or reply says is its `body`: blocks, in order, each
`text` (some words, as typed), `script` (lines, as in `script`), `image`
(a picture, its `src` the picture itself as a `data:` address, never a
link to one elsewhere; its `alt`, and its size in pixels) or `spotify`
(the `url` of a song, album, playlist, artist, episode or show on
`open.spotify.com`). A block the app doesn't know, or a picture that isn't
one, is left out.

`people` is everyone who has written a comment or a reply, by id, with a
name; anyone else in it is left out when the file opens. Until there are
accounts every name is `"Guest"`, and the id is made for each browser the
first time it's needed (and kept there); an account would give a person a
name, and the file a place for it, without changing anything else. `deleted`
lists the ids of drafts deleted, so that undoing a step from before one
went, here or in another tab with the same project open, doesn't bring it
back.

Every file is saved as version 5, from 20 December 2026, when drafts came
in. A file of an earlier version doesn't open any more: the app says it
was saved by an early version. Versions of the app from before drafts
can't open version 5 files: they say it was saved by a newer version.

`view` is where you were looking: `split` is the timeline's share of the
height, `pan` and `zoom` the scratch area's, `timelineZoom` the timeline's
(a file without it opens at 100%), `tab` the tab showing (side by side,
the side being worked in), `groups` how the tabs are arranged, left to
right (`[["script", "cards"]]` one at a time, `[["script"], ["cards"]]`
side by side; a file without it, or with one that leaves a tab out, has
them one at a time, the script first), `sideSplit` the left side's share of the width side
by side, `scriptZoom` the script page's zoom, and `draft` the draft
you're on (a file without it, or naming one it hasn't, opens on the
newest).

## Out of scope

Collaboration or sync; phone, tablet or touch; notes, characters or
other metadata on cards; regions, stacks or arrows in scratch; named colour
legend; parallel storyline lanes; a deleted-cards bin; exporting cards to
Markdown or images; printing index cards; comments on cards.

For the script: importing PDFs (copy their text into a `.txt` file instead),
older Word files (`.doc`) or other programs' own formats; scene numbers;
revisions (coloured pages, locked page numbers, marks in the margin); dual
dialogue; act breaks or sections in the script; an outline or mind map;
statistics and reports; A4 paper; a spell check of its own (the browser's
does the job).

For drafts, notes and comments: accounts, sign-in and names (everyone is
Guest); working on the same copy at the same time (notes and comments
travel in the file, and come back with Import new draft…); comparing two
drafts word by word, or merging one into another (copy what you want
across); accepting or rejecting a suggestion; notifications, mentions and
assigning a comment to someone; notes and comments printed or exported;
video, audio files and players other than Spotify's in notes and comments.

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
- Typing in the script with a real input method that composes characters
  (Japanese, Chinese, Korean), and with dead keys (é, ñ): the tests stand in
  for one, in Chrome.
- Ctrl+Alt+M and Ctrl+Alt+N reach the app, not the browser or Windows; on a
  keyboard with AltGr (which Windows treats as Ctrl+Alt), AltGr letters
  still type as usual in the script.
- How the marks of comments and notes look on the text, in Firefox and
  Safari (where an older one can't mark text this way, comments and notes
  still work, unmarked).
- Copying and pasting in Safari, cards, script and what comments say: the
  tests can't there, and in Firefox can't check that script keeps its
  elements, or that words, pictures and songs dragged over in a comment all
  come.
- A Spotify song in a note or comment, with a real Spotify account: it
  plays in the card (the tests stand in for Spotify's player), signed in or
  not, and the website's `Content-Security-Policy` lets its frame load; and
  words selected by dragging go on over the player.
- A picture copied from a comment and pasted into another program (Google
  Docs, Word, Mail).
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
- The start screen opening on an iPhone: the hills slide up whole, with no
  dark square in the middle. (Safari draws what moves its own way, which the
  tests can only guard against, in Chrome.)
- Middle-drag with your mouse moves the scratch area, without Windows'
  middle-click scrolling taking over.
- In Firefox itself (the tests run in a test build of it, with no window):
  New project, Open project…, Ctrl+S downloading a copy,
  opening it from the list after closing Firefox; the shortcuts above, and
  Ctrl+Shift+S (Firefox's own screenshot key; it downloads a copy too);
  Ctrl+wheel zooms the scratch area, not the page; the beat sheet and the
  script without Firefox's own headers and footers; writing in the script
  (Firefox edits text a little differently); exports downloading; one
  prompt about keeping data, on the first New project.
- In Safari, the same (the tests run in WebKit, what it's made on, on
  Windows). Safari clears a website's stored data after seven
  days of using Safari without visiting it; adding Scenery to the Dock (File →
  Add to Dock) exempts it.
