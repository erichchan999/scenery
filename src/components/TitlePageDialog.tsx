import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { titlePageOpen } from "../dialogs";
import { Modal } from "./Modal";
import { board, changeDraft, currentDraft } from "../store";
import { DEFAULT_CREDIT, TITLE_PAGE_FIELDS, UNTITLED, type TitlePage } from "../model";

const close = () => (titlePageOpen.value = false);

/**
 * File → Script → Title page: the title (the project's own) and what goes
 * round it, on the draft being worked on (each draft has its own). Saved
 * together as one change to the draft, which Ctrl+Z on the Script tab takes back.
 */
export function TitlePageDialog() {
  const b = board.peek();
  const [title, setTitle] = useState(b.title);
  const [page, setPage] = useState<TitlePage>(currentDraft(b).titlePage);
  const first = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => first.current?.focus(), []);
  const today = new Date().toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });

  const save = () => {
    const t = title.trim() || UNTITLED;
    const next: TitlePage = { ...page };
    for (const k of TITLE_PAGE_FIELDS) next[k] = next[k].replace(/\s+$/, "");
    const old = board.value;
    const oldPage = currentDraft(old).titlePage;
    const samePage = TITLE_PAGE_FIELDS.every((k) => next[k] === oldPage[k]);
    if (t !== old.title || !samePage)
      changeDraft(
        (d) => (samePage ? d : { ...d, titlePage: next }),
        (cur) => (cur.title === t ? cur : { ...cur, title: t }),
      );
    close();
  };

  const field = (k: keyof TitlePage) => ({
    value: page[k],
    onInput: (e: Event) => setPage({ ...page, [k]: (e.currentTarget as HTMLInputElement | HTMLTextAreaElement).value }),
  });

  return (
    <Modal title="Title page" onClose={close}>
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
        <label>
          <span>Title</span>
          <input ref={first} value={title} onInput={(e) => setTitle(e.currentTarget.value)} />
        </label>
        <div class="title-form-row">
          <label class="title-credit">
            <span>Credit</span>
            <input placeholder={DEFAULT_CREDIT} {...field("credit")} />
          </label>
          <label>
            <span>Author</span>
            <textarea rows={2} {...field("authors")} />
          </label>
        </div>
        <label>
          <span>Based on</span>
          <input placeholder="Based on the novel by…" {...field("source")} />
        </label>
        <div class="title-form-row">
          <label>
            <span>Contact</span>
            <textarea rows={4} placeholder={"Name\nAddress\nPhone, email"} {...field("contact")} />
          </label>
          <label>
            <span>Draft</span>
            <textarea rows={2} placeholder={`First draft\n${today}`} {...field("draft")} />
          </label>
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
