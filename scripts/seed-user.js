#!/usr/bin/env node
/**
 * seed-user.js — Create or overwrite a user.
 *
 * Usage:
 *   node seed-user.js --name "Alice" --email alice@example.com --password secret123 --role admin
 *
 * Flags:
 *   --name      Full display name  (required)
 *   --email     Login email        (required)
 *   --password  Plain-text pw      (required, will be hashed before storing)
 *   --role      admin | member     (default: admin)
 *
 * Storage:
 *   - If DATABASE_URL is set → writes to PostgreSQL (Railway)
 *   - Otherwise              → writes to app-shell/data/users.json (local dev)
 */

const crypto = require("crypto");
const fs     = require("fs");
const path   = require("path");

/* ── Load .env.local ─────────────────────────────────────────────────── */
const envFile = path.join(__dirname, "..", "app-shell", ".env.local");
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const idx = trimmed.indexOf("=");
    if (idx < 0) continue;
    const key = trimmed.slice(0, idx).trim();
    const val = trimmed.slice(idx + 1).trim().replace(/^["']|["']$/g, "");
    if (!process.env[key]) process.env[key] = val;
  }
}

/* ── Parse CLI args ──────────────────────────────────────────────────── */
function arg(name) {
  const idx = process.argv.indexOf(`--${name}`);
  return idx !== -1 ? process.argv[idx + 1] : null;
}

const name     = arg("name");
const email    = arg("email");
const password = arg("password");
const role     = arg("role") || "admin";

if (!name || !email || !password) {
  console.error("Usage: node seed-user.js --name <name> --email <email> --password <password> [--role admin|member]");
  process.exit(1);
}
if (!["admin", "member"].includes(role)) {
  console.error("--role must be 'admin' or 'member'");
  process.exit(1);
}

/* ── Helpers ─────────────────────────────────────────────────────────── */
function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.pbkdf2Sync(pw, salt, 100_000, 32, "sha256").toString("hex");
  return `${salt}:${hash}`;
}

function normalise(em) {
  return em.toLowerCase().replace(/[^a-z0-9]/g, "_");
}

const user = {
  email: email.toLowerCase(),
  name,
  passwordHash: hashPassword(password),
  role,
  createdAt: new Date().toISOString(),
};

/* ── Write to PostgreSQL or local JSON ───────────────────────────────── */
async function main() {
  if (process.env.DATABASE_URL) {
    const { Pool } = require("pg");
    const pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: { rejectUnauthorized: false },
    });

    await pool.query(`
      CREATE TABLE IF NOT EXISTS users (
        key          TEXT PRIMARY KEY,
        email        TEXT UNIQUE NOT NULL,
        name         TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        role         TEXT NOT NULL DEFAULT 'member',
        created_at   TEXT NOT NULL
      )
    `);

    await pool.query(
      `INSERT INTO users (key, email, name, password_hash, role, created_at)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (key) DO UPDATE
         SET email=$2, name=$3, password_hash=$4, role=$5, created_at=$6`,
      [normalise(user.email), user.email, user.name, user.passwordHash, user.role, user.createdAt]
    );

    await pool.end();
    console.log(`\n✓ User saved to PostgreSQL`);
  } else {
    const DB_PATH = path.join(__dirname, "..", "app-shell", "data", "users.json");
    let db = {};
    try { db = JSON.parse(fs.readFileSync(DB_PATH, "utf8")); } catch {}
    db[normalise(user.email)] = user;
    fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
    fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2));
    console.log(`\n✓ User saved to ${DB_PATH}`);
  }

  console.log(`  Email : ${user.email}`);
  console.log(`  Name  : ${user.name}`);
  console.log(`  Role  : ${user.role}`);
}

main().catch((err) => { console.error("Error:", err.message); process.exit(1); });
