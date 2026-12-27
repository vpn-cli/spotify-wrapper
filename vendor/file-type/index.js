// Replaces file-type 16.5.4: jimp 0.22 needs the old fromBuffer API and 16.5.4 can hang on broken files; remove when node-vibrant uses a newer jimp.
"use strict";

async function fromBuffer(buf) {
  if (!buf || typeof buf.length !== "number" || buf.length < 2) return undefined;
  const n = buf.length;
  if (n >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { ext: "jpg", mime: "image/jpeg" };
  if (n >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47 &&
      buf[4] === 0x0d && buf[5] === 0x0a && buf[6] === 0x1a && buf[7] === 0x0a) return { ext: "png", mime: "image/png" };
  if (n >= 3 && buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46) return { ext: "gif", mime: "image/gif" };
  if (n >= 12 && buf[0] === 0x52 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x46 &&
      buf[8] === 0x57 && buf[9] === 0x45 && buf[10] === 0x42 && buf[11] === 0x50) return { ext: "webp", mime: "image/webp" };
  if (buf[0] === 0x42 && buf[1] === 0x4d) return { ext: "bmp", mime: "image/bmp" };
  if (n >= 4 && ((buf[0] === 0x49 && buf[1] === 0x49 && buf[2] === 0x2a && buf[3] === 0x00) ||
      (buf[0] === 0x4d && buf[1] === 0x4d && buf[2] === 0x00 && buf[3] === 0x2a))) return { ext: "tif", mime: "image/tiff" };
  return undefined;
}

module.exports = { fromBuffer };
