import { describe, expect, it } from "vitest";
import { bodyToHtml, readBodyClip, writeBody } from "./bodyClip";
import { readClip } from "./scriptClip";
import type { Block } from "./model";

/** A clipboard, as far as these use one. */
const clipboard = (kept: Record<string, string> = {}) =>
  ({ kept, setData: (type: string, text: string) => void (kept[type] = text), getData: (type: string) => kept[type] ?? "" }) as unknown as DataTransfer & { kept: Record<string, string> };

const PICTURE: Block = { type: "image", src: "data:image/png;base64,AA==", alt: "Wet street", width: 4, height: 3 };
const SONG: Block = { type: "spotify", url: "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC" };
const SCRIPT: Block = { type: "script", lines: [{ type: "scene", text: "int. taxi" }] };

describe("what a comment or note says, copied", () => {
  it("comes back as it was: words, script, pictures and songs", () => {
    const data = clipboard();
    const body: Block[] = [{ type: "text", text: "Like this?" }, PICTURE, SONG, SCRIPT];
    writeBody(data, body);
    expect(readBodyClip(data)).toEqual(body);
    expect(data.kept["text/plain"]).toBe("Like this?\n\nhttps://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC\n\nINT. TAXI");
  });

  it("a picture by itself has no words to paste where only words go; a song has its link", () => {
    const [picture, song] = [clipboard(), clipboard()];
    writeBody(picture, [PICTURE]);
    expect("text/plain" in picture.kept).toBe(false);
    writeBody(song, [SONG]);
    expect(song.kept["text/plain"]).toBe("https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC");
  });

  it("some script by itself is lines for the script too, and still script in a comment, were it only the one", () => {
    const data = clipboard();
    writeBody(data, [SCRIPT]);
    expect(readClip(data)).toEqual([{ type: "scene", text: "int. taxi" }]);
    expect(readBodyClip(data)).toEqual([SCRIPT]);
  });

  it("as a web page has it, nothing in it is taken for more than words", () => {
    const html = bodyToHtml([{ type: "text", text: "<b>1 < 2</b>\n& so on" }, { ...PICTURE, alt: '"><script>alert(1)</script>' } as Block]);
    expect(html).toBe('<p>&#60;b&#62;1 &#60; 2&#60;/b&#62;<br>&#38; so on</p><p><img src="data:image/png;base64,AA==" alt="&#34;&#62;&#60;script&#62;alert(1)&#60;/script&#62;"></p>');
  });

  it("from anywhere else, only what a project could have in it is taken", () => {
    const from = (v: unknown) => readBodyClip(clipboard({ "application/x-scenery-body": typeof v === "string" ? v : JSON.stringify(v) }));
    expect(from([{ type: "image", src: "https://example.com/a.png" }, { type: "spotify", url: "https://example.com/track/4uLU6hMCjMI75M1A2tKUQC" }, { type: "frame" }])).toBeNull();
    expect(from("{not json")).toBeNull();
    expect(from("")).toBeNull();
    expect(from({ type: "text", text: "Hm." })).toBeNull();
  });
});
