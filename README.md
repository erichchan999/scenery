# Scenery

Lay out a screenplay's scenes on index cards: a freeform **scratch area** for
loose ideas, and a **timeline** that is the story. It's one page that runs in
the browser. Every board is kept in the browser's own storage, and in Chrome
or Edge it can also be saved to a `.scenery` file on your disk.

Live at <https://scenery-42v.pages.dev>. How it behaves, and what it
deliberately leaves out: [SCOPE.md](SCOPE.md).

## Working on it

| Command | Does |
|---|---|
| `npm install` | Installs the tools (Node 24; see `.node-version`) |
| `npm run dev` | Live-reloading dev server |
| `npm run build` | Type-checks, then writes the site to `dist/` |
| `npm test` | Unit tests (`src/**/*.test.ts`) |
| `npm run e2e` | Builds, then drives the built page in your installed Chrome (`e2e/`) |

Redraw the icons in `public/` with `node scripts/make-icons.mjs`, and the
Sketch theme's hand-drawn shapes with `node scripts/make-sketch.mjs`.

### Tests

The unit tests run the file and storage logic (`src/files.test.ts`) against
stand-in files and an in-memory stand-in for the browser's storage.

The e2e tests open the built `dist/index.html` from disk in Chrome. Chrome's
real file dialogs can't be clicked by a test, so the file tests serve the page
on `http://localhost:4179` instead and swap the dialogs for files in Chrome's
private in-browser file system (`e2e/fakeFiles.ts`). Everything after the
dialog (writes, timestamps, remembering the file) is Chrome's own code.
`e2e/browser.spec.ts` takes Chrome's file access away before the app starts,
which is how Firefox and Safari look to the app.

## How the code is laid out

| File | What it is |
|---|---|
| `src/model.ts` | The board's types and layout sizes |
| `src/ops.ts` | Pure board edits: add, remove, move, colour, duplicate |
| `src/store.ts` | The board, selection and editing state; undo and redo |
| `src/files.ts` | The open board: opening, creating, saving, and what happens when saving can't go ahead |
| `src/browserBoards.ts`, `src/idb.ts` | Boards kept in the browser (IndexedDB) |
| `src/fileFormat.ts` | The `.scenery` file: writing and (forgivingly) reading it |
| `src/clip.ts`, `src/clipboard.ts` | Copy, cut and paste |
| `src/drag.ts`, `src/dropTarget.ts` | Dragging cards and act breaks, and where a drop lands |
| `src/print.tsx` | The printed beat sheet |
| `src/theme.ts`, `src/themes/` | The themes: which one is picked, and each one's colours and fonts. `dark.css` lists every variable a theme sets; `styles.css` uses no colour of its own |
| `src/components/` | The UI (Preact) |

Built with Vite, TypeScript and Preact into a single self-contained
`index.html`. The drag system is hand-written: one system for the scratch
area, the timeline and drags between them, which drag libraries handle poorly
together with pan and zoom.

## The site

Cloudflare Pages builds and publishes it on every push to `main` (build
command `npm run build`, output `dist/`); other branches get their own preview
addresses. Nothing runs on a server, and boards are never sent anywhere.

- `index.html`: the whole app, with a Content Security Policy written in at
  build time that allows only the app's own script and no network access to
  other sites.
- `manifest.webmanifest` and the icons: Chrome can install it as an app.
- `sw.js`: opens the app offline; online, it always fetches the latest
  version first.
- `_headers`: extra security headers Cloudflare sends.

The website and the page opened from disk are different addresses to the
browser, so each has its own list of boards.
