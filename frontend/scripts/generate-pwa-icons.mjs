import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const OUT_DIR = path.resolve(process.cwd(), "public", "icons");
fs.mkdirSync(OUT_DIR, { recursive: true });

function crc32(buffer) {
  let crc = 0xffffffff;
  for (let i = 0; i < buffer.length; i += 1) {
    crc ^= buffer[i];
    for (let j = 0; j < 8; j += 1) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function renderIconPng(size, maskable = false) {
  const raw = Buffer.alloc(size * (size * 4 + 1));
  const bg = [17, 19, 21, 255]; // #111315
  const fg = [246, 246, 243, 255]; // #F6F6F3
  const accent = [52, 211, 153, 255]; // #34D399

  const pad = Math.round(size * (maskable ? 0.28 : 0.22));
  const arm = Math.round(size * (maskable ? 0.12 : 0.15));
  const stroke = Math.max(4, Math.round(size * 0.045));
  const scanY = Math.round(size * 0.5);
  const scanHalf = Math.max(2, Math.round(stroke * 0.45));

  for (let y = 0; y < size; y += 1) {
    const rowOffset = y * (size * 4 + 1);
    raw[rowOffset] = 0;
    for (let x = 0; x < size; x += 1) {
      let color = bg;
      const inLeft = x >= pad && x < pad + stroke;
      const inRight = x >= size - pad - stroke && x < size - pad;
      const inTop = y >= pad && y < pad + stroke;
      const inBottom = y >= size - pad - stroke && y < size - pad;

      const topArm = y >= pad && y < pad + arm;
      const bottomArm = y >= size - pad - arm && y < size - pad;
      const leftArm = x >= pad && x < pad + arm;
      const rightArm = x >= size - pad - arm && x < size - pad;

      const isBracket =
        (inLeft && (topArm || bottomArm)) ||
        (inRight && (topArm || bottomArm)) ||
        (inTop && (leftArm || rightArm)) ||
        (inBottom && (leftArm || rightArm));

      const isScanline =
        x >= pad + stroke &&
        x < size - pad - stroke &&
        Math.abs(y - scanY) <= scanHalf;

      if (isBracket) color = fg;
      else if (isScanline) color = accent;

      const px = rowOffset + 1 + x * 4;
      raw[px] = color[0];
      raw[px + 1] = color[1];
      raw[px + 2] = color[2];
      raw[px + 3] = color[3];
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const idat = zlib.deflateSync(raw);
  return Buffer.concat([
    signature,
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", idat),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

const targets = [
  ["icon-192.png", 192, false],
  ["icon-512.png", 512, false],
  ["icon-maskable-512.png", 512, true],
  ["apple-touch-icon.png", 180, false],
];

for (const [filename, size, maskable] of targets) {
  fs.writeFileSync(path.join(OUT_DIR, filename), renderIconPng(size, maskable));
  console.log(`Generated public/icons/${filename} (${size}x${size})`);
}
