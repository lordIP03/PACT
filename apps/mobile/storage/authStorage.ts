import * as SQLite from 'expo-sqlite';

const DB_NAME = 'pact_auth.db';
let db: SQLite.Database | null = null;
let initialized = false;

function getDb(): SQLite.Database {
  if (!db) {
    db = SQLite.openDatabase(DB_NAME);
  }
  return db;
}

function execSql(
  sql: string,
  args: SQLite.SQLStatementArg[] = [],
): Promise<SQLite.SQLResultSet> {
  const database = getDb();
  return new Promise((resolve, reject) => {
    database.transaction(
      (tx) => {
        tx.executeSql(
          sql,
          args,
          (_tx, res) => resolve(res),
          (_tx, err) => {
            reject(err);
            return false;
          },
        );
      },
      (txErr) => reject(txErr),
    );
  });
}

async function ensureTable(): Promise<void> {
  if (initialized) return;
  await execSql(`
    CREATE TABLE IF NOT EXISTS auth_session (
      id INTEGER PRIMARY KEY NOT NULL CHECK (id = 1),
      access_token TEXT NOT NULL,
      refresh_token TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);
  initialized = true;
}

export interface StoredTokens {
  accessToken: string;
  refreshToken: string;
}

export async function saveStoredTokens(tokens: StoredTokens): Promise<void> {
  await ensureTable();
  await execSql(
    `INSERT OR REPLACE INTO auth_session (id, access_token, refresh_token, updated_at)
     VALUES (1, ?, ?, ?);`,
    [tokens.accessToken, tokens.refreshToken, new Date().toISOString()],
  );
}

export async function loadStoredTokens(): Promise<StoredTokens | null> {
  await ensureTable();
  const res = await execSql(
    `SELECT access_token, refresh_token FROM auth_session WHERE id = 1 LIMIT 1;`,
  );
  if (res.rows.length === 0) return null;
  const row = res.rows.item(0);
  return {
    accessToken: row.access_token,
    refreshToken: row.refresh_token,
  };
}

export async function clearStoredTokens(): Promise<void> {
  await ensureTable();
  await execSql(`DELETE FROM auth_session WHERE id = 1;`);
}
