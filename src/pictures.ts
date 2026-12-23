// Pictures in notes and comments: kept in the project itself (so they go
// wherever the file goes, and show offline), shrunk to a size that's plenty
// for looking at beside a script without making the file huge.

import type { Block } from "./model";

/** The longest side a picture is kept at, in pixels. */
const PICTURE_SIDE = 1600;

/** A picture this small already (in bytes, and on its longest side) is kept just as it is: a GIF still moves. */
const KEEP_AS_IS = 400_000;
const KEPT_TYPES = ["image/png", "image/jpeg", "image/gif", "image/webp"];

/** A file as a data: address. */
function readAsData(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error ?? new Error("The file couldn't be read."));
    r.readAsDataURL(file);
  });
}

/** A picture's data, drawn: its size, once the browser has made sense of it. */
async function load(src: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.src = src;
  await img.decode();
  return img;
}

/** "Rain on glass.jpg" → "Rain on glass". */
const baseName = (name: string) => name.replace(/\.[^.]+$/, "").trim();

/** A picture from a file (chosen, dropped or pasted), as a block; throws if it isn't one the browser can show. */
export async function pictureFromFile(file: File): Promise<Block> {
  const data = await readAsData(file);
  const img = await load(data);
  const w = img.naturalWidth || PICTURE_SIDE;
  const h = img.naturalHeight || PICTURE_SIDE;
  const alt = baseName(file.name);
  const scale = Math.min(1, PICTURE_SIDE / Math.max(w, h));
  if (scale === 1 && file.size <= KEEP_AS_IS && KEPT_TYPES.includes(file.type)) return { type: "image", src: data, alt, width: w, height: h };
  const width = Math.max(1, Math.round(w * scale));
  const height = Math.max(1, Math.round(h * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(img, 0, 0, width, height);
  // WebP where the browser can make it (it keeps transparency); JPEG elsewhere, on white (what's clear would come out black).
  let src = canvas.toDataURL("image/webp", 0.85);
  if (!src.startsWith("data:image/webp")) {
    ctx.globalCompositeOperation = "destination-over";
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, width, height);
    src = canvas.toDataURL("image/jpeg", 0.85);
  }
  return { type: "image", src, alt, width, height };
}

/** The pictures among some files (chosen, dropped, pasted). */
export const pictureFiles = (files: FileList | readonly File[] | null | undefined): File[] => Array.from(files ?? []).filter((f) => f.type.startsWith("image/"));
