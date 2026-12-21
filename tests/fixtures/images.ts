// Synthetic image fixtures with privacy-sensitive metadata for strip tests.
import { readFileSync } from "node:fs";
import path from "node:path";
import { deflateSync } from "node:zlib";

export const GPS_SECRET = "GPS-LAT-25.1170N-LNG-121.5320E";
export const PLATE_SECRET = "CUSTOMER-PLATE-ABC-1234";

/** A real progressive JPEG from the workshop gallery (has APP0 + APP2 ICC). */
export function realJpeg(): Buffer {
  return readFileSync(path.join(process.cwd(), "public/cases/valve-replacement/01.jpg"));
}

function segment(marker: number, payload: Buffer): Buffer {
  const head = Buffer.alloc(4);
  head[0] = 0xff;
  head[1] = marker;
  head.writeUInt16BE(payload.length + 2, 2);
  return Buffer.concat([head, payload]);
}

/** Little-endian EXIF block: IFD0 {Orientation, ImageDescription, GPS IFD ptr} + GPS IFD. */
export function exifApp1(orientation = 6): Buffer {
  const desc = Buffer.from(`${GPS_SECRET}\0`, "latin1");
  const tiff = Buffer.alloc(8 + 2 + 3 * 12 + 4 + 2 + 2 * 12 + 4 + desc.length + 16);
  tiff.write("II", 0, "latin1");
  tiff.writeUInt16LE(42, 2);
  tiff.writeUInt32LE(8, 4);
  let o = 8;
  tiff.writeUInt16LE(3, o);
  o += 2;
  const gpsIfd = 8 + 2 + 3 * 12 + 4;
  const descAt = gpsIfd + 2 + 2 * 12 + 4;
  const ratAt = descAt + desc.length;
  // Orientation SHORT
  tiff.writeUInt16LE(0x0112, o); tiff.writeUInt16LE(3, o + 2); tiff.writeUInt32LE(1, o + 4); tiff.writeUInt16LE(orientation, o + 8); o += 12;
  // ImageDescription ASCII
  tiff.writeUInt16LE(0x010e, o); tiff.writeUInt16LE(2, o + 2); tiff.writeUInt32LE(desc.length, o + 4); tiff.writeUInt32LE(descAt, o + 8); o += 12;
  // GPSInfo IFD pointer
  tiff.writeUInt16LE(0x8825, o); tiff.writeUInt16LE(4, o + 2); tiff.writeUInt32LE(1, o + 4); tiff.writeUInt32LE(gpsIfd, o + 8); o += 12;
  tiff.writeUInt32LE(0, o);
  o = gpsIfd;
  tiff.writeUInt16LE(2, o);
  o += 2;
  tiff.writeUInt16LE(0x0001, o); tiff.writeUInt16LE(2, o + 2); tiff.writeUInt32LE(2, o + 4); tiff.write("N\0", o + 8, "latin1"); o += 12;
  tiff.writeUInt16LE(0x0002, o); tiff.writeUInt16LE(5, o + 2); tiff.writeUInt32LE(2, o + 4); tiff.writeUInt32LE(ratAt, o + 8); o += 12;
  tiff.writeUInt32LE(0, o);
  desc.copy(tiff, descAt);
  tiff.writeUInt32LE(25, ratAt); tiff.writeUInt32LE(1, ratAt + 4); tiff.writeUInt32LE(7, ratAt + 8); tiff.writeUInt32LE(1, ratAt + 12);
  return segment(0xe1, Buffer.concat([Buffer.from("Exif\0\0", "latin1"), tiff]));
}

