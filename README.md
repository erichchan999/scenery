# Scenery

Write a screenplay, and lay out its scenes on index cards. A project has two
tabs: **Script**, a screenplay editor that keeps to the standard format as you
type (prints it, title page and all, exports it to Final Draft, Fountain
and Word, or as a project of its own, and imports scripts from them or from
text as new drafts), and **Cards**, a freeform **scratch area** for loose
ideas above a **timeline** that is the story. The two are separate; use
either or both. It's one page that runs in the browser. Every project is
kept in the browser's own storage, and in Chrome or Edge it can also be
saved to a `.scenery` file on your disk.

Live at <https://scenery-42v.pages.dev>. How it behaves, and what it
deliberately leaves out: [SCOPE.md](SCOPE.md).

## Working on it

| Command | Does |
|---|---|
| `npm install` | Installs the tools (Node 24; see `.node-version`) |
| `npm run dev` | Live-reloading dev server |
| `npm run build` | Type-checks, then writes the site to `dist/` |
| `npm test` | Unit tests (`src/**/*.test.ts`) |
| `npx playwright install webkit firefox` | Once, and after updating Playwright: the test builds of WebKit (what Safari is made on) and Firefox |
| `npm run e2e` | Builds, then drives the built page in your installed Chrome, WebKit and Firefox (`e2e/`). For one of them: `npm run e2e -- --project=chrome` (or `webkit`, `firefox`) |

The app's mark is `src/logo.svg`. After changing it, redraw the icons in
`public/` from it with `node scripts/make-icons.mjs`.

### Tests

The unit tests run the file and storage logic (`src/files.test.ts`) against
stand-in files and an in-memory stand-in for the browser's storage.

The e2e tests serve the built `dist/index.html` on `http://localhost:4179`.
Chrome's real file dialogs can't be clicked by a test, so they're swapped for
files in Chrome's private in-browser file system (`e2e/fakeFiles.ts`).
Everything after the dialog (writes, timestamps, remembering the file) is
Chrome's own code.
`e2e/browser.spec.ts` takes Chrome's file access away before the app starts,
which is how Firefox and Safari look to the app.

The same tests run in WebKit and Firefox, but for those of saving into files
(`e2e/files.spec.ts`), which only Chrome can do. A few others are skipped
there, each saying why: they need Chrome's own debugging tools (printing to a
PDF, typing as an input method does), or a clipboard those test builds don't have.

Playwright's WebKit on Windows isn't Safari on an iPhone or a Mac: it catches
much of what they'd get wrong, not all of it.

## How the code is laid out

