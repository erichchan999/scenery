# Bug log

Bugs found in Scenery by a nightly run that inspects `main`, each with code
that reproduces it. Dates are Sydney's. A weekly task fixes the ones that keep
occurring.

**Severity.** High: work is lost, or the app can't be used. Medium: a wrong
result in ordinary use. Low: a wrong result in rare use, or one that's
easily put right.

**Running a reproduction**, from the repository's root on this branch, after
`npm ci`. Each checks what *should* happen, so it fails while its bug is there
and passes once it's fixed (tests called "a control" pass either way):

```sh
npx vitest run --config bug-search/repro/vitest.config.ts BUG-NNN      # *.test.ts
npm run build                                                          # before any *.spec.ts
npx playwright test --config bug-search/repro/playwright.config.ts --project=chrome BUG-NNN
```

| ID | Title | Severity | Status | Nights seen | Last seen |
|---|---|---|---|---|---|
| [BUG-001](#bug-001) | Ctrl+Z on one tab wipes later work on the other, after a version from outside was loaded | High | Open | 7 | 2027-01-03 |
| [BUG-004](#bug-004) | Undoing an import of several drafts loses what's been written in the others since, and redo doesn't bring it back | High | Open | 6 | 2027-01-03 |
| [BUG-009](#bug-009) | After a card is dragged, Ctrl+S in a browser that can't write files downloads nothing, but shows as saved | Medium | Open | 5 | 2027-01-03 |
| [BUG-012](#bug-012) | The start screen left open in one tab says a project has nothing unsaved when it has, and removing it loses that | Medium | Open | 4 | 2027-01-03 |
| [BUG-019](#bug-019) | Exported to Word, a title page with a line too long for one row spills on to a second page | Medium | Open | 3 | 2027-01-03 |
| [BUG-026](#bug-026) | Ctrl+\ with a comment half written puts the keyboard in the script, where what's typed next replaces the words commented on | Medium | Open | 2 | 2027-01-03 |
| [BUG-029](#bug-029) | Closing Compare drafts with a comment half written puts the keyboard in the script, where what's typed next replaces the words commented on | Medium | Open | 1 | 2027-01-03 |
| [BUG-002](#bug-002) | Skin-toned, flag and family emoji are counted 2 to 4 times too wide, so print and screen break lines differently | Low | Open | 7 | 2027-01-03 |
| [BUG-005](#bug-005) | Undoing a rename of the project takes back a later rename made on the other tab | Low | Open | 6 | 2027-01-03 |
| [BUG-006](#bug-006) | A comment on a note can cut the note's words off in the middle of an emoji, showing "�" | Low | Open | 6 | 2027-01-03 |
| [BUG-007](#bug-007) | Compare drafts says a scene was moved when one of two identical scenes was cut or added | Low | Open | 6 | 2027-01-03 |
| [BUG-008](#bug-008) | A bold, italic or underlined name shows plain on screen where its speech goes over a page, but prints marked | Low | Open | 6 | 2027-01-03 |
| [BUG-010](#bug-010) | Words left selected in the top bar or a notice keep Ctrl+C, Ctrl+X and Ctrl+V from a card clicked since | Low | Open | 5 | 2027-01-03 |
| [BUG-011](#bug-011) | A card deleted while Shift+drag draws a box is counted as selected again, though it's gone | Low | Open | 5 | 2027-01-03 |
| [BUG-013](#bug-013) | With a file changed in two tabs, "Keep mine" asks again, blaming another program | Low | Open | 4 | 2027-01-03 |
| [BUG-014](#bug-014) | In Firefox and Safari, opening the same file again keeps a second copy if the first was only looked at | Low | Open | 4 | 2027-01-03 |
| [BUG-015](#bug-015) | A change taken back with Ctrl+Z still shows as not in the file, with Revert to saved on | Low | Open | 4 | 2027-01-03 |
| [BUG-016](#bug-016) | A look at the project in another tab comes back as a change: nothing to redo any more, and a Ctrl+Z that does nothing | Low | Open | 4 | 2027-01-03 |
| [BUG-020](#bug-020) | Typing over what's selected up to a page break leaves a line break on screen that isn't in the script | Low | Open | 3 | 2027-01-03 |
| [BUG-021](#bug-021) | A triple-click in a paragraph that goes over a page selects only the part on that page | Low | Open | 3 | 2027-01-03 |
| [BUG-022](#bug-022) | → and ← stick at a page break inside a paragraph, needing three presses more | Low | Open | 3 | 2027-01-03 |
| [BUG-023](#bug-023) | "+ Today's date" is greyed out when another date ending the same way is in the box | Low | Open | 3 | 2027-01-03 |
| [BUG-024](#bug-024) | After a tab is dragged, the first tab chosen with Enter or Space isn't | Low | Open | 3 | 2027-01-03 |
| [BUG-025](#bug-025) | A parenthetical written without its brackets shows without them, but prints with them | Low | Open | 3 | 2027-01-03 |
| [BUG-027](#bug-027) | In a comment or note with something put in it, ↑ and ↓ leave a paragraph of several rows instead of going up or down a row | Low | Open | 2 | 2027-01-03 |
| [BUG-028](#bug-028) | A comment or note being written is cut off at the foot after going side by side | Low | Open | 2 | 2027-01-03 |
| [BUG-030](#bug-030) | An imported title page with no blank line above "Written by" has the credit and the names taken into the title | Low | Open | 1 | 2027-01-03 |
| [BUG-031](#bug-031) | Imported from text, a title page with contact details and the draft on the same rows has both as contact details | Low | Open | 1 | 2027-01-03 |
| [BUG-032](#bug-032) | Bold inside italics in an imported Fountain file leaves asterisks in the script, and some of it unmarked | Low | Open | 1 | 2027-01-03 |
| [BUG-033](#bug-033) | A Fountain title page comes in as action, all of it, if its first key isn't one Scenery has a place for | Low | Open | 1 | 2027-01-03 |
| [BUG-034](#bug-034) | Imported from text, a scene numbered with the letter first (A12) comes in as action, its number and all | Low | Open | 1 | 2027-01-03 |
| [BUG-003](#bug-003) | A new comment or note half written is lost if its margin is hidden, or the draft locked | Low | Unverified | 7 | 2027-01-03 |
| [BUG-017](#bug-017) | Allow saving, after permission was refused, leaves an old version open if the file was changed outside | Low | Unverified | 4 | 2027-01-03 |
| [BUG-018](#bug-018) | The script's page, made smaller to fit side by side, stays that size once the project's been closed and opened again | Low | Unverified | 4 | 2027-01-03 |

## Open

### BUG-001

**Ctrl+Z on one tab wipes later work on the other, after a version from outside was loaded**

- **Severity:** High (script or cards vanish without a word, and that's saved a moment later)
- **Status:** Open
- **Where:** `src/store.ts:399` (`replaceBoard`), `src/store.ts:278` (`apply`), `src/store.ts:255` (`applyDraft`)
- **First seen:** 2026-12-28, `94f80ea`
- **Last seen:** 2027-01-03, `9473640`
- **Nights seen:** 7

**What goes wrong.** When the project changes somewhere else (in another
browser tab, or its file on disk), or on Revert to saved, the app loads that
version as one undo step, in the history of whichever tab is showing. The step
covers the whole project. Work done afterwards on the *other* tab, or on
another draft, is in a different history; undoing the load puts the whole
project back to before it, and that work goes too.

1. Open a project in two browser tabs, both on Cards.
2. Add a card in the second. Go back to the first: it picks the change up.
3. In the first, go to the Script tab and write something.
4. Go to the Cards tab and press Ctrl+Z.

**Expected.** The other tab's card goes; the script stays. SCOPE.md, "Undo":
"Ctrl+Z on the Cards tab never takes back something done on the Script tab,
and the reverse", and "On the Script tab each draft has its own history, so
Ctrl+Z never takes back a change to another draft."

**Actual.** The script written in step 3 is gone as well, and Ctrl+Y on the
Cards tab doesn't bring it back. (Until the page is closed, Ctrl+Z and then
Ctrl+Y on the *Script* tab does, but nothing says so.) The reverse happens
too: loaded with the Script tab showing, Ctrl+Z there takes back later changes
to the cards.

**Reproduce**

```sh
npx vitest run --config bug-search/repro/vitest.config.ts BUG-001
npm run build && npx playwright test --config bug-search/repro/playwright.config.ts --project=chrome BUG-001
```

4 of the 5 unit tests fail (`expected [ '' ] to include 'Written since.'`), and
the browser test fails with the script empty
(`Expected substring: "INT. DINER - NIGHT"`, `Received string: ""`).

**Likely cause.** `apply` sets each part of the project that differs between
the step's two ends to what it was, whatever it is now. That's right for
ordinary steps, which only touch their own tab. A loaded version is parsed
afresh, so every part of it is a new object and counts as changed, cards and
every draft's script alike, even where it says the same.

**Suggested fix.** Mark the step `replaceBoard` records, and when it's undone
or redone leave alone any part that isn't still as the step left it: the cards
(`cards`, `timeline`, `scratch` together) unless they're all still the step's,
and a draft unless its `script` is. Tried in a throwaway copy: these
reproductions pass, and so do all 434 of the app's unit tests.

### BUG-004

**Undoing an import of several drafts loses what's been written in the others since, and redo doesn't bring it back**

- **Severity:** High (script, notes or comments vanish without a word, and that's saved a moment later)
- **Status:** Open
- **Where:** `src/store.ts:796` (`imported`), `src/store.ts:228` (`applyList`), `src/store.ts:278` (`apply`)
- **First seen:** 2026-12-29, `9473640`
- **Last seen:** 2027-01-03, `9473640`
- **Nights seen:** 6

**What goes wrong.** Two or more drafts brought in at once from a project file
are one undo step, in the history of the first of them. Undoing it takes out
all of them, even one that's been worked on since; redoing it puts them back
as they were in the file.

1. Drafts menu → Import new draft…, a `.scenery` file with two drafts, both
   ticked. You're on the first.
2. Go to the second (›) and write something.
3. Go back to the first (‹) and press Ctrl+Z.
4. Press Ctrl+Y.

**Expected.** What was written in the second is still there. SCOPE.md, "Undo":
"On the Script tab each draft has its own history, so Ctrl+Z never takes back
a change to another draft." At the least, Ctrl+Y undoes the Ctrl+Z.

**Actual.** After step 3 both drafts are gone, with what was written; after
step 4 both are back, but the second is as it was in the file. (Until the page
is closed, Ctrl+Z and then Ctrl+Y on the *second* draft gets it back, but
nothing says so.)

**Reproduce**

```sh
npx vitest run --config bug-search/repro/vitest.config.ts BUG-004
npm run build && npx playwright test --config bug-search/repro/playwright.config.ts --project=chrome BUG-004
```

2 of the 3 unit tests fail (`expected [ '', 'Ours.' ] to include 'Written
since.'`), and the browser test fails as the second draft doesn't have
`Written since.` after Ctrl+Y.

**Likely cause.** `applyList` takes out every draft that the step brought in,
whatever's been done to it since, and `apply` puts back the copies the step
kept. BUG-001 is also `apply` not looking at what's changed since, but its
suggested fix is only for steps made by `replaceBoard`, so it doesn't fix this.

**Suggested fix.** When an import is undone, keep any draft it brought in whose
own history has something to undo (`draftHistories.get(id)?.undo.length`):
it's been worked on. Redo then finds it already there and leaves it. (Comparing
the draft with the step's copy isn't enough if it's by `===`: a change made and
undone leaves a new object that says the same.) SCOPE.md, "Importing a draft",
says that Ctrl+Z takes the whole import back, so that would need a word about
this. Tried in a throwaway copy: these reproductions pass, and so do all 434
unit tests and the 130 browser tests of drafts and the script.

### BUG-009

**After a card is dragged, Ctrl+S in a browser that can't write files downloads nothing, but shows as saved**

- **Severity:** Medium (no work is lost from the browser, but the backup it
  says was made wasn't)
- **Status:** Open
- **Where:** `src/drag.ts:138` (`onUp`), `src/drag.ts:143` (`cancel`), `src/drag.ts:266` (the `click` listener)
- **First seen:** 2026-12-30, `9473640`
- **Last seen:** 2027-01-03, `9473640`
- **Nights seen:** 5

**What goes wrong.** After a card is dragged, the next click that
isn't made with the mouse is swallowed. Where files can't be written (Firefox,
Safari, Brave), Ctrl+S and Ctrl+O work by the app clicking a link or a file
box itself, so they do nothing.

1. In a browser that can't write into files, open a project's cards.
2. Drag a scene somewhere else in the timeline, or out into the scratch area.
3. Press Ctrl+S.

In any browser, Chrome with files too, a button pressed from the keyboard
(Enter or Space on File, say) does nothing the first time after a drag.

**Expected.** A copy is downloaded. SCOPE.md, "In browsers that can't save into
files": "Ctrl+S (File → Download a copy) saves the project as it is now as
`Title.scenery` ... It clears the dot." Ctrl+O shows the Open dialog.

**Actual.** Nothing is downloaded, and nothing says so; the dot that means
"not in a file yet" goes, as if it had been. A second Ctrl+S does download it.
Ctrl+O shows no dialog the first time.

**Reproduce**

```sh
npm run build && npx playwright test --config bug-search/repro/playwright.config.ts --project=chrome BUG-009
```

3 of the 4 tests fail (the download's `name` is `null` where it should be
`The Last Fare.scenery`, while `says` is `saved`); the one with a card clicked,
not dragged, is a control and passes. It was run in Chrome with its file access
taken away, as `e2e/browser.spec.ts` does; not in Firefox or Safari themselves.

**Likely cause.** Letting go of a card sets `suppressClick`, so that the click
that comes of it doesn't start editing. Where the card dragged has moved in the
page by then, the browser makes no such click, and `suppressClick` stays on
until the next press of the mouse. The next click from anywhere else, `a.click()`
in `download` and `input.click()` in `chooseFile` (`src/fileDialogs.ts`) among
them, is stopped in its place.

**Suggested fix.** Turn it off again just after the button's let go: the click
that comes of it, if there is one, comes before any timer. So
`setTimeout(() => (suppressClick = false))` in `onUp`, and for a drag cancelled
with Esc, on the `pointerup` after it. Tried in a throwaway copy: these
reproductions pass, and so do all
434 unit tests and 366 Chrome tests (with BUG-009's, BUG-010's and BUG-011's fixes in together).

### BUG-012

**The start screen left open in one tab says a project has nothing unsaved when it has, and removing it loses that**

- **Severity:** Medium (work can be lost after being told that nothing would be,
  but it takes two tabs of the browser)
- **Status:** Open
- **Where:** `src/files.ts:428` (`checkOutside`), `src/files.ts:949` (`removeFromList`)
- **First seen:** 2026-12-31, `9473640`
- **Last seen:** 2027-01-03, `9473640`
- **Nights seen:** 4

**What goes wrong.** The start screen's list is read when the page opens, and on
coming back to it from a project, but not on coming back to the page. What it
says of each project, and what it asks before taking one off, is from then.

1. With Auto save off, leave a project that's all saved to its file: the start
   screen shows.
2. In a second tab, open that project, change it, and close it without Ctrl+S.
   The change is kept in the browser, not in the file.
3. Back in the first tab, press the project's ×.

**Expected.** "The file itself stays where it is, but changes not saved to it
will be lost.", as the second tab says. SCOPE.md, "Files": the start screen has
"every project kept in this browser"; and of a project open in two tabs, "a
change in one is picked up on coming back to the other".

**Actual.** "The file itself stays where it is." Press Remove, and the changes
are gone. Also, a project made in the second tab isn't in the first's list until
the page is loaded again.

**Reproduce**

```sh
npm run build && npx playwright test --config bug-search/repro/playwright.config.ts --project=chrome BUG-012
```

2 of the 3 tests fail (`Expected substring: "changes not saved to it will be
lost"`, `Received string: "... The file itself stays where it is. ..."`; and 1
project listed where there are 2); what the second tab says, a control, passes.

**Likely cause.** `checkOutside`, run on coming back to the page, does nothing
with no project open, and `removeFromList` goes by the list as it was drawn.

**Suggested fix.** In `checkOutside`, `refreshList()` if the start screen's
showing; and in `removeFromList`, read the project's record again before asking.
Tried in a throwaway copy, with the fixes for BUG-012 to BUG-017 in together:
these reproductions pass, and so do all 434 unit tests and 366 Chrome tests.

### BUG-019

**Exported to Word, a title page with a line too long for one row spills on to a second page**

- **Severity:** Medium (the exported file, which goes to other people, has a page too many,
  though it's soon put right in Word)
- **Status:** Open
- **Where:** `src/titlePage.ts:72` (`titlePageRows`), used in `src/docx.ts:165` and `src/exportScript.ts:66`
- **First seen:** 2027-01-01, `9473640`
- **Last seen:** 2027-01-03, `9473640`
- **Nights seen:** 3

**What goes wrong.** In a Word document the contact details are put at the foot
of the title page by leaving blank rows above them. The blank rows are counted as
if every line of the page took one row. One longer than 60 characters takes two,
so the page is a row too long, and what's last on it goes over to a page of its
own.

1. Title page…: Based on, `Based on the novel "The Strange Case of the Night Taxi
   and Its Driver" by Len Hart`; and something in Contact.
2. Export…, Word. Open the file.

**Expected.** One title page, as it prints from the app. SCOPE.md, "Print and
export": the Word file has "the title page as its own first page".

**Actual.** Two: the last line of the contact details is alone at the top of the
second. So too with a long title, or a long line in Contact or Draft. (With
nothing at the foot of the page, there's nothing to go over.)

**Reproduce**

```sh
npx vitest run --config bug-search/repro/vitest.config.ts BUG-019
```

2 of the 3 tests fail (`expected 55 to be 54`: the rows it takes, and those there
are); short lines, a control, pass. The files were opened in LibreOffice too: 3
pages where there should be 2.

**Likely cause.** `gap` takes away `t.middle.length` and `bottom.length`, lines
rather than rows. The Final Draft export goes by the same count, so its title page
is likely to do the same in Final Draft; that couldn't be checked here.

**Suggested fix.** Count each line's rows, `wrap(l, 60).length` (`src/paginate.ts`),
for both.
Tried in a throwaway copy, with the fixes for BUG-019 to BUG-025 in together:
these reproductions pass, and so do all 434 unit tests and 366 Chrome tests.

### BUG-026

**Ctrl+\ with a comment half written puts the keyboard in the script, where what's typed next replaces the words commented on**

- **Severity:** Medium (words of the script are written over; it shows, and Ctrl+Z
  brings them back)
- **Status:** Open
- **Where:** `src/components/ScriptTab.tsx:242` (the effect on `[active, arrangement]`)
- **First seen:** 2027-01-02, `9473640`
- **Last seen:** 2027-01-03, `9473640`
- **Nights seen:** 2

**What goes wrong.** Going side by side, or back to one at a time, gives the
keyboard to the script, whatever had it. The script still has the words the
comment is on selected, so the next letter typed takes their place.

1. On the Script tab, select some words and press Ctrl+Alt+M.
2. Write half a comment, then press Ctrl+\ to look at the cards beside it.
3. Go on writing.

**Expected.** The rest goes in the comment. SCOPE.md has Ctrl+\ only arrange the
tabs, and "What's half written" in a comment as there to go on with.

**Actual.** It goes in the script: with "Rain" selected in `Rain on the windscreen.`
and `be snow?` typed, the line says `be snow? on the windscreen.`, and the comment
only its first half. The same with the button at the end of the tab bar, with a
note, and with Ctrl+F's box (there, what's typed goes in at the caret).

**Reproduce**

```sh
npm run build && npx playwright test --config bug-search/repro/playwright.config.ts --project=chrome BUG-026
```

3 of the 4 tests fail (`Expected: "Rain on the windscreen. ..."`, `Received: "be
snow? on the windscreen. ..."`); a comment written straight through, a control,
passes.

**Likely cause.** The effect that runs when the tabs are arranged another way puts
the keyboard in the script unless it's there already, or on a tab. It doesn't look
for a box beside the script that has it. (Seen too: side by side, Tab from the
cards' side to the script's toolbar ends up in the script, as the effect also runs
when the script becomes the side being worked in.)

**Suggested fix.** Leave the keyboard where it is if it's anywhere in the Script
tab: `!scroller.current.closest(".script-pane").contains(document.activeElement)` in
place of `document.activeElement !== ed.root`.
Tried in a throwaway copy, with the fixes for BUG-026 to BUG-028 in together:
these reproductions pass, and so do all 434 unit tests and 366 Chrome tests.

### BUG-029

**Closing Compare drafts with a comment half written puts the keyboard in the script, where what's typed next replaces the words commented on**

- **Severity:** Medium (words of the script are written over; it shows, and Ctrl+Z
  brings them back)
- **Status:** Open
- **Where:** `src/components/Compare.tsx:27` (`close`)
- **First seen:** 2027-01-03, `9473640`
- **Last seen:** 2027-01-03, `9473640`
- **Nights seen:** 1

**What goes wrong.** Closing the comparison gives the keyboard to the script, whatever
had it before. The script still has the words the comment is on selected, so the next
letter typed takes their place.

1. In a project with two drafts, select some words of the script and press Ctrl+Alt+M.
2. Write half a comment, then look at drafts menu → Compare drafts….
3. Press Esc (or ×), and go on writing.

**Expected.** The rest goes in the comment, as it does after any other dialog. SCOPE.md,
"Tooltips, menus, dialogs and movement": "Once it's closed, the keyboard (and the caret
in the script) is back where it was." ("Comparing drafts" says that Esc "goes back to the
script"; that's taken here to say what shows again, not that a half-written comment loses
the keyboard.)

**Actual.** It goes in the script: with "Rain" selected in `Rain on the windscreen.` and
`be snow?` typed, the line says `be snow? on the windscreen.`, and the comment only its
first half. So too with a note, and with Ctrl+F's box (there, what's typed goes in at the
caret). The same harm as BUG-026, from other code: fixing either leaves the other.

**Reproduce**

```sh
npm run build && npx playwright test --config bug-search/repro/playwright.config.ts --project=chrome BUG-029
```

2 of the 3 tests fail (`Expected: "Rain on the windscreen. ..."`, `Received: "be snow? on
the windscreen. ..."`); after a look at Title page…, a control, it passes.

**Likely cause.** `close` calls `backToScript()` whenever the Script tab's the one worked
in. The keyboard is then no longer in the dialog, so `useKeyboardIn` (`src/components/Modal.tsx`),
which would put it back where it was, leaves it.

**Suggested fix.** Leave it to `useKeyboardIn`, and go to the script only if the keyboard was
on nothing, or on a button: in `close`, once `compareOpen` is null, `backToScript()` only if
`document.activeElement` is `document.body` or a button.
Tried in a throwaway copy, with the fixes for BUG-029 to BUG-034 in together:
these reproductions pass, and so do all 434 unit tests and 366 Chrome tests.

### BUG-002

**Skin-toned, flag and family emoji are counted 2 to 4 times too wide, so print and screen break lines differently**

- **Severity:** Low
- **Status:** Open
- **Where:** `src/paginate.ts:39` (`thirds`), used in `wrap` at `src/paginate.ts:125`
- **First seen:** 2026-12-28, `94f80ea`
- **Last seen:** 2027-01-03, `9473640`
- **Nights seen:** 7

**What goes wrong.** An emoji made of several characters (👍🏽, 🇦🇺, 👩‍👩‍👧) is
drawn about two columns wide, but laid out as wide as its characters add up
to: 4 columns for a skin tone or a flag, 8 for a family of three. A line of
the script with a few in it ends sooner in print than on screen, and can take
a row more, which can move the page breaks after it. One-character emoji (😀)
are right.

**Expected.** One row in both. SCOPE.md, "Pages": "A line ends on screen where
it does in print, at any zoom", and "the editor and the printout use the same
layout".

**Actual.** For `Her phone lights up: 👍🏽👍🏽👍🏽👍🏽👍🏽👍🏽 from Len, and she smiles`,
as action: one row on screen; two printed, the second `she smiles`.

**Reproduce**

```sh
npm run build && npx playwright test --config bug-search/repro/playwright.config.ts --project=chrome BUG-002
```

The skin tones test fails; the one-character one, a control, passes.

**Likely cause.** `thirds` gives every UTF-16 unit it doesn't know a full
column, among them the parts that join on to the emoji before them:
skin tones (U+1F3FB to U+1F3FF), the joiner (U+200D) and what it joins, and the
second letter of a flag.

**Suggested fix.** Have `wrap` go by whole characters as they're seen
(`Intl.Segmenter`, `granularity: "grapheme"`), count an emoji of any length as
two columns, and only end a row between them (`wrap` can also cut one in two
now). Not tried. How wide emoji are drawn depends on the computer's emoji
font; about two columns is what they measured here, on Linux (2.08). Windows
draws a flag as two letters, so flags may differ there.

### BUG-005

**Undoing a rename of the project takes back a later rename made on the other tab**

- **Severity:** Low
- **Status:** Open
- **Where:** `src/store.ts:280` (`apply`)
- **First seen:** 2026-12-29, `9473640`
- **Last seen:** 2027-01-03, `9473640`
- **Nights seen:** 6

**What goes wrong.** Renaming the project goes in the history of the tab (or
the draft) it's done on. Undoing one rename sets the title to what it was
before it, even if it's been renamed again since, somewhere else.

1. On the Cards tab, rename "Untitled" to "Heist".
2. On the Script tab, rename it to "The Last Fare".
3. On the Cards tab, press Ctrl+Z.

The same happens if an imported script named the project and it's been renamed
on the Cards tab since: undoing the import puts back "Untitled".

**Expected.** Still "The Last Fare". SCOPE.md, "Undo": "Ctrl+Z on the Cards tab
never takes back something done on the Script tab, and the reverse. Renaming
the project goes in the history of the tab it was renamed on."

**Actual.** "Untitled". Ctrl+Y on the Cards tab gives "Heist", not "The Last
Fare".

**Reproduce**

```sh
npx vitest run --config bug-search/repro/vitest.config.ts BUG-005
```

2 of the 3 tests fail (`expected 'Untitled' to be 'The Last Fare'`).

**Likely cause.** `apply` sets the title if it isn't already what the step
says, not only if it's still what the step made it.

**Suggested fix.** `next.title === from.title` in place of `next.title !==
to.title` on that line. Tried in a throwaway copy: these reproductions pass, and
so do all 434 unit tests.

### BUG-006

**A comment on a note can cut the note's words off in the middle of an emoji, showing "�"**

- **Severity:** Low
- **Status:** Open
- **Where:** `src/blocks.ts:65` (`bodySummary`), used at `src/components/Comments.tsx:84`
- **First seen:** 2026-12-29, `9473640`
- **Last seen:** 2027-01-03, `9473640`
- **Nights seen:** 6

**What goes wrong.** A comment on a note says "On a note: " and the note's
first words, cut to 48 characters. The cut counts UTF-16 units, so an emoji
where it falls is cut in two.

**Expected.** The emoji whole, or left out, as for the text a comment was on
(`OnNothing` in `src/components/Body.tsx`, "not in the middle of an emoji").

**Actual.** For a note that says `The street where they first meet, in the rain
🌧🌧🌧 at night`, the words end in half an emoji, drawn as "�", then "…".

**Reproduce**

```sh
npx vitest run --config bug-search/repro/vitest.config.ts BUG-006
npm run build && npx playwright test --config bug-search/repro/playwright.config.ts --project=chrome BUG-006
```

1 of the 2 unit tests fails, and the browser test does (the card's text isn't
well formed: `Expected: true`, `Received: false`).

**Likely cause.** `t.slice(0, max - 1)` on a string.

**Suggested fix.** Cut `Array.from(t)` instead, as `OnNothing` does. Tried in a
throwaway copy: these reproductions pass, and so do all 434 unit tests.

### BUG-007

**Compare drafts says a scene was moved when one of two identical scenes was cut or added**

- **Severity:** Low
- **Status:** Open
- **Where:** `src/compare.ts:162` (`compareDrafts`)
- **First seen:** 2026-12-29, `9473640`
- **Last seen:** 2027-01-03, `9473640`
- **Nights seen:** 6

**What goes wrong.** Where a script has scenes that are word for word the same
(most likely headings with nothing under them yet, in an outline), cutting the
first of them, or putting one in before another, makes the comparison say that
one was moved.

**Expected.** With `INT. CAR - DAY`, `INT. HOUSE - DAY`, `INT. CAR - DAY` in the
older draft and the first cut in the newer: "Scenes: 1 cut". Nothing was moved,
and SCOPE.md, "Comparing drafts", has **Moved from** for a scene from "another
place".

**Actual.** "Scenes: 1 cut, 1 moved": the house is "Moved from 2", and the last
scene is the one shown as cut.

**Reproduce**

```sh
npx vitest run --config bug-search/repro/vitest.config.ts BUG-007
```

2 of the 3 tests fail (`moved` is 1, and `same` 1, where they should be 0 and 2).

**Likely cause.** Scenes that are the same are matched "first come, first
matched", so the car that's left is matched with the one that was cut, which
is before the house.

**Suggested fix.** Match the scenes that are the same and in the same order
first (`steps` in `src/textDiff.ts`, on the two lists of `sectionKey`s), then
those left over as now. Tried in a throwaway copy: these reproductions pass,
and so do all 434 unit tests.

### BUG-008

**A bold, italic or underlined name shows plain on screen where its speech goes over a page, but prints marked**

- **Severity:** Low
- **Status:** Open
- **Where:** `src/components/ScriptTab.tsx:169` (`usePageLayout`) and `:356`
- **First seen:** 2026-12-29, `9473640`
- **Last seen:** 2027-01-03, `9473640`
- **Nights seen:** 6

**What goes wrong.** Where a speech goes over to the next page, the character's
name is given again at the top of it, with (CONT'D). If the name is marked
bold, italic or underlined, it's printed so there, but on screen it's plain.
(`9473640` made that name the colour of the script, but not its marks; it was
plain before that too.)

**Expected.** The same in both. SCOPE.md, "Pages": the name again and (MORE)
"show on the page, as they print"; and "Print and export": "Bold, italic and
underline print as they show."

**Actual.** In print, `MAYA` is bold; on screen, at the top of page 2, it isn't.

**Reproduce**

```sh
npm run build && npx playwright test --config bug-search/repro/playwright.config.ts --project=chrome BUG-008
```

3 of the 4 tests fail, each at `on screen` (`Expected ["bold"]`, `Received []`);
the plain name, a control, passes.

**Likely cause.** The page's row has the name's marks (`style`), but only its
`text` is kept for the screen.

**Suggested fix.** Keep `r.style` in `Aside` too, compare it where the old ones
are kept if nothing changed, and draw it with `<Marked>`, as print does. Tried in
a throwaway copy: these reproductions pass, and so do the 130 browser tests of
drafts and the script.

### BUG-010

**Words left selected in the top bar or a notice keep Ctrl+C, Ctrl+X and Ctrl+V from a card clicked since**

- **Severity:** Low
- **Status:** Open
- **Where:** `src/cardClipboard.ts:29` (`ours`)
- **First seen:** 2026-12-30, `9473640`
- **Last seen:** 2027-01-03, `9473640`
- **Nights seen:** 5

**What goes wrong.** Words selected outside the script (a double click on the
file's name does it, or on a notice) stay selected when a card is clicked, or a
box is drawn round some in the scratch area. While they are, the keys work on
the words, not the cards.

1. Double-click the file's name in the top bar.
2. Click a card. It's selected.
3. Press Ctrl+C, then Ctrl+V.

**Expected.** A copy of the card. SCOPE.md, "Cards": "Ctrl+C / Ctrl+X / Ctrl+V
on the selected cards and act breaks". Words left selected in the script don't
get in the way: `e2e/sideBySide.spec.ts` checks that.

**Actual.** Ctrl+C copies the word, Ctrl+X does nothing and Ctrl+V does nothing,
until something clears the words (a press on the timeline's empty space, say).

**Reproduce**

```sh
npm run build && npx playwright test --config bug-search/repro/playwright.config.ts --project=chrome BUG-010
```

3 of the 4 tests fail (`Expected: 13`, `Received: 12` cards; or the card cut is
still there); the one with nothing selected, a control, passes.

**Likely cause.** `ours` leaves the event to the browser if anything on the page
is selected. A press on a card doesn't clear that, as cards can't be selected as
text (`user-select: none`). A press on the timeline's empty space does it by
hand; one on a card, or on the scratch area, doesn't.

**Suggested fix.** `window.getSelection()?.removeAllRanges()` on any press on the
cards' side that isn't in a text field (`onPointerDownCapture` in `sideProps`,
`src/components/App.tsx`, does the same sort of thing for the script). Tried in
a throwaway copy: these reproductions pass, and so do all
434 unit tests and 366 Chrome tests (with BUG-009's, BUG-010's and BUG-011's fixes in together).

### BUG-011

**A card deleted while Shift+drag draws a box is counted as selected again, though it's gone**

- **Severity:** Low (it takes a key pressed in the middle of a drag, and the
  next click puts it right)
- **Status:** Open
- **Where:** `src/components/Scratch.tsx:119`, `src/components/Timeline.tsx:225`
- **First seen:** 2026-12-30, `9473640`
- **Last seen:** 2027-01-03, `9473640`
- **Nights seen:** 5

**What goes wrong.** Shift+drag adds to what's selected. If what was selected is
deleted before the mouse is let go, it's selected again as the box goes on.

1. Select a card.
2. Hold Shift and start drawing a box from an empty spot.
3. Still holding the mouse, press Delete, and go on with the box.

**Expected.** Only what the box touches is selected.

**Actual.** The bar counts the deleted card too ("5 selected" with 4 cards
selected); with nothing in the box, it shows "1 selected" and its buttons, with
nothing selected.

**Reproduce**

```sh
npm run build && npx playwright test --config bug-search/repro/playwright.config.ts --project=chrome BUG-011
```

Both tests fail (`Expected: "4 selected"`, `Received: "5 selected"` in the
scratch area; 8 and 9 in the timeline).

**Likely cause.** The box keeps what was selected when it was started (`base`)
and puts it back at every move, whether it's still there or not.

**Suggested fix.** Leave out of `base` whatever `idTaken(board.value, id)` says is
gone, in both places. Tried in a throwaway copy: these reproductions pass, and so do all
434 unit tests and 366 Chrome tests (with BUG-009's, BUG-010's and BUG-011's fixes in together).

### BUG-013

**With a file changed in two tabs, "Keep mine" asks again, blaming another program**

- **Severity:** Low (nothing's lost, and a second press puts it right)
- **Status:** Open
- **Where:** `src/files.ts:563` (`keepMineHere`)
- **First seen:** 2026-12-31, `9473640`
- **Last seen:** 2027-01-03, `9473640`
- **Nights seen:** 4

**What goes wrong.** Where the project has a file and Auto save is on, the other
tab has saved its change to the file as well. After Keep mine, this tab takes
that for a change made outside the app.

1. Open a project with a file in two tabs.
2. Change it in the second, then in the first before the first has picked that
   up (side by side, within a second of each other).
3. The first says that it was changed in another tab. Press **Keep mine**.

**Expected.** Yours is kept, and saved to the file. SCOPE.md, "Files": "the
second to save gets a banner, **Load the other tab's version** ... or **Keep
mine**, and keeps nothing more until you choose."

**Actual.** Another banner: "The Last Fare.scenery was changed outside Scenery
since it was last saved here", with **Load the file's version** or **Keep mine,
overwrite the file**. Until that's pressed, the file has the other tab's
version. With no file, Keep mine is the end of it.

**Reproduce**

```sh
npm run build && npx playwright test --config bug-search/repro/playwright.config.ts --project=chrome BUG-013
```

The test with a file fails (the second banner, where there should be none); the
one without, a control, passes. The tab isn't told that it's been come back to,
as its `focus` event would have it pick up the change first.

**Likely cause.** `keepMineHere` forgets what the browser's record was, but not
what this tab last knew of the file (`file.modified`), which the other tab's save
has moved on.

**Suggested fix.** In `keepMineHere`, read the record first, and if its file is
the one open here, take over its `fileModified` (and set `file.board` to null, so
that it's written). A change made by another program since still asks.
Tried in a throwaway copy, with the fixes for BUG-012 to BUG-017 in together:
these reproductions pass, and so do all 434 unit tests and 366 Chrome tests.

### BUG-014

**In Firefox and Safari, opening the same file again keeps a second copy if the first was only looked at**

- **Severity:** Low (a second copy of the project in the list, easily removed)
- **Status:** Open
- **Where:** `src/browserBoards.ts:86` (`findKeptByText`), used in `src/files.ts:864` (`openCopy`)
- **First seen:** 2026-12-31, `9473640`
- **Last seen:** 2027-01-03, `9473640`
- **Nights seen:** 4

**What goes wrong.** Where files can't be written, Open project… looks for a copy
of the file kept already. It finds one only if where it was left looking is the
same too: the tab, zoom, scrolling of the cards, draft.

1. In such a browser, open a `.scenery` file.
2. Click the other tab. Change nothing. (A project left side by side needs no
   click: the script's page makes itself narrower to fit, and that counts.)
3. Click the app's name, then open the same file again.

**Expected.** One project in the list. SCOPE.md, "In browsers that can't save
into files": "Opening the same file again unchanged opens the copy already
kept"; and "Files": "scrolling and zooming alone don't count" as changes.

**Actual.** Two, both "The Last Fare", and another each time. (There's no dot
beside it: the app itself says that the first has nothing the file doesn't.)

**Reproduce**

```sh
npm run build && npx playwright test --config bug-search/repro/playwright.config.ts --project=chrome BUG-014
```

2 of the 3 tests fail (`Expected: 1`, `Received: 2`); opened and closed with
nothing looked at, a control, passes. It was run in Chrome with its file access
taken away, as `e2e/browser.spec.ts` does; not in Firefox or Safari themselves.

**Likely cause.** `findKeptByText` compares the whole of the file's text, its
`view` too.

**Suggested fix.** Compare what comes before `"view"`, which is always last (or
what's read from each, without its view).
Tried in a throwaway copy, with the fixes for BUG-012 to BUG-017 in together:
these reproductions pass, and so do all 434 unit tests and 366 Chrome tests.

### BUG-015

**A change taken back with Ctrl+Z still shows as not in the file, with Revert to saved on**

- **Severity:** Low
- **Status:** Open
- **Where:** `src/store.ts:342` (`undo`), `src/store.ts:361` (`redo`), `src/files.ts:186` (`behindFile`)
- **First seen:** 2026-12-31, `9473640`
- **Last seen:** 2027-01-03, `9473640`
- **Nights seen:** 4

**What goes wrong.** With Auto save off (or no file yet), a change and then
Ctrl+Z leave the project as the file has it, but the dot that means "changes the
file doesn't have" stays on. So too for saving, Ctrl+Z, then Ctrl+Y.

**Expected.** No dot, and Revert to saved greyed out. SCOPE.md, "Files": "A dot
after the name means there are changes the file doesn't have that won't get there
by themselves", and Revert to saved is "Greyed out when there's nothing to
revert."

**Actual.** The dot shows, Revert to saved can be pressed, and taking the project
off the start screen warns that "changes not saved to it will be lost". Ctrl+S
clears it.

**Reproduce**

```sh
npm run build && npx playwright test --config bug-search/repro/playwright.config.ts --project=chrome BUG-015
```

2 of the 3 tests fail (the dot's there, and `Expected: disabled`, `Received:
enabled`); a change not taken back, a control, passes.

**Likely cause.** Whether the file has everything goes by the project being the
very object that was saved, and undoing makes a new one (`apply`), though it says
the same.

**Suggested fix.** In `undo`, if the project is still as the step left it
(`board.value === step.after`), go back to `step.before` itself rather than a copy
made by `apply`; the same the other way round in `redo`.
Tried in a throwaway copy, with the fixes for BUG-012 to BUG-017 in together:
these reproductions pass, and so do all 434 unit tests and 366 Chrome tests.

### BUG-016

**A look at the project in another tab comes back as a change: nothing to redo any more, and a Ctrl+Z that does nothing**

- **Severity:** Low (it takes two tabs, and a comment written and deleted)
- **Status:** Open
- **Where:** `src/files.ts:480` (`takeKeptVersion`), `src/files.ts:510` (`takeFileVersion`)
- **First seen:** 2026-12-31, `9473640`
- **Last seen:** 2027-01-03, `9473640`
- **Nights seen:** 4

**What goes wrong.** Coming back to a tab, the version another one kept is loaded
as an undo step unless it's the same as the one here. It's found to be different
when nothing was changed, if everything someone wrote in comments has been
deleted.

1. In a new project, write a line, comment on it, and delete the comment.
2. Write some more, and take it back with Ctrl+Z.
3. In another tab, open the project and click Cards. Change nothing.
4. Back in the first tab, press Ctrl+Y.

**Expected.** What was taken back in step 2 is there again. SCOPE.md, "Undo":
every change "can be undone and redone ... for the whole session".

**Actual.** Nothing happens, and it can't be had back. There's a step to undo
instead, which does nothing. (That step covers the whole project, so undoing it
later can also take back work on the other tab, as in BUG-001.)

**Reproduce**

```sh
npm run build && npx playwright test --config bug-search/repro/playwright.config.ts --project=chrome BUG-016
```

The second test fails (`data-can-redo` is `false`, and `Expected: "INT. DINER -
NIGHT"`, `Received: "INT. DINER"`); without the comment, a control, it passes.

**Likely cause.** The two are compared as JSON. The project here still has the
commenter in `people`; on reading a file, whoever has nothing in it is left out
(`readPeople` in `src/fileFormat.ts`).

**Suggested fix.** Compare with the project here as it would read back:
`parseBoardFile(serialize(board.value, view)).board`, in both places.
Tried in a throwaway copy, with the fixes for BUG-012 to BUG-017 in together:
these reproductions pass, and so do all 434 unit tests and 366 Chrome tests.

### BUG-020

**Typing over what's selected up to a page break leaves a line break on screen that isn't in the script**

- **Severity:** Low (only on screen: the script itself, and what prints, are right)
- **Status:** Open
- **Where:** `src/scriptEditor.ts:141` (`stray`), used in `fill`
- **First seen:** 2027-01-01, `9473640`
- **Last seen:** 2027-01-03, `9473640`
- **Nights seen:** 3

**What goes wrong.** Where a paragraph or a speech goes over to the next page,
what's selected can end just at the page break: a triple-click on the part above
it selects just that (BUG-021), and Shift+→ or a double-click at the end of the
page can too. Typing over it puts a line break after what's typed.

1. In a paragraph that goes over from one page to the next, triple-click the part
   on the first page.
2. Type something else.

**Expected.** The rest of the paragraph goes on after it, as it prints. SCOPE.md,
"Pages": "A line ends on screen where it does in print".

**Actual.** The rest starts on a row of its own, and what's below it can be a row
lower than it prints. It stays so whatever's typed after, until the script is drawn
afresh (after a look at the cards, say).

**Reproduce**

```sh
npm run build && npx playwright test --config bug-search/repro/playwright.config.ts --project=chrome BUG-020
```

2 of the 3 tests fail (on screen the first row is `Oh.` alone, where in print it's
`Oh. Thing 23 that happens...`); typed there with nothing selected, a control,
passes.

**Likely cause.** Chrome adds a `<br>` of its own when the text before the page
break's empty block (`.page-turn`) is replaced. `stray`, which has a line drawn
again if the browser put something in it, leaves `<br>`s out, as an empty line has
one.

**Suggested fix.** In `stray`, count a `<br>` in a line that has text.
Tried in a throwaway copy, with the fixes for BUG-019 to BUG-025 in together:
these reproductions pass, and so do all 434 unit tests and 366 Chrome tests.

### BUG-021

**A triple-click in a paragraph that goes over a page selects only the part on that page**

- **Severity:** Low (what's selected can be seen, and there are other ways to select it all)
- **Status:** Open
- **Where:** `src/scriptEditor.ts:421` (`turnAt`), `src/styles/script.css:107` (`.page-turn`)
- **First seen:** 2027-01-01, `9473640`
- **Last seen:** 2027-01-03, `9473640`
- **Nights seen:** 3

**What goes wrong.** Where a line of the script goes over to the next page, a
triple-click on it selects it only up to the page break, or only from there.

**Expected.** All of it. SCOPE.md, "Writing a script": "A whole line, selected
with a triple-click ..., goes with its line break: Ctrl+X then Ctrl+V at the start
of another line moves it above that line, and Delete takes it out altogether."

**Actual.** Delete takes out, and Ctrl+X moves, only the part on the page that was
clicked; the rest stays.

**Reproduce**

```sh
npm run build && npx playwright test --config bug-search/repro/playwright.config.ts --project=chrome BUG-021
```

The second test fails (the rest of the line's still there after Delete); a line
that's all on one page, a control, passes.

**Likely cause.** The page break is an empty block in the line's text, and a
browser's triple-click goes only as far as the next block.

**Suggested fix.** On a third press (`mousedown` with `detail` 3) in a line with a
`.page-turn` in it, select from its start to the start of the next line (or its end,
for the last), and `preventDefault`.
Tried in a throwaway copy, with the fixes for BUG-019 to BUG-025 in together:
these reproductions pass, and so do all 434 unit tests and 366 Chrome tests.

### BUG-022

**→ and ← stick at a page break inside a paragraph, needing three presses more**

- **Severity:** Low
- **Status:** Open
- **Where:** `src/scriptEditor.ts:686` (`onKeyDown`), `src/scriptEditor.ts:421` (`turnAt`)
- **First seen:** 2027-01-01, `9473640`
- **Last seen:** 2027-01-03, `9473640`
- **Nights seen:** 3

**What goes wrong.** Going along a paragraph that goes over to the next page with →
or ←, the caret stays at the page break for three presses, then goes on.

**Expected.** A letter on with each press, as anywhere else.

**Actual.** From two letters before the break, six presses of → go only three
letters on (1, 2, 2, 2, 2, 3). So too with ←, and with Shift+→, which selects no
more for three presses.

**Reproduce**

```sh
npm run build && npx playwright test --config bug-search/repro/playwright.config.ts --project=chrome BUG-022
```

3 of the 4 tests fail (→ gives `-1, 0, 0, 0, 0, 1` where it should give
`-1, 0, 1, 2, 3, 4`, counted from the break); away from the break, a control,
passes.

**Likely cause.** Before and after the page break's empty block are places of their
own to the browser: the end of the text before it, either side of it, and the start
of the text after it. All four are the same place in the script.

**Suggested fix.** In `onKeyDown`, for ← and → (and with Shift) at a page break,
move the caret in the script by one character (`step`) and set it there, rather
than leave it to the browser.
Tried in a throwaway copy, with the fixes for BUG-019 to BUG-025 in together:
these reproductions pass, and so do all 434 unit tests and 366 Chrome tests.
(Ctrl+→ takes one press more there too; that wasn't tried.)

### BUG-023

**"+ Today's date" is greyed out when another date ending the same way is in the box**

- **Severity:** Low
- **Status:** Open
- **Where:** `src/components/TitlePageDialog.tsx:92` (`hasToday`)
- **First seen:** 2027-01-01, `9473640`
- **Last seen:** 2027-01-03, `9473640`
- **Nights seen:** 3

**What goes wrong.** In Title page…, the button that adds today's date is greyed
out if the Draft box has today's date *anywhere* in it, even as the end of another:
on 1 January 2027, "11 January 2027", "21 January 2027" or "31 January 2027". It
takes a date written with its day first (Australia, the UK, most of Europe), in the
first nine days of a month.

**Expected.** Today's date is added. SCOPE.md, "Title page": "**+ Today's date**, by
Draft, adds today's date as a line of its own (greyed out once it's there)."

**Actual.** The button's greyed out, and says "Today's date is in already".

**Reproduce**

```sh
npm run build && npx playwright test --config bug-search/repro/playwright.config.ts --project=chrome BUG-023
```

2 of the 3 tests fail (`Expected: enabled`, `Received: disabled`), on a clock set to
1 January 2027 in Sydney; with today's date in, a control, passes.

**Likely cause.** `page.draft.includes(today)`.

**Suggested fix.** Count it only with no digit just before or after it.
Tried in a throwaway copy, with the fixes for BUG-019 to BUG-025 in together:
these reproductions pass, and so do all 434 unit tests and 366 Chrome tests.

### BUG-024

**After a tab is dragged, the first tab chosen with Enter or Space isn't**

- **Severity:** Low
- **Status:** Open
- **Where:** `src/components/Tabs.tsx:142` and `:164` (`dragged`)
- **First seen:** 2027-01-01, `9473640`
- **Last seen:** 2027-01-03, `9473640`
- **Nights seen:** 3

**What goes wrong.** After a tab's dragged away from a tab bar, the next time a tab
in that bar is chosen from the keyboard, nothing happens. A second press does it.

1. Drag the Script tab to the right of the page: side by side.
2. Press Tab until the Cards tab has the keyboard, and press Enter (or Space).

**Expected.** The cards are the side being worked in, as when split with Ctrl+\.

**Actual.** The script still is.

**Reproduce**

```sh
npm run build && npx playwright test --config bug-search/repro/playwright.config.ts --project=chrome BUG-024
```

2 of the 4 tests fail (`Expected: "Cards"`, `Received: "Script"`); split with
Ctrl+\, a control, both pass.

**Likely cause.** A drag sets `dragged`, so that the click it ends in isn't taken for
one. The tab has gone from that bar by then, so there's no such click there, and
`dragged` stays on until the next press of the mouse. (The same sort of thing as
BUG-009, in other code.)

**Suggested fix.** Turn it off again just after the button's let go, in
`onPointerUp`: `setTimeout(() => (dragged.current = false))`.
Tried in a throwaway copy, with the fixes for BUG-019 to BUG-025 in together:
these reproductions pass, and so do all 434 unit tests and 366 Chrome tests.

### BUG-025

**A parenthetical written without its brackets shows without them, but prints with them**

- **Severity:** Low
- **Status:** Open
- **Where:** `src/scriptEditor.ts:343` (`decorate`), `src/script.ts:420` (`splitLine`)
- **First seen:** 2027-01-01, `9473640`
- **Last seen:** 2027-01-03, `9473640`
- **Nights seen:** 3

**What goes wrong.** Printing puts a parenthetical in brackets if it was written
without them, or with only one. On screen it's as typed. Shift+Enter after one
parenthetical starts another with no brackets, and Enter in the middle of one leaves
each half with one.

1. Under a name, type `(beat)`, press Shift+Enter, and type `quietly`.
2. Print, or look at what an export has.

**Expected.** The same in both. SCOPE.md, "File format": "a parenthetical's brackets
... are added when it's shown, so they're only in the text if you typed them"; and
"Pages": "A line ends on screen where it does in print".

**Actual.** `quietly` on screen, `(quietly)` in print. One of 24 or 25 characters
takes one row on screen and two in print, so what's under it is a row out.

**Reproduce**

```sh
npm run build && npx playwright test --config bug-search/repro/playwright.config.ts --project=chrome BUG-025
```

2 of the 3 tests fail (`Expected: "(quietly)"`, `Received: "quietly"`; and 1 row
where there should be 2); one typed with its brackets, a control, passes.

**Likely cause.** `printed` adds the brackets, and the pages are laid out with them,
but nothing adds them to the line on screen, as `decorate` does (CONT'D).

**Suggested fix.** Have `decorate` say which brackets a line's missing, and the
stylesheet put them there (`::before`, `::after`), as it does (CONT'D). An empty
one's hint then needs them too, "(Parenthetical)", or `e2e/scriptLook.spec.ts` fails,
as what's typed would start a letter further on.
Tried in a throwaway copy, with the fixes for BUG-019 to BUG-025 in together:
these reproductions pass, and so do all 434 unit tests and 366 Chrome tests.

### BUG-027

**In a comment or note with something put in it, ↑ and ↓ leave a paragraph of several rows instead of going up or down a row**

- **Severity:** Low
- **Status:** Open
- **Where:** `src/components/Body.tsx:516` and `:522` (`textKeys`)
- **First seen:** 2027-01-02, `9473640`
- **Last seen:** 2027-01-03, `9473640`
- **Nights seen:** 2

**What goes wrong.** With a picture, a song or some script in a comment, reply or
note, ↑ on a text's first line goes on to the text above what's put in, and ↓ on
its last to the text below. A paragraph that wraps over several rows is one line by
that count, so from any of its rows the caret leaves it.

1. Start a comment and write a paragraph of several rows.
2. Paste a Spotify link, and write another paragraph of several rows after it.
3. Press ↑.

**Expected.** Up a row, as with nothing put in. SCOPE.md, "Comments": "↑ and ↓ go
from the text above one to the text below it", which is from the row next to it.

**Actual.** The caret's at the end of the first paragraph, above the song. So too ↓
on the first paragraph's first row: it goes to the start of the second. The rows
between can only be got to with the mouse, or with ← and →.

**Reproduce**

```sh
npm run build && npx playwright test --config bug-search/repro/playwright.config.ts --project=chrome BUG-027
```

2 of the 3 tests fail (`"text": 0` where it should be `1`, and the reverse); with
nothing put in, a control, passes.

**Likely cause.** `textKeys` looks for a `\n` before the caret (or after it) to say
whether it's on the first line (or the last); rows the box wraps by itself have none.

**Suggested fix.** Go by rows: measure how many the words take as far as the caret,
and in all, in a hidden copy of the box.
Tried in a throwaway copy, with the fixes for BUG-026 to BUG-028 in together:
these reproductions pass, and so do all 434 unit tests and 366 Chrome tests.

### BUG-028

**A comment or note being written is cut off at the foot after going side by side**

- **Severity:** Low (it's all there, and shows again once something's typed)
- **Status:** Open
- **Where:** `src/components/Body.tsx:74` (`GrowingText`)
- **First seen:** 2027-01-02, `9473640`
- **Last seen:** 2027-01-03, `9473640`
- **Nights seen:** 2

**What goes wrong.** Side by side, the cards in the margin are 240 pixels wide, not
300, so what's in one takes more rows. The box being written in stays as tall as it
was, and doesn't scroll.

1. Start a comment, a reply or a note, and write eight rows or so.
2. Press Ctrl+\.

**Expected.** All of it shows. SCOPE.md, "Comments": "what's being written stays in
sight as it grows, down to its buttons."

**Actual.** The last rows can't be seen: eight rows have become ten, and two (40
pixels) are hidden. Going back to one at a time shows them again.

**Reproduce**

```sh
npm run build && npx playwright test --config bug-search/repro/playwright.config.ts --project=chrome BUG-028
```

2 of the 3 tests fail (`Expected: 0`, `Received: 40`: the pixels hidden); written
side by side from the start, a control, passes.

**Likely cause.** The box's height is set from what's in it only when that changes,
not when its width does.

**Suggested fix.** Set it again when the box's width changes (a `ResizeObserver`).
Tried in a throwaway copy, with the fixes for BUG-026 to BUG-028 in together:
these reproductions pass, and so do all 434 unit tests and 366 Chrome tests.

### BUG-030

**An imported title page with no blank line above "Written by" has the credit and the names taken into the title**

- **Severity:** Low (easily put right in Title page…, but a new project gets its name from it)
- **Status:** Open
- **Where:** `src/importScript.ts:429` (`pageFromGroups`)
- **First seen:** 2027-01-03, `9473640`
- **Last seen:** 2027-01-03, `9473640`
- **Nights seen:** 1

**What goes wrong.** On an imported title page, the first centred lines with no blank line
between them are the title, even if one of them is "Written by". It happens with text, Final
Draft and Word files alike, and with a PDF turned into text, as that can lose blank lines:
one printed by Scenery itself does, through `pdftotext -layout`.

1. Make a text file of a script, laid out, with a title page that has `THE LAST FARE`,
   `Written by` and `Ruth Okafor` centred, straight under each other.
2. In a new project, import it.

**Expected.** The title is "THE LAST FARE", by Ruth Okafor. SCOPE.md, "Importing a script":
"a title page at the top is read too", and for Final Draft, "its title page".

**Actual.** The title (and the project's name, if it was Untitled) is "THE LAST FARE Written by
Ruth Okafor", and nobody's under Written by.

**Reproduce**

```sh
npx vitest run --config bug-search/repro/vitest.config.ts BUG-030
```

3 of the 4 tests fail (`"title": "THE LAST FARE Written by Ruth Okafor"`, `"authors": ""`); with a
blank line between them, a control, it passes.

**Likely cause.** `centred.shift()` takes the whole first group as the title; the credit is only
looked for in the groups after it.

**Suggested fix.** If the first group has a credit in it (`CREDIT`) after its first line, end the
title there, and leave the rest as a group of its own.
Tried in a throwaway copy, with the fixes for BUG-029 to BUG-034 in together:
these reproductions pass, and so do all 434 unit tests and 366 Chrome tests.

### BUG-031

**Imported from text, a title page with contact details and the draft on the same rows has both as contact details**

- **Severity:** Low (easily put right in Title page…)
- **Status:** Open
- **Where:** `src/importScript.ts:621` (`laidOutTitlePage`)
- **First seen:** 2027-01-03, `9473640`
- **Last seen:** 2027-01-03, `9473640`
- **Nights seen:** 1

**What goes wrong.** Contact details go at the bottom left of a title page and the draft at the
bottom right, on the same rows of the paper. In text that keeps the layout, each row has some of
both, and it's all read as what's at its start.

1. Fill in Title page… with two lines of Contact and two of Draft, and print to PDF.
2. Turn the PDF into text with its layout (`pdftotext -layout`), and import that.

**Expected.** Each in its own box. SCOPE.md, "Importing a script": in text, "a title page at the top
is read too"; and "Title page": "contact details at the bottom left and the draft at the bottom
right, both ending 1" from the bottom."

**Actual.** Contact is `ruth@example.com Second draft`, `555 0100 3 January 2027`, and Draft is empty.

**Reproduce**

```sh
npx vitest run --config bug-search/repro/vitest.config.ts BUG-031
```

The second test fails (`"draft": ""`); with the draft on rows of its own, a control, it passes.

**Likely cause.** `laidOutTitlePage` places a row by where it starts, and takes all of it.

**Suggested fix.** Before placing the rows, split one that starts at the left and goes on after a wide
gap (three spaces or more) over at the right (30 characters in or more) into two.
Tried in a throwaway copy, with the fixes for BUG-029 to BUG-034 in together:
these reproductions pass, and so do all 434 unit tests and 366 Chrome tests.

### BUG-032

**Bold inside italics in an imported Fountain file leaves asterisks in the script, and some of it unmarked**

- **Severity:** Low
- **Status:** Open
- **Where:** `src/importScript.ts:107` (`emphasis`)
- **First seen:** 2027-01-03, `9473640`
- **Last seen:** 2027-01-03, `9473640`
- **Nights seen:** 1

**What goes wrong.** In a Fountain file, italics with some bold in them (`*far **too** late*`) are
read as ending at the first asterisk of the bold.

**Expected.** "far too late" in italics, "too" bold as well, and no asterisks. SCOPE.md, "Importing a
script": "bold, italics and underlining come in as they are."

**Actual.** `far too* late*`: "far too" in italics, nothing bold, and two asterisks left in the script,
which print. So too with the bold at the end (`*far **too***`). Bold that starts the italics, and
italics inside bold, are right; so is all that Scenery itself exports, which marks each run apart.

**Reproduce**

```sh
npx vitest run --config bug-search/repro/vitest.config.ts BUG-032
```

2 of the 3 tests fail; italics inside bold, a control, passes.

**Likely cause.** The expression for a run of asterisks takes the nearest one after it as its end, even
if it's the first of two that begin something else.

**Suggested fix.** Go through the runs of asterisks in order, keeping a list of those begun and not
ended, as Markdown is read: each run ends the last begun that's as long (or those shorter), if it's
straight after a letter, and begins something with what's left of it. Looking for bold inside italics
first, with one more expression, isn't enough: it breaks some runs side by side, as Scenery's own
export writes them (28 of 6,000 random scripts didn't come back the same).
Tried in a throwaway copy, with the fixes for BUG-029 to BUG-034 in together:
these reproductions pass, and so do all 434 unit tests and 366 Chrome tests.

### BUG-033

**A Fountain title page comes in as action, all of it, if its first key isn't one Scenery has a place for**

- **Severity:** Low
- **Status:** Open
- **Where:** `src/importScript.ts:130` (`fountainTitlePage`)
- **First seen:** 2027-01-03, `9473640`
- **Last seen:** 2027-01-03, `9473640`
- **Nights seen:** 1

**What goes wrong.** A Fountain file's title page is looked for only if the very first line is one of
the keys Scenery knows (Title, Credit, Author, Contact...). With any other first, such as `Episode:`
or `Format:`, none of it is read as a title page.

1. Import a `.fountain` file that starts `Episode: 101`, `Title: The Last Fare`, `Author: Ruth Okafor`,
   then an empty line and the script.

**Expected.** The title and the author are read, and the key it has no place for is left out, as it is
further down. SCOPE.md, "Importing a script": "the title page's keys, then each element as Fountain
knows it".

**Actual.** The script starts with a line of action, `Episode: 101 Title: The Last Fare Author: Ruth
Okafor`, and the title page is empty.

**Reproduce**

```sh
npx vitest run --config bug-search/repro/vitest.config.ts BUG-033
```

The second test fails; the same key further down, a control, passes.

**Likely cause.** `TITLE_KEY.test(rows[i])` on the first line only. It can't just take any key, as
`FADE IN:` at the top would be one (there's a unit test for that).

**Suggested fix.** Take it for a title page if the first line is a key of any name, and any line before
the first empty one is a key Scenery knows.
Tried in a throwaway copy, with the fixes for BUG-029 to BUG-034 in together:
these reproductions pass, and so do all 434 unit tests and 366 Chrome tests.

### BUG-034

**Imported from text, a scene numbered with the letter first (A12) comes in as action, its number and all**

- **Severity:** Low
- **Status:** Open
- **Where:** `src/importScript.ts:504` (`bare`), `src/importScript.ts:528` (`textIndent`)
- **First seen:** 2027-01-03, `9473640`
- **Last seen:** 2027-01-03, `9473640`
- **Nights seen:** 1

**What goes wrong.** In a shooting script, a scene put in between two that are numbered already is 11A or
A12, depending on who's numbering. In text, 11A is taken off its heading; A12 isn't, so it isn't known as a scene.

**Expected.** A scene, `EXT. MOTORWAY - NIGHT`. SCOPE.md, "Importing a script": "page numbers, (MORE),
CONTINUED and the scene numbers of a shooting script are left out".

**Actual.** A line of action, `A12 EXT. MOTORWAY - NIGHT A12`.

**Reproduce**

```sh
npx vitest run --config bug-search/repro/vitest.config.ts BUG-034
```

The second test fails (`"type": "action"`, `"text": "A12 EXT. MOTORWAY - NIGHT A12"`); numbered 11A, a
control, it passes.

**Likely cause.** Both look for a number with letters only after it, `\d+[A-Z]{0,2}`.

**Suggested fix.** `[A-Z]{0,2}\d+[A-Z]{0,2}` in both (in `bare`, at each end of the line).
Tried in a throwaway copy, with the fixes for BUG-029 to BUG-034 in together:
these reproductions pass, and so do all 434 unit tests and 366 Chrome tests.

## Unverified

Seen, but not certain to be a bug, or not possible to check here.

### BUG-003

**A new comment or note half written is lost if its margin is hidden, or the draft locked**

- **Severity:** Low
- **Status:** Unverified: it reproduces every time, but SCOPE.md doesn't say
  what should happen, and the code does it on purpose. It needs a decision
  before anyone changes it.
- **Where:** `src/store.ts:773` (`setShown`), `src/store.ts:485` (`toggleLock`)
- **First seen:** 2026-12-28, `94f80ea`
- **Last seen:** 2027-01-03, `9473640`
- **Nights seen:** 7

**What goes wrong.** With a new comment half written, Comments → Show comments
twice (off and on again) leaves no trace of it, and nothing's asked. The same
goes for a new note, on locking the draft and unlocking it.

**Expected (perhaps).** That it's there again, or that it says to post or
cancel it first, as starting another comment does. SCOPE.md, "Comments", says
only that "What's half written ... is there again after a look at the cards or
at another draft".

**Actual.** The card is gone, and starting a new one starts empty.

**Reproduce**

```sh
npm run build && npx playwright test --config bug-search/repro/playwright.config.ts --project=chrome BUG-003
```

The control (a look at the cards) passes; the other two fail.

**Likely cause.** Both set `composer` to null. Moving to another draft puts it
aside in `leftWriting` first; these don't.

**Suggested fix, if it isn't meant.** Put a half-written one aside in the same
way and bring it back when its margin shows again or the draft's unlocked; or
refuse, with the notice `goOnWriting` gives.

### BUG-017

**Allow saving, after permission was refused, leaves an old version open if the file was changed outside**

- **Severity:** Low
- **Status:** Unverified: it reproduces every time with the tests' stand-in for
  Chrome's permission, but Chrome's own prompt may give the page a `focus` event
  as it closes, which would load the file's version after all. It needs a try by
  hand in Chrome.
- **Where:** `src/files.ts:572` (`allowSaving`)
- **First seen:** 2026-12-31, `9473640`
- **Last seen:** 2027-01-03, `9473640`
- **Nights seen:** 4

**What goes wrong.** A project's file is changed by another program while the
project's closed. Opened from the list, permission to edit the file is refused,
so the file isn't looked at. **Allow saving** then gets permission, but doesn't
look either.

**Expected.** The file's version loads. SCOPE.md, "Files": "with nothing here
waiting for the file, coming back to the page, or reopening, just loads the file's
version".

**Actual.** The old version stays, shown as saved. It's put right on coming back
to the page; but change something first, and the banner asks which version to keep.

**Reproduce**

```sh
npm run build && npx playwright test --config bug-search/repro/playwright.config.ts --project=chrome BUG-017
```

It fails (`Expected: "Changed outside"`, `Received: "The Last Fare"`).

**Likely cause.** `allowSaving` saves if there's something to save, and otherwise
does nothing. `openKept` calls `checkOutside` only if permission was given at once.

**Suggested fix.** In `allowSaving`, once it's allowed and with nothing waiting for
the file, call `checkOutside()`.
Tried in a throwaway copy, with the fixes for BUG-012 to BUG-017 in together:
these reproductions pass, and so do all 434 unit tests and 366 Chrome tests.

### BUG-018

**The script's page, made smaller to fit side by side, stays that size once the project's been closed and opened again**

- **Severity:** Low
- **Status:** Unverified: it reproduces every time, but SCOPE.md doesn't say
  whether the zoom it had is remembered beyond the session. It needs a decision
  before anyone changes it.
- **Where:** `src/components/ScriptTab.tsx:56` (`fitting`), `src/files.ts` (`currentView`)
- **First seen:** 2026-12-31, `9473640`
- **Last seen:** 2027-01-03, `9473640`
- **Nights seen:** 4

**What goes wrong.** With the page at 100%, Ctrl+\ (side by side) makes it 85%
to fit; Ctrl+\ again, 100%. But close the project while it's side by side and
open it again, and going back to one at a time leaves it at 85%. The same goes for
a project looked at once in a smaller window with comments beside the page.

**Expected (perhaps).** 100%. SCOPE.md, "The Script tab": "a page too wide for the
room is made just narrow enough ...; given more room, it grows back, never past
the zoom it had", and the zoom is "Remembered in the file."

**Actual.** 85%, until it's zoomed by hand.

**Reproduce**

```sh
npm run build && npx playwright test --config bug-search/repro/playwright.config.ts --project=chrome BUG-018
```

The second test fails (`Expected: "100%"`, `Received: "85%"`); without closing it, a
control, it passes.

**Likely cause.** What's saved is the zoom made to fit, not the one it would grow
back to (`fitUpTo`), which is only in memory.

**Suggested fix, if it isn't meant.** Save `fitUpTo` as the zoom while the page is
being kept narrower than it.

## Not reproducing

None yet.

## Run history

The last 30 runs, newest first.

| Date | Commit | Area covered | Browsers | Result |
|---|---|---|---|---|
| 2027-01-03 | `9473640` | No new commits since the last run. In depth: importing and exporting scripts, not covered since the first run, by sending scripts there and back: 26,000 random ones exported and read back (Final Draft, Fountain, Word), and 400 of 60 lines laid out as they print, two ways, and read back as text; the app's own PDF through `pdftotext`, and its Word file saved again by LibreOffice; and files as other programs and people write them (this found BUG-030 to BUG-034). Then the keyboard: where it is after each dialog, menu and button of the Script tab, from the script, a comment, a note and Ctrl+F's box, about 150 ways (this found BUG-029). Looked for leaks, finding none: page nodes and listeners stay level as projects are reopened, tabs, drafts, dialogs, printing and comparing gone through 24 to 40 times. A script of 176 pages imports in under half a second and stays quick to type in. Read, without finding anything new: finding text, suggestions, the clipboard, tooltips, menus, the start screen's list | Chrome. WebKit and Firefox not tested: their downloads are blocked by this machine's network settings | Still there: BUG-001 to BUG-028, all of them (BUG-003, BUG-017 and BUG-018 unverified). New: BUG-029, BUG-030, BUG-031, BUG-032, BUG-033, BUG-034. Build and 434 unit tests pass; 365 of 366 Chrome tests do. The other, `e2e/start.spec.ts:23`, passes some of the time (4 of 6 on its own): End, pressed within half a second or so of the page opening, sometimes scrolls nothing. The page has the keyboard and gets the key, and nothing in the app stops it; pressed again, it works. Taken for Chrome's own timing on this machine, so not logged as a bug |
| 2027-01-02 | `9473640` | No new commits since the last run. In depth: what comments, replies and notes say, as it's written (words, script, pictures and songs put in, taken out, copied and pasted; half written; side by side), and printing the beat sheet. By random use: 2,200 actions in a comment being written, checking after each what it says and that all of it shows; 5,700 over the Script tab with its margin (notes, comments, replies, drafts, locking, undo, side by side), checking for errors, and cards over each other or cut off (this found BUG-028). Beat sheets of long stories, long cards and many dividers printed to PDF: nothing cut off or left alone at a page's foot. Read, without finding anything new: the start screen and its pictures of projects, pictures, light and dark, the offline worker, finding text. BUG-023's reproduction is mended: it set its clock before opening a project, and waited for ever once the real time was past it | Chrome. WebKit and Firefox not tested: their downloads are blocked by this machine's network settings | Still there: BUG-001 to BUG-025, all of them (BUG-003, BUG-017 and BUG-018 unverified). New: BUG-026, BUG-027, BUG-028. Build, 434 unit tests and 366 Chrome tests all pass |
| 2027-01-01 | `9473640` | No new commits since the last run. In depth: writing in the script (keys, the caret, selecting, bold and italic, suggestions, finding text, undo), its pages on screen against how they print, the title page, and the Word export's. By random use: about 14,000 actions in the script editor on scripts of several pages (5,000 of them with BUG-020 to BUG-022 fixed in a throwaway copy, to see past them), checking each row on screen against the page layout, and that what's shown is what's kept (this found BUG-020 and BUG-025); 2,700 changes each undone and redone, the caret too; 7,000 random scripts laid out on pages against SCOPE.md's rules; and a million random edits, searches and marks. Read, finding BUG-023 and BUG-024: the tabs, menus, dialogs, tooltips, importing and exporting a draft, the offline worker | Chrome. WebKit and Firefox not tested: their downloads are blocked by this machine's network settings | Still there: BUG-001 to BUG-018, all of them (BUG-003, BUG-017 and BUG-018 unverified). New: BUG-019, BUG-020, BUG-021, BUG-022, BUG-023, BUG-024, BUG-025. Build, 434 unit tests and 366 Chrome tests all pass |
| 2026-12-31 | `9473640` | No new commits since the last run. In depth: opening, saving and keeping projects (Auto save, Save As, a file changed outside, the same project in two tabs, permission, the start screen, browsers that can't write files), which the last run had only read. By random use: 27,000 sessions of 40 actions in one or two simulated tabs sharing files, checking that what's shown as saved is in the file and the browser (the one gap: changed in another tab and outside the app too, it takes coming back to the page twice), and 18,000 more checking that nothing written is lost (it was only with both tabs writing the file at the same instant, which one person can't do); and 60,000 changed projects saved and read back, which found BUG-016. Read, without finding anything new: the title page, printing, find, menus, dialogs, tooltips, the tabs' arranging, the script editor's keys | Chrome. WebKit and Firefox not tested: their downloads are blocked by this machine's network settings | Still there: BUG-001, BUG-002, BUG-003 (unverified), BUG-004, BUG-005, BUG-006, BUG-007, BUG-008, BUG-009, BUG-010, BUG-011. New: BUG-012, BUG-013, BUG-014, BUG-015, BUG-016, BUG-017 (unverified), BUG-018 (unverified). Build, 434 unit tests and 366 Chrome tests all pass |
| 2026-12-30 | `9473640` | No new commits since the last run. In depth: the Cards tab (making, editing, dragging, selecting with a box, copying and pasting, the Tab menu, zoom, undo), and how it gets on with the script side by side. Also by random use: 135 sessions of 60 to 80 actions on the cards, checking the selection, undo and redo all the way, and the saved file; and 60 more with keys pressed in the middle of a drag. Read, without finding anything new: opening and saving files | Chrome. WebKit and Firefox not tested: their downloads are blocked by this machine's network settings | Still there: BUG-001, BUG-002, BUG-003 (unverified), BUG-004, BUG-005, BUG-006, BUG-007, BUG-008. New: BUG-009, BUG-010, BUG-011. Build, 434 unit tests and 366 Chrome tests all pass |
| 2026-12-29 | `9473640` | The one new commit (the name again over a page, in the script's colour). In depth: comments, notes and drafts (where they stay as the script changes, undo, importing drafts), and comparing drafts. Also by random use: comments and notes, up to 23 cards at once; where random edits (hundreds of thousands) leave a comment; 20,000 random pairs of drafts compared | Chrome. WebKit and Firefox not tested: their downloads are blocked by this machine's network settings | Still there: BUG-001, BUG-002, BUG-003 (unverified). New: BUG-004, BUG-005, BUG-006, BUG-007, BUG-008. Build, 434 unit tests and 366 Chrome tests all pass |
| 2026-12-28 | `94f80ea` | First run. The commits of 23 and 24 December; then, in depth, importing and exporting scripts (Final Draft, Fountain, Word, laid-out text). Also by random use: the undo histories, saving and reopening, the script editor's keys, where lines wrap, the whole interface | Chrome. WebKit and Firefox not tested: their downloads are blocked by this machine's network settings | New: BUG-001, BUG-002, BUG-003 (unverified). Build, 434 unit tests and 366 Chrome tests all pass |
