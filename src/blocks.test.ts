import { describe, expect, it } from "vitest";
import { bodySummary, bodyText, cleanBody, isEmptyBody, isPictureData, sameBody, spotifyLink, textBlock } from "./blocks";
import type { Block } from "./model";

describe("a Spotify link", () => {
  it("is read from what Share → Copy link gives, and from a spotify: address", () => {
    const song = { kind: "track", id: "4uLU6hMCjMI75M1A2tKUQC", url: "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC", embed: "https://open.spotify.com/embed/track/4uLU6hMCjMI75M1A2tKUQC" };
    expect(spotifyLink("https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC?si=abc123")).toEqual(song);
    expect(spotifyLink("  open.spotify.com/intl-de/track/4uLU6hMCjMI75M1A2tKUQC ")).toEqual(song);
    expect(spotifyLink("https://open.spotify.com/embed/track/4uLU6hMCjMI75M1A2tKUQC")).toEqual(song);
    expect(spotifyLink("spotify:track:4uLU6hMCjMI75M1A2tKUQC")).toEqual(song);
    expect(spotifyLink("https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M")?.embed).toBe("https://open.spotify.com/embed/playlist/37i9dQZF1DXcBWIGoYBM5M");
  });

  it("is nothing else: another site, a page of Spotify's that isn't one thing to play", () => {
    for (const t of ["https://open.spotify.com.example.com/track/4uLU6hMCjMI75M1A2tKUQC", "https://example.com/track/4uLU6hMCjMI75M1A2tKUQC", "https://open.spotify.com/search/rain", "javascript:alert(1)", ""]) {
      expect(spotifyLink(t)).toBeNull();
    }
  });
});

describe("a picture", () => {
  it("is kept in the project, as data: never an address it could be fetched from", () => {
    expect(isPictureData("data:image/png;base64,iVBORw0KGgo=")).toBe(true);
    expect(isPictureData("data:image/webp;base64,UklGRg==")).toBe(true);
    expect(isPictureData("https://example.com/a.png")).toBe(false);
    expect(isPictureData("data:text/html;base64,PGI+")).toBe(false);
    expect(isPictureData("javascript:alert(1)")).toBe(false);
  });
});

describe("what's written", () => {
  const script = (...texts: string[]): Block => ({ type: "script", lines: texts.map((text) => ({ type: "action", text })) });

  it("is kept tidy: text trimmed and joined, script without blank lines at its ends, nothing empty", () => {
    expect(cleanBody([textBlock("  Hm. "), textBlock("Yes?"), script("", "Rain.", ""), textBlock("  "), script("", " ")])).toEqual([textBlock("Hm.\n\nYes?"), script("Rain.")]);
    expect(isEmptyBody([textBlock(" "), script("")])).toBe(true);
    expect(isEmptyBody([{ type: "spotify", url: "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC" }])).toBe(false);
    expect(sameBody([textBlock("Hm.")], [textBlock(" Hm. ")])).toBe(true);
  });

  it("reads as plain text, its script as on the page", () => {
    const body: Block[] = [textBlock("Like this?"), script("Rain."), { type: "image", src: "data:image/png;base64,AA==", alt: "Diner", width: 1, height: 1 }];
    expect(bodyText(body)).toBe("Like this?\n\nRain.\n\n[Picture: Diner]");
    expect(bodySummary([textBlock("A very long thought about the diner and the rain outside it")], 20)).toBe("A very long thought…");
  });
});
