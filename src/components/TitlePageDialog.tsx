import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { titlePageOpen } from "../dialogs";
import { Modal } from "./Modal";
import { board, changeDraft, currentDraft, setTitlePageShown, showTitlePage } from "../store";
import { DEFAULT_CREDIT, TITLE_PAGE_FIELDS, UNTITLED, type TitlePage } from "../model";
import { TITLE_ROW, titlePageText, type MiddlePart, type TitlePageText } from "../titlePage";

const close = () => (titlePageOpen.value = false);

/** A part of the title page a box is for: the title, or one of the page's own. */
type Part = "title" | keyof TitlePage;

/**
 * The title page's text where it goes on the page, as it prints: the title
 * a third of the way down with who wrote it under it, the contact details
 * bottom left, the draft bottom right. The lines of `lit` stand out.
 */
export function TitlePageSheet({ t, lit }: { t: TitlePageText; lit?: Part | null }) {
  const rows = (lines: string[], parts: (MiddlePart | Part)[]) =>
    lines.map((r, i) => (
      <div key={i} class={lit && parts[i] === lit ? "lit" : undefined}>
        {r || "\u00a0"}
      </div>
    ));
  return (
    <>
      <div class="title-middle" style={{ top: `${TITLE_ROW}em` }}>
        {rows(t.middle, t.middleParts)}
      </div>
      {t.contact.length > 0 && <div class="title-contact">{rows(t.contact, t.contact.map(() => "contact"))}</div>}
      {t.draft.length > 0 && <div class="title-draft">{rows(t.draft, t.draft.map(() => "draft"))}</div>}
    </>
  );
}

/** "21 December 2026". */
const todayText = () => new Date().toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });

/**
 * Script → Title page…: the title (the project's own) and what goes round it,
 * on the draft being worked on (each draft has its own), with the page as it
 * prints beside them. What's in a box is what prints, and an empty box prints
 * nothing: nothing is filled in but the credit, which a title page with a
 * name on it always has (Written by, unless it's changed). Saved together as
 * one change to the draft, which Ctrl+Z on the Script tab takes back.
 */
export function TitlePageDialog() {
  const b = board.peek();
  const [title, setTitle] = useState(b.title);
  const [page, setPage] = useState<TitlePage>(() => {
    const p = currentDraft(b).titlePage;
    return { ...p, credit: p.credit.trim() || DEFAULT_CREDIT };
  });
  const [shown, setShown] = useState(showTitlePage.peek());
  const [focused, setFocused] = useState<Part | null>("title");
  const first = useRef<HTMLInputElement>(null);
  const draftBox = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => first.current?.focus(), []);

  const set = (k: keyof TitlePage, v: string) => setPage((p) => ({ ...p, [k]: v }));

  const save = () => {
    const t = title.trim() || UNTITLED;
    const next: TitlePage = { ...page };
    for (const k of TITLE_PAGE_FIELDS) next[k] = next[k].replace(/\s+$/, "");
    // The usual credit is kept as none: it's what none prints.
    if (!next.credit.trim() || next.credit.trim() === DEFAULT_CREDIT) next.credit = "";
    const old = board.value;
    const oldPage = currentDraft(old).titlePage;
    const samePage = TITLE_PAGE_FIELDS.every((k) => next[k] === oldPage[k]);
    if (t !== old.title || !samePage)
      changeDraft(
        (d) => (samePage ? d : { ...d, titlePage: next }),
        (cur) => (cur.title === t ? cur : { ...cur, title: t }),
      );
    if (shown !== showTitlePage.peek()) setTitlePageShown(shown);
    close();
  };

  /** The box for a part of the page: its text, and it lights up its lines on the page while it has the keyboard. */
  const field = (k: keyof TitlePage) => ({
    value: page[k],
    onInput: (e: Event) => set(k, (e.currentTarget as HTMLInputElement | HTMLTextAreaElement).value),
    onFocus: () => setFocused(k),
    onBlur: () => setFocused(null),
  });

  const today = todayText();
  const hasToday = page.draft.includes(today);
  const addToday = () => {
    const d = page.draft.replace(/\s+$/, "");
    set("draft", d ? `${d}\n${today}` : today);
    requestAnimationFrame(() => {
      const box = draftBox.current;
      if (!box) return;
      box.focus();
      box.setSelectionRange(box.value.length, box.value.length);
    });
  };

  const preview = titlePageText(title.trim() || UNTITLED, page);

  return (
    <Modal title="Title page" onClose={close} wide>
      <form
        class="title-form"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
        onKeyDown={(e) => {
          // Ctrl+Enter saves from anywhere, the boxes of several lines too.
          if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            save();
          }
        }}
      >
        <div class="title-form-body">
          <div class="title-fields">
            <label class="title-field">
              <span class="title-label">
                Title <span class="title-hint">The project's name too</span>
              </span>
              <input ref={first} value={title} onInput={(e) => setTitle(e.currentTarget.value)} onFocus={() => setFocused("title")} onBlur={() => setFocused(null)} />
            </label>
            <div class="title-form-row">
              <label class="title-field title-credit">
                <span class="title-label">Credit</span>
                <input
                  {...field("credit")}
                  onBlur={() => {
                    setFocused(null);
                    // A name on the title page always has a credit over it: emptied, it's the usual one again.
                    if (!page.credit.trim()) set("credit", DEFAULT_CREDIT);
                  }}
                />
              </label>
              <label class="title-field">
                <span class="title-label">
                  Author <span class="title-hint">One name a line</span>
                </span>
                <textarea rows={2} {...field("authors")} />
              </label>
            </div>
            <label class="title-field">
              <span class="title-label">Based on</span>
              <textarea rows={2} {...field("source")} />
            </label>
            <div class="title-form-row">
              <label class="title-field">
                <span class="title-label">Contact</span>
                <textarea rows={4} {...field("contact")} />
              </label>
              <div class="title-field">
                <span class="title-label">
                  <label for="title-page-draft">Draft</label>
                  <button type="button" class="title-today" disabled={hasToday} title={hasToday ? "Today's date is in already" : `Add ${today}`} onClick={addToday}>
                    + Today's date
                  </button>
                </span>
                <textarea id="title-page-draft" rows={4} ref={draftBox} {...field("draft")} />
              </div>
            </div>
            <label class="title-show">
              <input type="checkbox" checked={shown} onChange={(e) => setShown(e.currentTarget.checked)} />
              Show it before page 1, and print and export it
            </label>
          </div>
          <figure class="title-preview-wrap" aria-hidden="true">
            <div class={`screen-title-page title-preview${shown ? "" : " hidden"}`}>
              <TitlePageSheet t={preview} lit={focused} />
            </div>
            <figcaption>{shown ? "As it prints" : "Hidden: not shown, printed or exported"}</figcaption>
          </figure>
        </div>
        <div class="modal-actions">
          <button type="button" onClick={close}>
            Cancel
          </button>
          <button type="submit" class="primary">
            Save
          </button>
        </div>
      </form>
    </Modal>
  );
}
