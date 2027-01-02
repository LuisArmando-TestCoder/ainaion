/** @central Reads and writes small plain PNG pictures without a library: eight bits a channel, grey, coloured, with a palette or with transparency, as any paint program saves them. */
import { crc32, deflateSync, inflateSync } from 'node:zlib';

const SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const CHANNELS = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };

function chunksOf(bytes) {
  const chunks = [];
  for (let at = SIGNATURE.length; at < bytes.length;) {
    const size = bytes.readUInt32BE(at);
    chunks.push({ name: bytes.toString('latin1', at + 4, at + 8), data: bytes.subarray(at + 8, at + 8 + size) });
    at += size + 12;
  }
  return chunks;
}

function paeth(left, above, corner) {
  const guess = left + above - corner;
  const [a, b, c] = [left, above, corner].map((value) => Math.abs(guess - value));
  if (a <= b && a <= c) return left;
  return b <= c ? above : corner;
}

function unfiltered(packed, { high, stride, each }) {
  const lines = Buffer.alloc(high * stride);
  for (let row = 0; row < high; row++) {
    const filter = packed[row * (stride + 1)];
    for (let nth = 0; nth < stride; nth++) {
      const at = row * stride + nth;
      const left = nth >= each ? lines[at - each] : 0;
      const above = row > 0 ? lines[at - stride] : 0;
      const corner = row > 0 && nth >= each ? lines[at - stride - each] : 0;
      const guesses = [0, left, above, (left + above) >> 1, paeth(left, above, corner)];
      lines[at] = packed[row * (stride + 1) + 1 + nth] + guesses[filter];
    }
  }
  return lines;
}

const hexOf = (channels) => `#${channels.map((value) => value.toString(16).padStart(2, '0')).join('')}`;

export function readPng(bytes) {
  if (!bytes.subarray(0, 8).equals(SIGNATURE)) throw new Error('This is no PNG picture');
  const chunks = chunksOf(bytes);
  const find = (name) => chunks.find((chunk) => chunk.name === name)?.data;
  const header = find('IHDR');
  const [wide, high, depth, kind, interlaced] = [header.readUInt32BE(0), header.readUInt32BE(4), header[8], header[9], header[12]];
  if (depth !== 8 || interlaced) throw new Error('Save the picture as a plain PNG with 8 bits a channel, not interlaced');
  const each = CHANNELS[kind];
  const stride = wide * each;
  const lines = unfiltered(inflateSync(Buffer.concat(chunks.filter(({ name }) => name === 'IDAT').map(({ data }) => data))), { high, stride, each });
  const palette = find('PLTE');
  const colourAt = (at) => {
    if (kind === 3) return hexOf([...palette.subarray(lines[at] * 3, lines[at] * 3 + 3)]);
    return each < 3 ? hexOf([lines[at], lines[at], lines[at]]) : hexOf([...lines.subarray(at, at + 3)]);
  };
  return Array.from({ length: high }, (_, row) => Array.from({ length: wide }, (_, column) => colourAt(row * stride + column * each)));
}

export function writePng(rows) {
  const chunk = (name, data) => {
    const [size, named, sum] = [Buffer.alloc(4), Buffer.concat([Buffer.from(name, 'latin1'), data]), Buffer.alloc(4)];
    size.writeUInt32BE(data.length);
    sum.writeUInt32BE(crc32(named));
    return Buffer.concat([size, named, sum]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(rows[0].length, 0);
  header.writeUInt32BE(rows.length, 4);
  header.set([8, 2, 0, 0, 0], 8);
  const lines = Buffer.concat(rows.map((row) => Buffer.from([0, ...row.flatMap((colour) => [1, 3, 5].map((from) => Number.parseInt(colour.slice(from, from + 2), 16)))])));
  return Buffer.concat([SIGNATURE, chunk('IHDR', header), chunk('IDAT', deflateSync(lines)), chunk('IEND', Buffer.alloc(0))]);
}
