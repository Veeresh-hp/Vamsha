import { getDb } from './database.js';

const db = await getDb();
if (db.isPostgres) {
  const row = await db.get<{ cnt: string | number }>(
    "SELECT count(*) as cnt FROM information_schema.tables WHERE table_schema = 'public'"
  );
  console.log(`Vamsha PostgreSQL migrations applied successfully. Tables present: ${row?.cnt ?? 0}`);
} else {
  const row = await db.get<{ cnt: number }>("SELECT count(*) as cnt FROM sqlite_master WHERE type='table'");
  console.log(`Vamsha SQLite migrations applied successfully. Tables present: ${row?.cnt ?? 0}`);
}
process.exit(0);
