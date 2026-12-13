import { UNTITLED_SECTION } from "../model";
import { board } from "../store";
import { dragView } from "../drag";
import { CardFace, colorStyle, lookOf } from "./CardView";

/** The drag preview and the timeline insertion marker, above everything. */
export function DragLayer() {
  const view = dragView.value;
  if (!view) return null;
  const { cards, timeline } = board.value;
  const top = view.ghost[view.ghost.length - 1];

  return (
    <div class={`drag-layer${view.valid ? "" : " invalid"}`} aria-hidden="true">
      {view.ghost.map((g) => {
        const style = { left: `${g.x}px`, top: `${g.y}px`, width: `${g.w}px`, height: `${g.h}px`, transform: `scale(${g.scale})` };
        if (g.kind === "divider") {
          const item = timeline.find((i) => i.id === g.id);
          return (
            <div class="ghost ghost-divider" key={g.id} style={style}>
              {item?.type === "divider" ? item.label || UNTITLED_SECTION : ""}
            </div>
          );
        }
        const card = cards[g.id];
        if (!card) return null;
        return (
          <div class="ghost" key={g.id} style={style}>
            <article class={`card ${g.variant}`} data-look={lookOf(g.id)} style={colorStyle(card.color)}>
              <CardFace card={card} />
            </article>
          </div>
        );
      })}
      {/* After the preview, so it shows on top of it. */}
      {view.marker && (
        <div class="drop-marker" style={{ left: `${view.marker.x}px`, top: `${view.marker.y}px`, width: `${view.marker.w}px`, height: `${view.marker.h}px` }} />
      )}
      {view.count > 1 && top && (
        <div class="drag-count" style={{ left: `${top.x + top.w * top.scale - 10}px`, top: `${top.y - 10}px` }}>
          {view.count}
        </div>
      )}
    </div>
  );
}
