#!/usr/bin/env node
/**
 * Packages the Chrome extension into a shareable ZIP.
 *
 * Usage:
 *   node package-extension.js
 *   node package-extension.js --url https://your-app.vercel.app
 *
 * The --url flag updates config.js before zipping so recipients
 * connect to your deployed backend automatically.
 */

const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

// ── Parse args ────────────────────────────────────────────────────────
const args = process.argv.slice(2);
const urlFlagIdx = args.indexOf("--url");
const deployedUrl = urlFlagIdx !== -1 ? args[urlFlagIdx + 1] : null;

const EXT_DIR = path.join(__dirname, "chrome-extension");
const OUT_FILE = path.join(__dirname, "curated-radiance-extension.zip");

// Files to include in the ZIP (everything except the generator script)
const EXCLUDE = new Set(["generate-icons.js"]);

// ── Optionally patch config.js with the deployed URL ──────────────────
const configPath = path.join(EXT_DIR, "config.js");
const originalConfig = fs.readFileSync(configPath, "utf8");

if (deployedUrl) {
  const patched = originalConfig.replace(
    /appUrl:\s*["'][^"']*["']/,
    `appUrl: "${deployedUrl}"`
  );
  fs.writeFileSync(configPath, patched);
  console.log(`✓ config.js → ${deployedUrl}`);
}

// ── ZIP implementation (no dependencies) ──────────────────────────────
// Minimal ZIP builder: local file headers + central directory + EOCD

function crc32(buf) {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) c = c & 1 ? (0xedb88320 ^ (c >>> 1)) : c >>> 1;
    table[i] = c;
  }
  let crc = 0xffffffff;
  for (const byte of buf) crc = table[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function dosDateTime(d = new Date()) {
  const time =
    (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2);
  const date =
    ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  return { time, date };
}

function writeUInt16LE(n) {
  const b = Buffer.allocUnsafe(2);
  b.writeUInt16LE(n);
  return b;
}
function writeUInt32LE(n) {
  const b = Buffer.allocUnsafe(4);
  b.writeUInt32LE(n);
  return b;
}

const entries = [];
const localParts = [];
let offset = 0;

function addFile(zipPath, data) {
  const compressed = zlib.deflateRawSync(data);
  const { time, date } = dosDateTime();
  const crc = crc32(data);
  const nameBuffer = Buffer.from(zipPath, "utf8");

  const localHeader = Buffer.concat([
    Buffer.from([0x50, 0x4b, 0x03, 0x04]), // local file signature
    writeUInt16LE(20),                       // version needed
    writeUInt16LE(0),                        // flags
    writeUInt16LE(8),                        // compression: deflate
    writeUInt16LE(time),
    writeUInt16LE(date),
    writeUInt32LE(crc),
    writeUInt32LE(compressed.length),
    writeUInt32LE(data.length),
    writeUInt16LE(nameBuffer.length),
    writeUInt16LE(0),                        // extra field length
    nameBuffer,
  ]);

  localParts.push(localHeader, compressed);
  entries.push({ zipPath, nameBuffer, crc, compressedSize: compressed.length, uncompressedSize: data.length, time, date, offset });
  offset += localHeader.length + compressed.length;
}

// Walk the extension directory
function walkDir(dir, base = "") {
  for (const entry of fs.readdirSync(dir)) {
    if (EXCLUDE.has(entry)) continue;
    const fullPath = path.join(dir, entry);
    const zipPath = base ? `${base}/${entry}` : entry;
    if (fs.statSync(fullPath).isDirectory()) {
      walkDir(fullPath, zipPath);
    } else {
      addFile(zipPath, fs.readFileSync(fullPath));
    }
  }
}

walkDir(EXT_DIR);

// Central directory
const centralParts = [];
for (const e of entries) {
  centralParts.push(
    Buffer.concat([
      Buffer.from([0x50, 0x4b, 0x01, 0x02]), // central dir signature
      writeUInt16LE(20),                       // version made by
      writeUInt16LE(20),                       // version needed
      writeUInt16LE(0),                        // flags
      writeUInt16LE(8),                        // deflate
      writeUInt16LE(e.time),
      writeUInt16LE(e.date),
      writeUInt32LE(e.crc),
      writeUInt32LE(e.compressedSize),
      writeUInt32LE(e.uncompressedSize),
      writeUInt16LE(e.nameBuffer.length),
      writeUInt16LE(0),                        // extra
      writeUInt16LE(0),                        // comment
      writeUInt16LE(0),                        // disk start
      writeUInt16LE(0),                        // internal attr
      writeUInt32LE(0),                        // external attr
      writeUInt32LE(e.offset),
      e.nameBuffer,
    ])
  );
}

const centralDir = Buffer.concat(centralParts);
const eocd = Buffer.concat([
  Buffer.from([0x50, 0x4b, 0x05, 0x06]), // EOCD signature
  writeUInt16LE(0),                        // disk number
  writeUInt16LE(0),                        // disk with central dir
  writeUInt16LE(entries.length),
  writeUInt16LE(entries.length),
  writeUInt32LE(centralDir.length),
  writeUInt32LE(offset),
  writeUInt16LE(0),                        // comment length
]);

fs.writeFileSync(OUT_FILE, Buffer.concat([...localParts, centralDir, eocd]));

// ── Restore config.js if we patched it ────────────────────────────────
if (deployedUrl) {
  fs.writeFileSync(configPath, originalConfig);
  console.log("✓ config.js restored (local dev unchanged)");
}

console.log(`\n✅  Packaged: ${path.basename(OUT_FILE)}`);
console.log(`   ${entries.length} files · ${(fs.statSync(OUT_FILE).size / 1024).toFixed(1)} KB`);
