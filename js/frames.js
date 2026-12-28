// Cuts a sheet of rendered pictures into single frames before they are needed. Decoding happens off the
// main thread, and each frame is small, so the first turn or scroll does not stall on one huge image.
export async function loadFrames(url, cols, rows, count = cols * rows) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  const sheet = await createImageBitmap(await res.blob()), w = sheet.width / cols, h = sheet.height / rows;
  const frames = await Promise.all(Array.from({ length: count }, (_, i) => createImageBitmap(sheet, i % cols * w, Math.floor(i / cols) * h, w, h)));
  sheet.close();
  return frames;
}
export const freeFrames = frames => frames?.forEach(f => f.close());
