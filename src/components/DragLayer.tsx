import { dividerName } from "../model";
import type { Rect } from "../geometry";
import { board } from "../store";
import { dragView } from "../drag";
import { CardFace, colorStyle } from "./CardView";

/** Where in the timeline a drop would go: a bar between two cards, or a line across. */
const Marker = ({ rect: { x, y, w, h } }: { rect: Rect }) => (
  <div class={`drop-marker${w > h ? " across" : ""}`} style={{ left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` }} />
);

/** The drag preview and the timeline insertion marker, above everything. */
export function DragLayer() {
  const view = dragView.value;
  if (!view) return null;
  const { cards, timeline } = board.value;
  const top = view.ghost[view.ghost.length - 1];

  return (
    <div class={`drag-layer${view.valid ? "" : " invalid"}`} aria-hidden="true">
      {view.ghost.map((g) => {
        const style = { left: `${g.x}px`, top: `${g.y}px`, width: `${g.w}px`, height: `${g.h}px`, transform: `scale(${g.scale})`, "--zoom": g.scale };
        if (g.kind === "divider") {
          const item = timeline.find((i) => i.id === g.id);
          return (
            <div class="ghost ghost-divider" key={g.id} style={style}>
              {item?.type === "divider" ? dividerName(item.label) : ""}
            </div>
          );
        }
        const card = cards[g.id];
        if (!card) return null;
        return (
          <div class="ghost" key={g.id} style={style}>
            <article class={`card ${g.variant}`} style={colorStyle(card.color)}>
              <CardFace card={card} />
            </article>
          </div>
        );
      })}
      {/* After the preview, so it shows on top of it. (An empty timeline shows the first card's place instead.) */}
      {view.marker && timeline.length > 0 && <Marker rect={view.marker} />}
      {view.count > 1 && top && (
        <div class="drag-count" style={{ left: `${top.x + top.w * top.scale - 10}px`, top: `${top.y - 10}px` }}>
          {view.count}
        </div>
      )}
    </div>
  );
}