| File | What it is |
|---|---|
| `src/model.ts` | The project's types (called a board in the code) and the cards' layout sizes |
| `src/ops.ts` | Pure edits to the cards: add, remove, move, colour, duplicate |
| `src/store.ts` | The project, the tab showing and how the tabs are arranged, selection and editing state; each tab's undo and redo |
| `src/tabs.ts` | How the tabs are arranged (one at a time, or side by side), and what dragging a tab somewhere does |
| `src/geometry.ts` | Zoom and pan, the splits between areas and tabs, and how far each can go |
| `src/files.ts` | The open project: opening, creating, saving, and what happens when saving can't go ahead |
| `src/browserBoards.ts`, `src/idb.ts` | Projects kept in the browser (IndexedDB) |
| `src/fileFormat.ts`, `src/read.ts` | The `.scenery` file: writing and (forgivingly) reading it |
| `src/prefs.ts` | What the browser remembers apart from any project: the theme, the tabs last used, what's shown beside the page |
| `src/summary.ts` | What a project holds, for the start screen: in words ("17 cards · 34 pages"), and the little of it that's drawn small |
| `src/sceneryPaths.ts` | The start screen's scenery as drawn: the outline of each painted flat. `components/Scenery.tsx` puts them together, `styles/start.css` paints and moves them |
| `src/cardClip.ts`, `src/cardClipboard.ts` | Copy, cut and paste of cards: what's copied, and the browser's copy and paste on the board |
| `src/drag.ts`, `src/dropTarget.ts`, `src/pointer.ts` | Dragging cards and the timeline's dividers, where a drop lands, and where the mouse is |
| `src/script.ts` | The script: its elements and where each sits on the page, and pure edits to its lines |
| `src/scriptEditor.ts`, `src/scriptHandle.ts` | The script editor: one `contenteditable` it draws itself, every key and paste that crosses lines handled by hand; and a handle on it for the toolbar, the margin and the find panel |
| `src/scriptClip.ts` | Lines of script on the clipboard, elements and all |
| `src/bodyClip.ts` | What comments and notes say on the clipboard: words, script, pictures and songs together |
| `src/scriptComplete.ts` | The suggestions while typing a scene, a name or a transition |
| `src/find.ts` | Finding text in the script (Ctrl+F) |
| `src/paginate.ts` | The script laid out on pages, as it prints: page breaks, (MORE) and (CONT'D) |
| `src/drafts.ts` | The script's drafts and the notes and comments on them: pure changes to a project |
| `src/anchors.ts` | Where comments and notes are as the script changes: they move with the text round them |
| `src/blocks.ts`, `src/pictures.ts` | What notes, comments and replies say (text, script, a picture, a song on Spotify), and pictures shrunk to keep in the project |
| `src/compare.ts`, `src/textDiff.ts` | Two drafts compared scene by scene |
| `src/exportScript.ts`, `src/docx.ts`, `src/exportDraft.ts`, `src/exportScriptFile.ts` | The script as Final Draft, Fountain and Word files, or a draft as a project of its own, and choosing which and saving it |
| `src/importScript.ts`, `src/importDocx.ts`, `src/importScriptFile.ts` | Final Draft, Fountain, Word and laid-out text read in as a new draft, and picking or dropping the file (a script or a project) |
| `src/importDraft.ts`, `src/importDraftFile.ts` | Another project file's drafts brought in as new drafts, and which of them to import |
| `src/titlePage.ts` | The title page laid out: what goes in the middle and at the bottom corners |
| `src/print.tsx` | What prints: the beat sheet, or the title page and the script's pages |
| `src/styles/` | The look of everything but its colours. `base.css` has what's shared (sizes, corners, timings, buttons, boxes, key caps); the rest are a file for each part of the app, and `contrast.css` for Windows' contrast themes |
| `src/theme.ts`, `src/themes/` | Night or day: which one is picked, and each one's colours. `dark.css` lists every variable a theme sets; `src/styles/` uses no colour of its own |
| `src/fileDialogs.ts` | Asking for a file, to open or to save to: the browser's own dialogs, or a file box and downloads where it has none |
| `src/dialogs.ts` | Which dialog is open, asking before something's done (`ask`), and passing messages (`notice`) |
| `src/dom.ts`, `src/words.ts` | Small helpers: keys and the page; counts, dates, names and errors in words |
| `src/sample.ts` | A made-up project for the tests (the app doesn't ship it) |
| `src/main.tsx`, `src/components/` | Starting up, and the UI (Preact). Every icon is in `icons.tsx`; any element's `title` shows as the app's own tooltip (`Tooltip.tsx`) |

A module named `…File.ts` picks the file (or saves it) for the one of the
same name without `File`, which only reads or writes what's in it:
`importScript.ts` and `importScriptFile.ts`, `exportScript.ts` and
`exportScriptFile.ts`, `importDraft.ts` and `importDraftFile.ts`.

Built with Vite, TypeScript and Preact into a single self-contained
`index.html`. The drag system is hand-written: one system for the scratch
area, the timeline and drags between them, which drag libraries handle poorly
together with pan and zoom. So is the script editor: a screenplay is a list of
lines, each one element, which a rich-text editor would fight.

## The site

Cloudflare Pages builds and publishes it on every push to `main` (build
command `npm run build`, output `dist/`); other branches get their own preview
addresses. Nothing runs on a server, and projects are never sent anywhere.

- `index.html`: the whole app, with a Content Security Policy written in at
  build time that allows only the app's own script and no network access to
  other sites, but for Spotify's player in a frame (a song in a note or
  comment).
- `manifest.webmanifest` and the icons: Chrome can install it as an app.
- `licenses.txt`: the licences of the fonts and icons that go out in the page.
- `sw.js`: opens the app offline; online, it always fetches the latest
  version first.
- `_headers`: extra security headers Cloudflare sends.

The website and the page opened from disk are different addresses to the
browser, so each has its own list of projects.

## Licence

[MIT](LICENSE). The fonts and icons built into the page keep their own licences,
listed in [public/licenses.txt](public/licenses.txt).
