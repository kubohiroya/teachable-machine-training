// A minimal .zip writer: deflate through the browser's CompressionStream when available, otherwise stored.
export type Bytes = Uint8Array<ArrayBuffer>;

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(u8: Bytes): number {
  let c = 0xffffffff;
  for (let i = 0; i < u8.length; i++) c = (CRC_TABLE[(c ^ u8[i]!) & 0xff] ?? 0) ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Raw DEFLATE (Chrome, Edge, Firefox, Safari 16.4+). */
async function deflateRaw(u8: Bytes): Promise<Bytes> {
  const stream = new Blob([u8]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** files: [name, bytes] pairs -> a .zip Blob. */
export async function makeZip(files: ReadonlyArray<readonly [string, Bytes]>): Promise<Blob> {
  const canDeflate = typeof CompressionStream !== 'undefined';
  const enc = new TextEncoder();
  const parts: BlobPart[] = [];
  const central: BlobPart[] = [];
  let offset = 0;
  let cdSize = 0;
  const DATE = 0x0021; // 1980-01-01, a fixed date keeps the output reproducible
  for (const [name, data] of files) {
    const nameB = enc.encode(name);
    const crc = crc32(data);
    const packed = canDeflate ? await deflateRaw(data) : data;
    const method = canDeflate ? 8 : 0;
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true);
    lh.setUint16(8, method, true); lh.setUint16(10, 0, true); lh.setUint16(12, DATE, true);
    lh.setUint32(14, crc, true); lh.setUint32(18, packed.length, true); lh.setUint32(22, data.length, true);
    lh.setUint16(26, nameB.length, true); lh.setUint16(28, 0, true);
    parts.push(lh.buffer, nameB, packed);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true);
    ch.setUint16(10, method, true); ch.setUint16(12, 0, true); ch.setUint16(14, DATE, true);
    ch.setUint32(16, crc, true); ch.setUint32(20, packed.length, true); ch.setUint32(24, data.length, true);
    ch.setUint16(28, nameB.length, true); ch.setUint32(42, offset, true);
    central.push(ch.buffer, nameB);
    cdSize += 46 + nameB.length;
    offset += 30 + nameB.length + packed.length;
  }
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
  end.setUint32(12, cdSize, true); end.setUint32(16, offset, true);
  return new Blob([...parts, ...central, end.buffer], { type: 'application/zip' });
}