/** Injects EXIF/GPS (APP1), XMP (APP1), IPTC (APP13) and a COM segment into a JPEG. */
export function jpegWithMetadata(base: Buffer = realJpeg(), orientation = 6): Buffer {
  const xmp = segment(0xe1, Buffer.from(`http://ns.adobe.com/xap/1.0/\0<x:xmpmeta><exif:GPSLatitude>${GPS_SECRET}</exif:GPSLatitude></x:xmpmeta>`, "latin1"));
  const iptc = segment(0xed, Buffer.from(`Photoshop 3.0\0${PLATE_SECRET}`, "latin1"));
  const com = segment(0xfe, Buffer.from(PLATE_SECRET, "latin1"));
  // Insert right after SOI + APP0.
  const app0Len = base.readUInt16BE(4) + 2;
  const head = base.subarray(0, 2 + app0Len);
  const tail = base.subarray(2 + app0Len);
  const trailer = Buffer.from(`TRAILER-${GPS_SECRET}`, "latin1");
  return Buffer.concat([head, exifApp1(orientation), xmp, iptc, com, tail, trailer]);
}

/** Walks JPEG markers up to SOS; returns marker codes in order. */
export function jpegMarkers(buf: Buffer): number[] {
  const out = [0xd8];
  let i = 2;
  while (i < buf.length) {
    const m = buf[i + 1];
    out.push(m);
    if (m === 0xda) break;
    i += 2 + buf.readUInt16BE(i + 2);
  }
  return out;
}

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf: Buffer) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, "latin1"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

/** A real, decodable RGB PNG (solid colour) with tEXt / iTXt / eXIf metadata. */
export function pngWithMetadata(width = 64, height = 48, rgb: [number, number, number] = [223, 22, 28]): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const row = Buffer.alloc(1 + width * 3);
  for (let x = 0; x < width; x++) row.set(rgb, 1 + x * 3);
  const raw = Buffer.concat(Array.from({ length: height }, () => row));
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk("IHDR", ihdr),
    pngChunk("tEXt", Buffer.from(`Comment\0${GPS_SECRET}`, "latin1")),
    pngChunk("iTXt", Buffer.from(`Description\0\0\0\0\0${PLATE_SECRET}`, "latin1")),
    pngChunk("eXIf", exifApp1(1).subarray(10)),
    pngChunk("IDAT", deflateSync(raw)),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

export function pngChunkTypes(buf: Buffer): string[] {
  const out: string[] = [];
  let i = 8;
  while (i + 8 <= buf.length) {
    const len = buf.readUInt32BE(i);
    out.push(buf.toString("latin1", i + 4, i + 8));
    i += 12 + len;
  }
  return out;
}

/** Structurally valid lossy WebP container with VP8X + EXIF + XMP chunks. */
export function webpWithMetadata(): Buffer {
  const chunk = (fourcc: string, data: Buffer) => {
    const head = Buffer.alloc(8);
    head.write(fourcc, 0, "latin1");
    head.writeUInt32LE(data.length, 4);
    return Buffer.concat([head, data, data.length % 2 ? Buffer.alloc(1) : Buffer.alloc(0)]);
  };
  const vp8x = Buffer.alloc(10);
  vp8x[0] = 0x08 | 0x04; // EXIF + XMP flags
  vp8x.writeUIntLE(31, 4, 3); // width 32
  vp8x.writeUIntLE(15, 7, 3); // height 16
  const vp8 = Buffer.alloc(10);
  vp8.set([0x9d, 0x01, 0x2a], 3);
  vp8.writeUInt16LE(32, 6);
  vp8.writeUInt16LE(16, 8);
  const body = Buffer.concat([
    chunk("VP8X", vp8x),
    chunk("VP8 ", vp8),
    chunk("EXIF", Buffer.from(GPS_SECRET, "latin1")),
    chunk("XMP ", Buffer.from(`<x:xmpmeta>${PLATE_SECRET}</x:xmpmeta>`, "latin1")),
  ]);
  const head = Buffer.alloc(12);
  head.write("RIFF", 0, "latin1");
  head.writeUInt32LE(body.length + 4, 4);
  head.write("WEBP", 8, "latin1");
  return Buffer.concat([head, body]);
}
