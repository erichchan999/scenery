import { browserBoards, keptInBrowser, newBoard, notice, openBoard, openKept, recent, removeKept, reopen } from "../files";
import { APP_NAME } from "../appName";

/** "14:05" today, "12 Dec" this year, else "12 Dec 2025". */
function when(ms: number) {
  const d = new Date(ms);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
  const year = d.getFullYear() === now.getFullYear() ? undefined : "numeric";
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short", year });
}

/**
 * Shown when the page opens: reopen the last board, start one, or open one.
 * Where boards are kept in the browser, the others kept there are listed too.
 */
export function StartScreen() {
  const r = recent.value;
  const others = keptInBrowser ? browserBoards.value : [];
  return (
    <div class="start">
      <div class="start-panel">
        <h1>{APP_NAME}</h1>
        <p class="start-lede">Lay out your screenplay's scenes on cards.</p>

        {notice.value && (
          <p class="start-notice" role="alert">
            {notice.value}
          </p>
        )}

        {r && (
          <button type="button" class="start-reopen primary" onClick={() => void reopen()}>
            <span class="start-reopen-label">Reopen</span>
            <span class="start-reopen-name">{r.name}</span>
          </button>
        )}
        <div class="start-row">
          <button type="button" class={r ? "" : "primary"} onClick={() => void newBoard()}>
            {keptInBrowser ? "New board" : "New board…"}
          </button>
          <button type="button" onClick={() => void openBoard()}>
            Open board…
          </button>
        </div>

        {others.length > 0 && (
          <section class="start-kept" aria-labelledby="start-kept-heading">
            <h2 id="start-kept-heading">Also in this browser</h2>
            <ul>
              {others.map((b) => (
                <li key={b.id}>
                  <button type="button" class="start-kept-open" onClick={() => void openKept(b)}>
                    <span class="start-kept-name">{b.title}</span>
                    <span class="start-kept-when">{when(b.modified)}</span>
                  </button>
                  <button
                    type="button"
                    class="start-kept-remove"
                    aria-label={`Remove ${b.title} from this browser`}
                    title="Remove from this browser"
                    onClick={() => void removeKept(b)}
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        {keptInBrowser && (
          <p class="start-where">
            This browser can't save into files on your disk, so {APP_NAME} keeps your boards in it. File → Download a copy saves one as a
            file.
          </p>
        )}
      </div>
    </div>
  );
}
