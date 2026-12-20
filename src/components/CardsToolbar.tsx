// The bar along the top of the Cards tab, as the Script tab has one: the
// tab's own menu at its start (printing the beat sheet), then Add Section;
// the timeline's zoom and the tab's help at its end.

import { TabMenu } from "./TabMenu";
import { MenuAction } from "./Comments";
import { HelpButton } from "./HelpDialog";
import { printBeatSheet } from "../print";
import { newActBreak } from "../store";
import { TimelineZoom } from "./Timeline";

export function CardsToolbar() {
  return (
    <div class="cards-toolbar">
      <TabMenu label="Cards" title="Print the beat sheet">
        {(close) => <MenuAction label="Print beat sheet…" keys="Ctrl+P" run={printBeatSheet} close={close} />}
      </TabMenu>
      <button type="button" class="toolbar-action" title="A section before the scene selected (or at the end)" onClick={() => newActBreak()}>
        Add Section
      </button>
      <TimelineZoom />
      <HelpButton tab="cards" />
    </div>
  );
}
