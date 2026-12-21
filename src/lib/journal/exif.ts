// Pure-TypeScript image metadata stripper. Every journal photo (LINE, iPhone
// Shortcuts, admin upload) passes through here before it is stored, so GPS,
// camera serials, XMP/IPTC captions and comments never reach storage.
//
// Only the EXIF Orientation value is carried over (as a fresh, minimal EXIF
// block containing nothing else) so portrait iPhone photos are not shown
// sideways. Orientation is not personal data.

export const MAX_PHOTO_BYTES = 10 * 1024 * 1024;
export const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export type AllowedImageType = (typeof ALLOWED_IMAGE_TYPES)[number];

export type ImagePrivacyErrorCode =
  | "unsupported_type"
  | "bad_magic"
  | "too_large"
  | "empty"
  | "corrupt";

export class ImagePrivacyError extends Error {
  constructor(
    public readonly code: ImagePrivacyErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "ImagePrivacyError";
  }
}

export type StrippedImage = {
  buffer: Buffer;
  mimeType: AllowedImageType;
  width: number | null;
  height: number | null;
  removedSegments: string[];
};

export function normalizeImageType(mimeType: string): AllowedImageType | null {
  const t = mimeType.split(";")[0].trim().toLowerCase();
  const normalized = t === "image/jpg" || t === "image/pjpeg" ? "image/jpeg" : t;
  return (ALLOWED_IMAGE_TYPES as readonly string[]).includes(normalized)
    ? (normalized as AllowedImageType)
    : null;
}

export function sniffImageType(buffer: Buffer): AllowedImageType | null {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff)
    return "image/jpeg";
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(PNG_SIGNATURE)) return "image/png";
  if (
    buffer.length >= 12 &&
    buffer.toString("latin1", 0, 4) === "RIFF" &&
    buffer.toString("latin1", 8, 12) === "WEBP"
  )
    return "image/webp";
  return null;
}

export function stripExifMetadata(buffer: Buffer, mimeType: string): StrippedImage {
  const type = normalizeImageType(mimeType);
  if (!type)
    throw new ImagePrivacyError(
      "unsupported_type",
      `只接受 JPEG、PNG、WebP（收到 ${mimeType || "未知格式"}）。iPhone 的 HEIC 請先轉成 JPEG。`,
    );
  if (!buffer || buffer.length === 0) throw new ImagePrivacyError("empty", "照片是空的。");
  if (buffer.length > MAX_PHOTO_BYTES)
    throw new ImagePrivacyError("too_large", "單張照片不可超過 10 MB。");
  const sniffed = sniffImageType(buffer);
  if (sniffed !== type)
    throw new ImagePrivacyError("bad_magic", "檔案內容與宣告的圖片格式不符。");
  if (type === "image/jpeg") return stripJpeg(buffer);
  if (type === "image/png") return stripPng(buffer);
  return stripWebp(buffer);
}

// ---------------------------------------------------------------------------
// JPEG
// ---------------------------------------------------------------------------

function isSof(marker: number) {
  return marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
}

