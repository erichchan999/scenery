import { canUseFiles, newBoard, notice, openBoard, recent, reopen } from "../files";
import { APP_NAME } from "../appName";

/** Shown when the page opens: reopen the last board, start one, or open one. */
export function StartScreen() {
  const r = recent.value;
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

        {canUseFiles ? (
          <>
            {r && (
              <button type="button" class="start-reopen primary" onClick={() => void reopen()}>
                <span class="start-reopen-label">Reopen</span>
                <span class="start-reopen-name">{r.name}</span>
              </button>
            )}
            <div class="start-row">
              <button type="button" class={r ? "" : "primary"} onClick={() => void newBoard()}>
                New board…
              </button>
              <button type="button" onClick={() => void openBoard()}>
                Open board…
              </button>
            </div>
          </>
        ) : (
          <p class="start-notice" role="alert">
            Scenery needs Chrome to open and save boards. Open this page in Chrome.
          </p>
        )}
      </div>
    </div>
  );
}
