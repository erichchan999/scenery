// The bar along the top of the Cards tab, as the Script tab has one: the
// tab's own menu at its start (printing the beat sheet), then Add Divider;
// the timeline's zoom and the tab's help at its end.

import { MenuAction, TabMenu } from "./Menu";
import { HelpButton } from "./HelpDialog";
import { printBeatSheet } from "../print";
import { newDivider } from "../store";
import { TimelineZoom } from "./Timeline";

export function CardsToolbar() {
  return (
    <div class="cards-toolbar">
      <TabMenu label="Cards" title="Print the beat sheet">
        <MenuAction label="Print beat sheet…" keys="Ctrl+P" run={printBeatSheet} />
      </TabMenu>
      <button type="button" class="toolbar-action" title="A divider before the scene selected (or at the end)" onClick={() => newDivider()}>
        Add Divider
      </button>
      <TimelineZoom />
      <HelpButton tab="cards" />
    </div>
  );
}