function stripJpeg(input: Buffer): StrippedImage {
  const kept: Buffer[] = [input.subarray(0, 2)];
  const removed: string[] = [];
  let orientation = 1;
  let width: number | null = null;
  let height: number | null = null;
  let sawSof = false;
  let pos = 2;
  while (pos < input.length) {
    if (input[pos] !== 0xff) throw new ImagePrivacyError("corrupt", "JPEG 區段結構錯誤。");
    // Skip fill bytes.
    while (pos < input.length && input[pos] === 0xff) pos++;
    if (pos >= input.length) break;
    const marker = input[pos];
    pos++;
    if (marker === 0xd9) {
      kept.push(Buffer.from([0xff, 0xd9]));
      pos = input.length;
      break;
    }
    if ((marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
      kept.push(Buffer.from([0xff, marker]));
      continue;
    }
    if (pos + 2 > input.length) throw new ImagePrivacyError("corrupt", "JPEG 區段長度錯誤。");
    const length = input.readUInt16BE(pos);
    const end = pos + length;
    if (length < 2 || end > input.length)
      throw new ImagePrivacyError("corrupt", "JPEG 區段長度錯誤。");
    if ((marker >= 0xe1 && marker <= 0xef) || marker === 0xfe) {
      if (marker === 0xe1) {
        const o = readExifOrientation(input.subarray(pos + 2, end));
        if (o) orientation = o;
      }
      removed.push(marker === 0xfe ? "COM" : `APP${marker - 0xe0}`);
    } else {
      if (isSof(marker) && length >= 7) {
        height = input.readUInt16BE(pos + 3);
        width = input.readUInt16BE(pos + 5);
        sawSof = true;
      }
      kept.push(Buffer.from([0xff, marker]), input.subarray(pos, end));
    }
    pos = end;
    if (marker === 0xda) {
      // Entropy-coded data (and any later DHT/SOS for progressive scans)
      // runs until EOI. Anything after the final EOI is a trailer that may
      // carry vendor metadata, so it is dropped.
      const rest = input.subarray(pos);
      const eoi = rest.lastIndexOf(Buffer.from([0xff, 0xd9]));
      if (eoi < 0) throw new ImagePrivacyError("corrupt", "JPEG 缺少結束標記。");
      if (eoi + 2 < rest.length) removed.push("TRAILER");
      kept.push(rest.subarray(0, eoi + 2));
      pos = input.length;
      break;
    }
  }
  if (!sawSof) throw new ImagePrivacyError("corrupt", "JPEG 缺少影像資料。");
  if (orientation !== 1) {
    // Re-insert a fresh EXIF block holding only Orientation, right after SOI
    // (and after APP0/JFIF if present, as the spec recommends).
    const exif = buildOrientationOnlyExif(orientation);
    const insertAt = kept.length > 1 && kept[1][1] === 0xe0 ? 3 : 1;
    kept.splice(insertAt, 0, exif);
  }
  const out = Buffer.concat(kept);
  return { buffer: out, mimeType: "image/jpeg", width, height, removedSegments: removed };
}

function readExifOrientation(payload: Buffer): number | null {
  try {
    if (payload.toString("latin1", 0, 6) !== "Exif\0\0") return null;
    const tiff = payload.subarray(6);
    const order = tiff.toString("latin1", 0, 2);
    const le = order === "II";
    if (!le && order !== "MM") return null;
    const u16 = (o: number) => (le ? tiff.readUInt16LE(o) : tiff.readUInt16BE(o));
    const u32 = (o: number) => (le ? tiff.readUInt32LE(o) : tiff.readUInt32BE(o));
    const ifd = u32(4);
    const count = u16(ifd);
    for (let i = 0; i < count; i++) {
      const entry = ifd + 2 + i * 12;
      if (u16(entry) === 0x0112) {
        const value = u16(entry + 8);
        return value >= 1 && value <= 8 ? value : null;
      }
    }
  } catch {
    return null;
  }
  return null;
}

function buildOrientationOnlyExif(orientation: number): Buffer {
  // "Exif\0\0" + big-endian TIFF header + IFD0 with a single SHORT entry.
  const tiff = Buffer.alloc(8 + 2 + 12 + 4);
  tiff.write("MM", 0, "latin1");
  tiff.writeUInt16BE(42, 2);
  tiff.writeUInt32BE(8, 4);
  tiff.writeUInt16BE(1, 8);
  tiff.writeUInt16BE(0x0112, 10);
  tiff.writeUInt16BE(3, 12);
  tiff.writeUInt32BE(1, 14);
  tiff.writeUInt16BE(orientation, 18);
  tiff.writeUInt32BE(0, 22);
  const payload = Buffer.concat([Buffer.from("Exif\0\0", "latin1"), tiff]);
  const header = Buffer.alloc(4);
  header[0] = 0xff;
  header[1] = 0xe1;
  header.writeUInt16BE(payload.length + 2, 2);
  return Buffer.concat([header, payload]);
}

// ---------------------------------------------------------------------------
// PNG
// ---------------------------------------------------------------------------

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const PNG_METADATA_CHUNKS = new Set(["eXIf", "tEXt", "zTXt", "iTXt"]);

function stripPng(input: Buffer): StrippedImage {
  const kept: Buffer[] = [PNG_SIGNATURE];
  const removed: string[] = [];
  let pos = 8;
  let width: number | null = null;
  let height: number | null = null;
  let first = true;
  let sawIdat = false;
  let sawEnd = false;
  while (pos + 12 <= input.length) {
    const length = input.readUInt32BE(pos);
    const type = input.toString("latin1", pos + 4, pos + 8);
    const end = pos + 12 + length;
    if (end > input.length) throw new ImagePrivacyError("corrupt", "PNG 區塊長度錯誤。");
    if (first) {
      if (type !== "IHDR" || length < 8)
        throw new ImagePrivacyError("corrupt", "PNG 缺少 IHDR。");
      width = input.readUInt32BE(pos + 8);
      height = input.readUInt32BE(pos + 12);
      first = false;
    }
    if (PNG_METADATA_CHUNKS.has(type)) removed.push(type);
    else kept.push(input.subarray(pos, end));
    if (type === "IDAT") sawIdat = true;
    pos = end;
    if (type === "IEND") {
      sawEnd = true;
      break;
    }
  }
  if (!sawIdat || !sawEnd) throw new ImagePrivacyError("corrupt", "PNG 結構不完整。");
  if (pos < input.length) removed.push("TRAILER");
  return { buffer: Buffer.concat(kept), mimeType: "image/png", width, height, removedSegments: removed };
}

// ---------------------------------------------------------------------------
// WebP (RIFF)
// ---------------------------------------------------------------------------

function stripWebp(input: Buffer): StrippedImage {
  const declared = input.readUInt32LE(4) + 8;
  const limit = Math.min(declared, input.length);
  const chunks: Buffer[] = [];
  const removed: string[] = [];
  let width: number | null = null;
  let height: number | null = null;
  let sawImage = false;
  let pos = 12;
  while (pos + 8 <= limit) {
    const fourcc = input.toString("latin1", pos, pos + 4);
    const size = input.readUInt32LE(pos + 4);
    const padded = size + (size & 1);
    const end = pos + 8 + padded;
    if (pos + 8 + size > limit) throw new ImagePrivacyError("corrupt", "WebP 區塊長度錯誤。");
    const data = input.subarray(pos + 8, pos + 8 + size);
    if (fourcc === "EXIF" || fourcc === "XMP ") {
      removed.push(fourcc.trim());
    } else {
      const chunk = Buffer.from(input.subarray(pos, Math.min(end, limit)));
      if (fourcc === "VP8X" && size >= 10) {
        chunk[8] &= ~(0x08 | 0x04); // clear EXIF + XMP flags
        width = 1 + data.readUIntLE(4, 3);
        height = 1 + data.readUIntLE(7, 3);
      }
      if (fourcc === "VP8 " && size >= 10 && width === null) {
        width = data.readUInt16LE(6) & 0x3fff;
        height = data.readUInt16LE(8) & 0x3fff;
      }
      if (fourcc === "VP8L" && size >= 5 && width === null) {
        const bits = data.readUInt32LE(1);
        width = (bits & 0x3fff) + 1;
        height = ((bits >> 14) & 0x3fff) + 1;
      }
      if (fourcc === "VP8 " || fourcc === "VP8L" || fourcc === "ANIM") sawImage = true;
      chunks.push(chunk.length % 2 ? Buffer.concat([chunk, Buffer.alloc(1)]) : chunk);
    }
    pos = end;
  }
  if (!sawImage) throw new ImagePrivacyError("corrupt", "WebP 缺少影像資料。");
  const body = Buffer.concat(chunks);
  const header = Buffer.alloc(12);
  header.write("RIFF", 0, "latin1");
  header.writeUInt32LE(body.length + 4, 4);
  header.write("WEBP", 8, "latin1");
  return {
    buffer: Buffer.concat([header, body]),
    mimeType: "image/webp",
    width,
    height,
    removedSegments: removed,
  };
}
