const MAX_TAG_BYTES = 256 * 1024;
const fieldNames = { TIT2: 'title', TPE1: 'artist' };
const ascii = (bytes) => String.fromCharCode(...bytes);
const synchsafe = (bytes) => bytes.some((byte) => byte > 127)
  ? NaN
  : bytes.reduce((value, byte) => value * 128 + byte, 0);

function decodeText(bytes) {
  const encoding = ['windows-1252', 'utf-16le', 'utf-16be', 'utf-8'][bytes[0]];
  if (!encoding) return '';
  const payload = bytes.subarray(1);
  const bigEndianBom = bytes[0] === 1 && payload[0] === 254 && payload[1] === 255;
  return new TextDecoder(bigEndianBom ? 'utf-16be' : encoding).decode(payload)
    .replace(/[\p{Cc}]+/gu, ' ').trim().slice(0, 140);
}

export async function readMusicMetadata(blob) {
  const data = new Uint8Array(await blob.slice(0, MAX_TAG_BYTES + 10).arrayBuffer());
  if (data.length < 10 || ascii(data.subarray(0, 3)) !== 'ID3' || ![3, 4].includes(data[3]) || data[5] & 0xc0) return {};
  const end = Math.min(data.length, 10 + synchsafe(data.subarray(6, 10)));
  const view = new DataView(data.buffer);
  const metadata = {};
  for (let cursor = 10; cursor + 10 <= end;) {
    const id = ascii(data.subarray(cursor, cursor + 4));
    if (!/^[A-Z0-9]{4}$/.test(id)) break;
    const byteCount = data[3] === 4 ? synchsafe(data.subarray(cursor + 4, cursor + 8)) : view.getUint32(cursor + 4);
    const frameEnd = cursor + 10 + byteCount;
    if (!Number.isFinite(frameEnd) || byteCount <= 0 || frameEnd > end) break;
    const field = fieldNames[id];
    if (field && data[cursor + 9] === 0 && !metadata[field] && byteCount <= 4096) {
      const value = decodeText(data.subarray(cursor + 10, frameEnd));
      if (value) metadata[field] = value;
      if (metadata.title && metadata.artist) break;
    }
    cursor = frameEnd;
  }
  return metadata;
}
