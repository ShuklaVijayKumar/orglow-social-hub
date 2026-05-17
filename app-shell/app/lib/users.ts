import type { User } from "./auth";
import fs from "fs";
import path from "path";

const DATABASE_URL = process.env.DATABASE_URL;

/* ── PostgreSQL (Railway production) ─────────────────────────────────── */
let _pool: import("pg").Pool | null = null;

async function getPool() {
  if (!_pool) {
    const { Pool } = await import("pg");
    _pool = new Pool({
      connectionString: DATABASE_URL,
      ssl: { rejectUnauthorized: false },
    });
    await _pool.query(`
      CREATE TABLE IF NOT EXISTS users (
        key          TEXT PRIMARY KEY,
        email        TEXT UNIQUE NOT NULL,
        name         TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        role         TEXT NOT NULL DEFAULT 'member',
        created_at   TEXT NOT NULL
      )
    `);
  }
  return _pool;
}

function toUser(row: Record<string, string>): User {
  return {
    email: row.email,
    name: row.name,
    passwordHash: row.password_hash,
    role: row.role as "admin" | "member",
    createdAt: row.created_at,
  };
}

/* ── Local JSON (dev fallback) ────────────────────────────────────────── */
const DB_PATH = path.join(process.cwd(), "data", "users.json");

function readDB(): Record<string, User> {
  try { return JSON.parse(fs.readFileSync(DB_PATH, "utf8")); }
  catch { return {}; }
}

function writeDB(db: Record<string, User>) {
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2));
}

function normalise(email: string) {
  return email.toLowerCase().replace(/[^a-z0-9]/g, "_");
}

/* ── Unified API ──────────────────────────────────────────────────────── */
export async function getUser(email: string): Promise<User | null> {
  if (DATABASE_URL) {
    const pool = await getPool();
    const { rows } = await pool.query("SELECT * FROM users WHERE email = $1", [email.toLowerCase()]);
    return rows[0] ? toUser(rows[0]) : null;
  }
  return readDB()[normalise(email)] ?? null;
}

export async function listUsers(): Promise<User[]> {
  if (DATABASE_URL) {
    const pool = await getPool();
    const { rows } = await pool.query("SELECT * FROM users ORDER BY created_at");
    return rows.map(toUser);
  }
  return Object.values(readDB());
}

export async function userExists(email: string): Promise<boolean> {
  return (await getUser(email)) !== null;
}

export async function createUser(user: User): Promise<void> {
  if (DATABASE_URL) {
    const pool = await getPool();
    await pool.query(
      `INSERT INTO users (key, email, name, password_hash, role, created_at)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (key) DO UPDATE
         SET email=$2, name=$3, password_hash=$4, role=$5, created_at=$6`,
      [normalise(user.email), user.email.toLowerCase(), user.name, user.passwordHash, user.role, user.createdAt]
    );
    return;
  }
  const db = readDB();
  db[normalise(user.email)] = user;
  writeDB(db);
}

export async function updateUser(email: string, patch: Partial<User>): Promise<void> {
  const existing = await getUser(email);
  if (!existing) throw new Error("User not found");
  await createUser({ ...existing, ...patch });
}

export async function deleteUser(email: string): Promise<void> {
  if (DATABASE_URL) {
    const pool = await getPool();
    await pool.query("DELETE FROM users WHERE email = $1", [email.toLowerCase()]);
    return;
  }
  const db = readDB();
  delete db[normalise(email)];
  writeDB(db);
}
