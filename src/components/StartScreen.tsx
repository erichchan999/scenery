import { downloadsOnly, keptBoards, lastOpened, newBoard, notice, openBoard, openFromList, removeFromList } from "../files";
import { APP_NAME } from "../appName";
import { ThemePicker } from "./ThemePicker";

/** "14:05" today, "12 Dec" this year, else "12 Dec 2025". */
function when(ms: number) {
  const d = new Date(ms);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
  const year = d.getFullYear() === now.getFullYear() ? undefined : "numeric";
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short", year });
}

/**
 * Shown when the page opens: start a board or open one, and every board
 * kept in this browser in one list, the last one opened at the top.
 */
export function StartScreen() {
  const boards = keptBoards.value;
  const lastId = lastOpened.value;
  return (
    <div class="start">
      <div class="start-panel">
        <h1>{APP_NAME}</h1>
        <p class="start-lede">Write your screenplay, and lay out its scenes on cards.</p>

        {notice.value && (
          <p class="start-notice" role="alert">
            {notice.value}
          </p>
        )}

        <div class="start-row">
          <button type="button" class={boards.length > 0 ? "" : "primary"} onClick={() => void newBoard()}>
            New project
          </button>
          <button type="button" onClick={() => void openBoard()}>
            Open project…
          </button>
        </div>

        {boards.length > 0 && (
          <section class="start-boards" aria-labelledby="start-boards-heading">
            <h2 id="start-boards-heading">Your projects</h2>
            <ul>
              {boards.map((b, i) => {
                const where = b.hasFile ? b.name : downloadsOnly ? "In this browser" : "No file yet";
                const about = b.summary ? `${b.summary} · ${where}` : where;
                return (
                  <li key={b.id} class={i === 0 && b.id === lastId ? "last-opened" : undefined}>
                    <button type="button" class="start-board-open" title={`${b.title}\n${about}`} onClick={() => void openFromList(b)}>
                      <span class="start-board-text">
                        {i === 0 && b.id === lastId && <span class="start-board-tag">Last opened</span>}
                        <span class="start-board-name">{b.title}</span>
                        <span class="start-board-file">{about}</span>
                      </span>
                      <span class="start-board-when">{when(b.modified)}</span>
                    </button>
                    <button
                      type="button"
                      class="start-board-remove"
                      aria-label={b.hasFile ? `Remove ${b.name} from this list` : `Remove ${b.name} from this browser`}
                      title={b.hasFile ? "Remove from this list (the file stays)" : "Remove from this browser"}
                      onClick={() => void removeFromList(b)}
                    >
                      ×
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {downloadsOnly && (
          <p class="start-where">
            This browser can't save into files on your disk, so {APP_NAME} keeps your projects in it. Ctrl+S downloads a copy as a file.
          </p>
        )}

        <ThemePicker />
      </div>
    </div>
  );
}
