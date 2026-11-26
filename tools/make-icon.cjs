// Rasterize the same two overlapping circles as the Moon mark in the interface.
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const output = path.join(__dirname, '../src-tauri/icons');
fs.mkdirSync(output, { recursive: true });
function u32(n) { const b = Buffer.alloc(4); b.writeUInt32BE(n >>> 0); return b; }
function chunk(type, data) {
  const bytes = Buffer.concat([Buffer.from(type), data]);
  let crc = -1;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return Buffer.concat([u32(data.length), bytes, u32(~crc)]);
}
function png(size) {
  const row = 1 + size * 4, pixels = Buffer.alloc(size * row);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let cover = 0, light = 0;
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
      const px = (x + (i + .5) / 4) / size, py = (y + (j + .5) / 4) / size;
      if (Math.hypot(px - .5, py - .5) > .49) continue;
      cover++;
      if (Math.hypot(px - .49, py - .51) < .31 && Math.hypot(px - .62, py - .37) > .275) light++;
    }
    const p = y * row + 1 + 4 * x, tone = cover ? Math.round(12 + 232 * light / cover) : 0;
    pixels.set([tone, tone, tone, Math.round(255 * cover / 16)], p);
  }
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),
    chunk('IHDR', Buffer.concat([u32(size), u32(size), Buffer.from([8,6,0,0,0])])),
    chunk('IDAT', zlib.deflateSync(pixels)), chunk('IEND', Buffer.alloc(0))]);
}
const sizes = [16,32,48,64,128,256], frames = sizes.map(png);
const header = Buffer.alloc(6 + sizes.length * 16);
header.writeUInt16LE(1, 2); header.writeUInt16LE(sizes.length, 4);
let offset = header.length;
frames.forEach((frame, n) => {
  const p = 6 + 16 * n;
  header[p] = header[p + 1] = sizes[n] % 256;
  header.writeUInt16LE(1, p + 4); header.writeUInt16LE(32, p + 6);
  header.writeUInt32LE(frame.length, p + 8); header.writeUInt32LE(offset, p + 12);
  offset += frame.length;
});
fs.writeFileSync(path.join(output, 'icon.ico'), Buffer.concat([header, ...frames]));
fs.writeFileSync(path.join(output, 'icon.png'), frames[5]);
