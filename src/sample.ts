import type { Board, Card, TimelineItem } from "./model";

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
  return { title: "The Last Fare", cards, timeline, scratch };
}
