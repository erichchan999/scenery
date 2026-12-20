import type { Board, Card, TimelineItem } from "./model";
import type { ElementType, ScriptLine } from "./script";
import { firstDraft } from "./drafts";

// A made-up board for the tests. Not part of the app: nothing the app ships imports it.

// Each card: its first line, then the rest of its text.
const scenes: [string, string, Card["color"]][] = [
  ["INT. TAXI - NIGHT", "Ruth drives the empty city, listening to her late husband's voice notes.", "yellow"],
  ["EXT. 24-HOUR LAUNDROMAT - NIGHT", "A soaked teenager flags her down, clutching a duffel bag she won't let go of.", "green"],
  ["INT. TAXI - CONTINUOUS", "Destination: the coast. Cash up front. Far too much cash.", "yellow"],
  ["INT. DISPATCH OFFICE - NIGHT", "Len notices Ruth's GPS has gone dark.", "blue"],
  ["EXT. MOTORWAY SERVICES - NIGHT", "Petrol, bad coffee, and a news alert with the girl's face on it.", "red"],
  ["INT. TAXI - NIGHT", "Ruth asks one question too many. Ama asks one back.", "yellow"],
  ["EXT. ROADBLOCK - NIGHT", "Police lights ahead. Ruth takes the farm track.", "red"],
  ["INT. FARMHOUSE KITCHEN - NIGHT", "Shelter with an old friend who wants no part of it.", null],
  ["INT. DISPATCH OFFICE - DAWN", "Len covers for Ruth and lies to the detective.", "blue"],
  ["EXT. COASTAL ROAD - DAWN", "The duffel bag opens. It isn't money.", "green"],
  ["EXT. HARBOUR - MORNING", "The boat Ama was promised isn't there.", "green"],
  ["INT. TAXI - MORNING", "Ruth plays the last voice note and turns the car around.", "yellow"],
];

const loose: [string, string, Card["color"], number, number][] = [
  ["Flashback?", "Ruth and her husband's first fare together. Maybe too sweet.", "yellow", 40, 40],
  ["Len's backstory", "Was he ever a cop? Could pay off the lie in the dispatch scene.", "blue", 300, 70],
  ["INT. POLICE STATION - DAY", "Detective interviews Len. Might be redundant.", "red", 580, 30],
  ["Cold open, alt", "Start on the harbour and flash back to the laundromat?", null, 130, 240],
  ["Ama's phone", "Who keeps calling her? Set up for act three.", "green", 430, 260],
];

const actBreaks: Record<number, string> = { 0: "Act I", 4: "Act II", 9: "Act III" };

export function sampleBoard(): Board {
  const cards: Board["cards"] = {};
  const timeline: TimelineItem[] = [];
  scenes.forEach(([first, rest, color], i) => {
    if (actBreaks[i]) timeline.push({ type: "divider", id: `d${i}`, label: actBreaks[i] });
    cards[`c${i + 1}`] = { text: `${first}\n${rest}`, color };
    timeline.push({ type: "card", id: `c${i + 1}` });
  });
  const scratch: Board["scratch"] = {};
  loose.forEach(([first, rest, color, x, y], i) => {
    cards[`s${i + 1}`] = { text: `${first}\n${rest}`, color };
    scratch[`s${i + 1}`] = { x, y };
  });
  return { title: "The Last Fare", cards, timeline, scratch, drafts: [firstDraft(sampleScript())], people: {}, deleted: [] };
}

/** The script's opening: a little over two pages. */
export function sampleScript(): ScriptLine[] {
  const S = "scene", A = "action", C = "character", P = "parenthetical", D = "dialogue", T = "transition";
  const lines: [ElementType, string][] = [
    [T, "FADE IN:"],
    [S, "INT. TAXI - NIGHT"],
    [A, "Rain on the windscreen. RUTH (60s), a cardigan over her driver's fleece, steers through an empty city. Her phone sits in the cup holder, playing a voice note."],
    [C, "FRANK (V.O.)"],
    [D, "Don't wait up, love. Back by two. Three at the latest."],
    [A, "Ruth smiles at nothing. She plays it again."],
    [S, "EXT. 24-HOUR LAUNDROMAT - NIGHT"],
    [A, "Strip lights flicker over a row of dead machines. A soaked teenager, AMA (17), steps off the kerb and flags the taxi down. She clutches a duffel bag to her chest as if it might run off."],
    [S, "INT. TAXI - CONTINUOUS"],
    [A, "Ama slides into the back seat. Water drips from her sleeves onto the upholstery."],
    [C, "AMA"],
    [D, "The coast. How much?"],
    [C, "RUTH"],
    [P, "(eyeing the bag)"],
    [D, "More than you've got, I'd say."],
    [A, "Ama peels off a stack of notes. Far too many. She holds them out between the seats."],
    [C, "AMA"],
    [D, "Keep the change."],
    [A, "Ruth looks at the money. Then at the girl. Then at the money again."],
    [C, "RUTH"],
    [D, "Seatbelt."],
    [A, "The meter starts. The taxi pulls away from the kerb."],
    [S, "INT. DISPATCH OFFICE - NIGHT"],
    [A, "A cramped room of screens and cold tea. LEN (50s) eats crisps from the bag and watches a map dotted with taxis. One of the dots blinks, then goes dark."],
    [C, "LEN"],
    [D, "Ruth? Ruth, your tracker's off again. You've got to stop sitting on the box."],
    [A, "Nothing but static. He taps the screen, as if that has ever helped."],
    [C, "LEN"],
    [D, "Ruth, love, if you can hear me, the office wants every car on the map tonight. There's been some kind of trouble down by the docks and the police are asking about fares. Call in when you can, yeah? Even if it's just to tell me to mind my own business. You know I worry. I always worry. Somebody has to."],
    [S, "EXT. MOTORWAY SERVICES - NIGHT"],
    [A, "The taxi idles at a pump. Ruth fills the tank while Ama hunches in the back, hood up, watching the forecourt."],
    [S, "INT. MOTORWAY SERVICES - SHOP - CONTINUOUS"],
    [A, "Ruth pays for petrol and two coffees she didn't need. Above the till, a television plays the late news with the sound off."],
    [A, "Ama's face fills the screen. MISSING, says the caption."],
    [A, "Ruth goes very still."],
    [C, "CASHIER"],
    [D, "Card or cash?"],
    [C, "RUTH"],
    [P, "(not looking away)"],
    [D, "Cash."],
    [S, "INT. TAXI - NIGHT"],
    [A, "Ruth climbs back in and hands a coffee over her shoulder. Ama takes it without a word."],
    [C, "RUTH"],
    [D, "You've been on the telly."],
    [A, "Silence. The rain picks up."],
    [C, "AMA"],
    [D, "Are you going to take me back?"],
    [C, "RUTH"],
    [D, "I haven't decided."],
    [A, "She starts the engine anyway."],
    [T, "CUT TO:"],
  ];
  return lines.map(([type, text]) => ({ type, text }));
}
