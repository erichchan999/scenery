import { useLayoutEffect, useRef } from "preact/hooks";
import { question } from "../dialogs";
import { Modal } from "./Modal";

/**
 * Asked before something goes that can't simply be put back. It opens with
 * the keyboard on Cancel: Enter pressed in passing loses nothing.
 */
export function QuestionDialog() {
  const q = question.value!;
  const cancel = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => cancel.current!.focus(), []);
  return (
    <Modal title={q.title} says={q.detail} onClose={() => q.answer(false)}>
      <div class="modal-actions">
        <button ref={cancel} type="button" class="btn" onClick={() => q.answer(false)}>
          Cancel
        </button>
        <button type="button" class="btn danger" onClick={() => q.answer(true)}>
          {q.action}
        </button>
      </div>
    </Modal>
  );
}
