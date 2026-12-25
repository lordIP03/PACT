import * as SQLite from 'expo-sqlite';
import { parsePreference, type ThemePreference } from '@/constants/theme';

let database: SQLite.SQLiteDatabase | undefined;

async function query(sql: string, args: string[] = []) {
  database ??= SQLite.openDatabase('pact_settings.db');
  const [result] = await database.execAsync([{ sql, args }], false);
  if ('error' in result) throw result.error;
  return result.rows;
}

export async function loadAppearance(): Promise<ThemePreference> {
  await query('CREATE TABLE IF NOT EXISTS preferences (name TEXT PRIMARY KEY, value TEXT NOT NULL)');
  const rows = await query("SELECT value FROM preferences WHERE name = 'appearance'");
  return parsePreference(rows[0]?.value);
}

// Keep rapid changes in order, even if an earlier write fails.
let pending = Promise.resolve();
export function saveAppearance(value: ThemePreference) {
  const write = pending.then(async () => {
    await query("INSERT OR REPLACE INTO preferences (name, value) VALUES ('appearance', ?)", [value]);
  });
  pending = write.catch(() => {});
  return write;
}
