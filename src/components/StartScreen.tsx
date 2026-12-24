import { useLayoutEffect, useRef } from "preact/hooks";
import { keptBoards, lastOpened, newBoard, openBoard, openFromList, removeFromList } from "../files";
import { downloadsOnly } from "../fileDialogs";
import { notice } from "../dialogs";
import { APP_NAME } from "../appName";
import type { KeptInfo } from "../browserBoards";
import { CloseIcon, DeleteIcon, WarningIcon } from "./icons";
import { Logo } from "./Logo";
import { ProjectPreview } from "./ProjectPreview";
import { Scenery } from "./Scenery";
import { ThemeToggle } from "./ThemeToggle";
import { shortWhen } from "./When";

/** The list as it is until the browser's storage has been read. */
const unread = keptBoards.peek();

/** A project: a small picture of it over its name. All of it opens it, but the button in its corner. */
function Project({ b, last }: { b: KeptInfo; last: boolean }) {
  const where = b.hasFile ? b.name : downloadsOnly ? "In this browser" : "No file yet";
  const about = b.summary ? `${b.summary} · ${where}` : where;
  return (
    <li class={last ? "last-opened" : undefined}>
      <button type="button" class="start-board-open" onClick={() => void openFromList(b)}>
        {last && <span class="start-board-tag">Last opened</span>}
        <ProjectPreview {...b.preview} tagged={last} />
        <span class="start-board-name" title={b.title}>
          {b.title}
        </span>
        <span class="start-board-file" title={about}>
          {about}
        </span>
        <span class="start-board-when">{shortWhen(b.modified)}</span>
      </button>
      <button
        type="button"
        class="start-board-remove icon-btn small"
        aria-label={b.hasFile ? `Remove ${b.name} from this list` : `Remove ${b.name} from this browser`}
        title={b.hasFile ? "Remove from this list (the file stays)" : "Remove from this browser"}
        onClick={() => void removeFromList(b)}
      >
        {b.hasFile ? <CloseIcon /> : <DeleteIcon />}
      </button>
    </li>
  );
}

/**
 * Shown when the page opens. With no projects yet, a title card: the app's
 * name standing in the scenery. With some, the scenery is a banner over
 * every project kept in this browser, the last one opened first.
 */
export function StartScreen() {
  const page = useRef<HTMLDivElement>(null);
  // The keys scroll it as it opens, without a click on it first.
  useLayoutEffect(() => page.current?.focus(), []);
  const boards = keptBoards.value;
  const lastId = lastOpened.value;
  const reading = boards === unread;
  // Which of the two it is shows once the list's read; but if there's one last opened, there are projects.
  if (reading && !lastId) return <div class="start" ref={page} tabIndex={-1} />;
  const any = reading || boards.length > 0;

  const corner = (
    <div class="start-corner">
      <ThemeToggle />
    </div>
  );
  const lede = (
    <p class="start-lede">
      Write the script. <span>Plan the scenes on cards.</span>
    </p>
  );
  const buttons = (
    <div class="start-row">
      <button type="button" class="btn primary" onClick={() => void newBoard()}>
        New project
      </button>
      <button type="button" class="btn" onClick={() => void openBoard()}>
        Open project…
      </button>
    </div>
  );
  const where = downloadsOnly && (
    <p class="start-where">
      Projects are kept in this browser. <span>Ctrl+S downloads a copy.</span>
    </p>
  );
  const problem = notice.value && (
    <div class="banner info start-notice" role="alert">
      <WarningIcon size={18} />
      <span class="banner-text">{notice.value}</span>
      <button type="button" class="icon-btn small" aria-label="Dismiss" title="Dismiss" onClick={() => (notice.value = null)}>
        <CloseIcon />
      </button>
    </div>
  );

  return (
    <div class="start" ref={page} tabIndex={-1}>
      {any ? (
        <>
          <header class="start-banner">
            <Scenery />
            {corner}
            <div class="start-words">
              <h1>
                <Logo size={46} />
                {APP_NAME}
              </h1>
              {lede}
              {buttons}
            </div>
          </header>
          <section class="start-boards" aria-labelledby="start-boards-heading">
            <div class="start-boards-head">
              <h2 id="start-boards-heading">Your projects</h2>
              {where}
            </div>
            <ul>
              {boards.map((b, i) => (
                <Project key={b.id} b={b} last={i === 0 && b.id === lastId} />
              ))}
            </ul>
          </section>
          {problem}
        </>
      ) : (
        <div class="start-card">
          <Scenery>
            <h1>{APP_NAME}</h1>
          </Scenery>
          {corner}
          <div class="start-words">
            {problem}
            {lede}
            {buttons}
            {where}
          </div>
        </div>
      )}
    </div>
  );
}
