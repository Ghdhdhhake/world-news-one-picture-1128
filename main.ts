// The World in One Picture: 28 November 2026 — make.fun competition news-image-20261128.
// A newspaper front page in one picture, masthead "THE WORLD IN ONE PICTURE", dated
// SATURDAY, 28 NOVEMBER 2026, summing up the full day of Saturday 28 November 2026.
//
// Lead story: Taiwan votes under China's shadow — local elections plus a nuclear
// referendum; the KMT holds Taipei while the DPP posts its best local showing since 2014.
// Five panels: a record 1,246-drone night over Russia; seven pupils killed in a school
// blast in Kunar, Afghanistan; a Victoria election landslide ending 12 years of Labor
// rule; a Riyadh missile intercepted and a US Navy disabling of a ship in the Gulf of
// Oman; a record $13.1 billion Black Friday online. Red ticker: Brentford 4-0 Man Utd,
// Japan births rise, OpenAI countersues Apple.
//
// Node 22, standard library only, no network. The program checks entry.png's PNG
// signature, then copies the entry.png beside this file to $MAKEFUN_OUTPUT_DIR
// (default /output) as entry.png; the judge sees exactly the bytes copied. Outside
// the grader's container:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { copyFileSync } from 'node:fs';
import { closeSync, fstatSync, openSync, readSync } from 'node:fs';
import { join } from 'node:path';

const source = new URL('./entry.png', import.meta.url);
const destDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const dest = join(destDir, 'entry.png');

// The entry must be a PNG: check its 8-byte signature before copying anything, so a
// corrupted or misnamed file is refused here instead of reaching the judge.
const pngSignature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const sigFd = openSync(source, 'r');
try {
  const head = Buffer.alloc(8);
  const read = readSync(sigFd, head, 0, 8, 0);
  if (read < 8 || !pngSignature.equals(head)) {
    console.error('main.ts: entry.png is not a PNG (bad signature); refusing to copy');
    process.exit(1);
  }
} finally {
  closeSync(sigFd);
}

copyFileSync(source, dest);

// The gate's limits (reference/gate.json): a whole PNG or JPEG of at most 1 MiB and
// 1024 by 1024 pixels. The gate refuses a picture past them, not this program, which
// copies it either way; this program names on stderr each limit entry.png is past, so
// a local run shows it before you submit.
for (const line of pictureRefusals(source, { max_bytes: 1048576, max_width: 1024, max_height: 1024 })) {
  console.error(line);
}

// One-line summary of what was copied, for the local run's log.
const sumFd = openSync(source, 'r');
let bytes: number;
let size: { width: number; height: number } | null;
try {
  bytes = fstatSync(sumFd).size;
  const head = Buffer.alloc(24);
  const read = readSync(sumFd, head, 0, 24, 0);
  size = pictureSize(head.subarray(0, read));
} finally {
  closeSync(sumFd);
}
console.log(
  `main.ts: copied entry.png (${bytes.toLocaleString('en-US')} bytes, ${
    size === null ? 'unknown size' : `${size.width}x${size.height} pixels`
  }) to ${dest}`,
);

// ---- picture refusals: the gate-limit check shared by the make.fun image kits ----

/**
 * Each gate limit the picture at `file` is past, one line each, under a line naming it:
 * its bytes (`picture cap:`), its pixel size from the PNG's IHDR or the JPEG's frame
 * header, or no PNG or JPEG at all (`picture:`); none when it is within them. The gate
 * checks the whole file besides (every PNG chunk, the JPEG's segments), so passing here
 * is no promise; it reads at most the file's first 4 MiB.
 */
function pictureRefusals(
  file: URL,
  limits: { max_bytes: number; max_width: number; max_height: number },
): string[] {
  const n = (v: number): string => v.toLocaleString('en-US');
  const fd = openSync(file, 'r');
  let bytes: number;
  let head: Buffer;
  try {
    bytes = fstatSync(fd).size;
    head = Buffer.alloc(Math.min(bytes, 4 * 1024 * 1024));
    head = head.subarray(0, readSync(fd, head, 0, head.length, 0));
  } finally {
    closeSync(fd);
  }
  const name = file.pathname.slice(file.pathname.lastIndexOf('/') + 1);
  const size = pictureSize(head);
  const found: string[] = [];
  if (bytes > limits.max_bytes) {
    found.push(`picture cap: ${name} is ${n(bytes)} bytes (max ${n(limits.max_bytes)})`);
  }
  if (size === null) {
    found.push(
      `picture: ${name} is neither a PNG nor a JPEG whose size can be read (by its first bytes, whatever its name says)`,
    );
  } else if (size.width > limits.max_width || size.height > limits.max_height) {
    found.push(
      `picture cap: ${name} is ${size.width}x${size.height} pixels (max ${limits.max_width}x${limits.max_height})`,
    );
  } else if (size.width < 1 || size.height < 1) {
    found.push(`picture cap: ${name} is ${size.width}x${size.height} pixels (min 1x1)`);
  }
  if (found.length === 0) return [];
  const facts =
    size === null ? `${n(bytes)} bytes` : `${n(bytes)} bytes, ${size.width}x${size.height} pixels`;
  return [
    `main.ts: copied ${name} (${facts}), but the gate refuses it (${found.length === 1 ? '1 reason' : `${found.length} reasons`}):`,
    ...found.map((line) => `  ${line}`),
  ];
}

/** A PNG's or a JPEG's width and height in pixels from its first bytes, or null when they are neither. */
function pictureSize(b: Uint8Array): { width: number; height: number } | null {
  const u16 = (at: number): number => (b[at]! << 8) | b[at + 1]!;
  const u32 = (at: number): number =>
    ((b[at]! << 24) | (b[at + 1]! << 16) | (b[at + 2]! << 8) | b[at + 3]!) >>> 0;
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (
    b.length >= 24 &&
    png.every((v, i) => b[i] === v) &&
    String.fromCharCode(...b.subarray(12, 16)) === 'IHDR'
  ) {
    return { width: u32(16), height: u32(20) };
  }
  if (b.length < 3 || b[0] !== 0xff || b[1] !== 0xd8 || b[2] !== 0xff) return null;
  // A JPEG: walk its segments to the first frame header (SOF0 to SOF15 except DHT, JPG and DAC).
  let at = 2;
  while (at + 9 <= b.length && b[at] === 0xff) {
    const m = b[at + 1]!;
    if (m === 0xff) at += 1;
    else if (m === 0x01 || (m >= 0xd0 && m <= 0xd8)) at += 2;
    else if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) {
      return { width: u16(at + 7), height: u16(at + 5) };
    } else if (m === 0xd9 || m === 0xda) return null;
    else at += 2 + u16(at + 2);
  }
  return null;
}
