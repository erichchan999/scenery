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
| [BUG-001](#bug-001) | Ctrl+Z on one tab wipes later work on the other, after a version from outside was loaded | High | Open | 1 | 2026-12-28 |
| [BUG-002](#bug-002) | Skin-toned, flag and family emoji are counted 2 to 4 times too wide, so print and screen break lines differently | Low | Open | 1 | 2026-12-28 |
| [BUG-003](#bug-003) | A new comment or note half written is lost if its margin is hidden, or the draft locked | Low | Unverified | 1 | 2026-12-28 |

## Open

### BUG-001

**Ctrl+Z on one tab wipes later work on the other, after a version from outside was loaded**

- **Severity:** High (script or cards vanish without a word, and that's saved a moment later)
- **Status:** Open
- **Where:** `src/store.ts:399` (`replaceBoard`), `src/store.ts:278` (`apply`), `src/store.ts:255` (`applyDraft`)
- **First seen:** 2026-12-28, `94f80ea`
- **Last seen:** 2026-12-28, `94f80ea`
- **Nights seen:** 1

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

### BUG-002

**Skin-toned, flag and family emoji are counted 2 to 4 times too wide, so print and screen break lines differently**

- **Severity:** Low
- **Status:** Open
- **Where:** `src/paginate.ts:39` (`thirds`), used in `wrap` at `src/paginate.ts:125`
- **First seen:** 2026-12-28, `94f80ea`
- **Last seen:** 2026-12-28, `94f80ea`
- **Nights seen:** 1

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
- **Last seen:** 2026-12-28, `94f80ea`
- **Nights seen:** 1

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

## Not reproducing

None yet.

## Run history

The last 30 runs, newest first.

| Date | Commit | Area covered | Browsers | Result |
|---|---|---|---|---|
| 2026-12-28 | `94f80ea` | First run. The commits of 23 and 24 December; then, in depth, importing and exporting scripts (Final Draft, Fountain, Word, laid-out text). Also by random use: the undo histories, saving and reopening, the script editor's keys, where lines wrap, the whole interface | Chrome. WebKit and Firefox not tested: their downloads are blocked by this machine's network settings | New: BUG-001, BUG-002, BUG-003 (unverified). Build, 434 unit tests and 366 Chrome tests all pass |
