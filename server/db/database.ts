import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { Pool } from 'pg';
import fs from 'node:fs';
import path from 'node:path';
import { PG_SCHEMA_SQL } from './pgSchema.js';

export interface DbAdapter {
  isPostgres: boolean;
  get<T = Record<string, unknown>>(sql: string, ...params: unknown[]): Promise<T | undefined>;
  all<T = Record<string, unknown>>(sql: string, ...params: unknown[]): Promise<T[]>;
  run(sql: string, ...params: unknown[]): Promise<{ changes: number }>;
  exec(sql: string): Promise<void>;
}

let adapterPromise: Promise<DbAdapter> | null = null;
let overrideSqliteDb: DatabaseSync | null = null;

export function getDbPath(): string {
  return process.env.DATABASE_PATH || path.resolve(process.cwd(), 'data', 'vamsha.db');
}

export function getUploadDir(): string {
  return process.env.UPLOAD_DIR || path.resolve(process.cwd(), 'data', 'uploads');
}

function convertSqlForPg(sql: string): string {
  let idx = 0;
  let inSingleQuote = false;
  let out = '';
  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    if (ch === "'") {
      inSingleQuote = !inSingleQuote;
      out += ch;
    } else if (ch === '?' && !inSingleQuote) {
      idx += 1;
      out += `$${idx}`;
    } else {
      out += ch;
    }
  }
  return out.replace(/datetime\('now'\)/gi, 'CURRENT_TIMESTAMP');
}

function wrapSqlite(db: DatabaseSync): DbAdapter {
  return {
    isPostgres: false,
    async get<T = Record<string, unknown>>(sql: string, ...params: unknown[]): Promise<T | undefined> {
      return db.prepare(sql).get(...(params as SQLInputValue[])) as T | undefined;
    },
    async all<T = Record<string, unknown>>(sql: string, ...params: unknown[]): Promise<T[]> {
      return db.prepare(sql).all(...(params as SQLInputValue[])) as T[];
    },
    async run(sql: string, ...params: unknown[]): Promise<{ changes: number }> {
      const info = db.prepare(sql).run(...(params as SQLInputValue[]));
      return { changes: Number(info.changes ?? 0) };
    },
    async exec(sql: string): Promise<void> {
      db.exec(sql);
    },
  };
}

function wrapPostgres(pool: Pool): DbAdapter {
  return {
    isPostgres: true,
    async get<T = Record<string, unknown>>(sql: string, ...params: unknown[]): Promise<T | undefined> {
      const res = await pool.query(convertSqlForPg(sql), params);
      return res.rows[0] as T | undefined;
    },
    async all<T = Record<string, unknown>>(sql: string, ...params: unknown[]): Promise<T[]> {
      const res = await pool.query(convertSqlForPg(sql), params);
      return res.rows as T[];
    },
    async run(sql: string, ...params: unknown[]): Promise<{ changes: number }> {
      const res = await pool.query(convertSqlForPg(sql), params);
      return { changes: res.rowCount ?? 0 };
    },
    async exec(sql: string): Promise<void> {
      await pool.query(sql);
    },
  };
}

export async function getDb(): Promise<DbAdapter> {
  if (overrideSqliteDb) {
    return wrapSqlite(overrideSqliteDb);
  }
  if (adapterPromise) return adapterPromise;

  adapterPromise = (async () => {
    try {
      const databaseUrl = process.env.DATABASE_URL?.trim();
      if (databaseUrl && process.env.VITEST !== 'true') {
        const pool = new Pool({
          connectionString: databaseUrl,
          ssl: databaseUrl.includes('localhost') || databaseUrl.includes('127.0.0.1')
            ? undefined
            : { rejectUnauthorized: false },
          max: 5,
          connectionTimeoutMillis: 8000,
          idleTimeoutMillis: 30000,
        });
        const probe = await pool.query("SELECT to_regclass('public.voice_stories') AS tbl");
        if (!probe.rows[0]?.tbl) {
          await pool.query(PG_SCHEMA_SQL);
        }
        return wrapPostgres(pool);
      }

      const dbPath = getDbPath();
      if (dbPath !== ':memory:') {
        fs.mkdirSync(path.dirname(dbPath), { recursive: true });
      }
      fs.mkdirSync(getUploadDir(), { recursive: true });

      const db = new DatabaseSync(dbPath);
      db.exec('PRAGMA foreign_keys = ON;');
      db.exec('PRAGMA journal_mode = WAL;');
      runMigrations(db);
      return wrapSqlite(db);
    } catch (err) {
      adapterPromise = null;
      throw err;
    }
  })();

  return adapterPromise;
}

export function resetDbForTests(db: DatabaseSync): void {
  overrideSqliteDb = db;
  adapterPromise = Promise.resolve(wrapSqlite(db));
}

export function runMigrations(db: DatabaseSync): void {
  const migrationPath = path.resolve(process.cwd(), 'server', 'db', 'migrations', '001_init.sql');
  if (fs.existsSync(migrationPath)) {
    const sql = fs.readFileSync(migrationPath, 'utf-8');
    db.exec(sql);
  } else {
    db.exec(PG_SCHEMA_SQL);
  }
  db.exec(`
    CREATE TABLE IF NOT EXISTS uploaded_files (
      filename TEXT PRIMARY KEY,
      mime_type TEXT NOT NULL,
      data_base64 TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS voice_stories (
      id TEXT PRIMARY KEY,
      family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
      member_id TEXT NOT NULL REFERENCES family_members(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      language TEXT NOT NULL DEFAULT 'en',
      audio_url TEXT NOT NULL,
      duration_seconds INTEGER,
      recorded_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_voice_stories_member ON voice_stories(family_id, member_id);
  `);
}
