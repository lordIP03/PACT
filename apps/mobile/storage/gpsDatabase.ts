import * as SQLite from 'expo-sqlite';
import type { GpsSampleInput } from '@pact/shared';

const DB_NAME = 'pact_gps.db';

let dbInstance: SQLite.Database | null = null;
let initPromise: Promise<void> | null = null;

function getDb(): SQLite.Database {
  if (!dbInstance) {
    dbInstance = SQLite.openDatabase(DB_NAME);
  }
  return dbInstance;
}

function runSql(
  sql: string,
  args: SQLite.SQLStatementArg[] = [],
): Promise<SQLite.SQLResultSet> {
  const db = getDb();
  return new Promise((resolve, reject) => {
    db.transaction(
      (tx) => {
        tx.executeSql(
          sql,
          args,
          (_tx, result) => resolve(result),
          (_tx, error) => {
            reject(error);
            return false;
          },
        );
      },
      (txError) => reject(txError),
    );
  });
}

export interface LocalActiveSession {
  sessionId: string;
  commitmentId: string;
  startedAt: string;
  plannedDurationSeconds: number;
  nextSequenceNumber: number;
  status: 'in_progress' | 'interrupted' | 'finished';
}

export interface LocalGpsPointRow extends GpsSampleInput {
  id: number;
  sessionId: string;
  synced: number;
}

/**
 * Initializes SQLite tables for local GPS buffering and session crash recovery.
 * Safe to call repeatedly across foreground/background task launches.
 */
export async function initGpsDatabase(): Promise<void> {
  if (!initPromise) {
    initPromise = (async () => {
      await runSql(`
        CREATE TABLE IF NOT EXISTS local_active_session (
          session_id TEXT PRIMARY KEY NOT NULL,
          commitment_id TEXT NOT NULL,
          started_at TEXT NOT NULL,
          planned_duration_seconds INTEGER NOT NULL,
          next_sequence_number INTEGER NOT NULL DEFAULT 0,
          status TEXT NOT NULL DEFAULT 'in_progress',
          updated_at TEXT NOT NULL
        );
      `);

      await runSql(`
        CREATE TABLE IF NOT EXISTS local_gps_points (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          session_id TEXT NOT NULL,
          sequence_number INTEGER NOT NULL,
          latitude REAL NOT NULL,
          longitude REAL NOT NULL,
          recorded_at TEXT NOT NULL,
          accuracy_meters REAL,
          speed_ms REAL,
          synced INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL,
          UNIQUE(session_id, sequence_number)
        );
      `);

      await runSql(`
        CREATE INDEX IF NOT EXISTS idx_local_gps_session_synced
        ON local_gps_points (session_id, synced, sequence_number);
      `);
    })().catch((err) => {
      initPromise = null;
      throw err;
    });
  }

  return initPromise;
}

/**
 * Persists or updates the active tracking session metadata locally.
 */
export async function saveLocalActiveSession(
  session: LocalActiveSession,
): Promise<void> {
  await initGpsDatabase();
  const now = new Date().toISOString();
  await runSql(
    `INSERT OR REPLACE INTO local_active_session (
      session_id,
      commitment_id,
      started_at,
      planned_duration_seconds,
      next_sequence_number,
      status,
      updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?);`,
    [
      session.sessionId,
      session.commitmentId,
      session.startedAt,
      session.plannedDurationSeconds,
      session.nextSequenceNumber,
      session.status,
      now,
    ],
  );
}

/**
 * Loads the currently active (or recovering) tracking session from SQLite.
 */
export async function getLocalActiveSession(): Promise<LocalActiveSession | null> {
  await initGpsDatabase();
  const res = await runSql(
    `SELECT session_id, commitment_id, started_at, planned_duration_seconds, next_sequence_number, status
     FROM local_active_session
     WHERE status = 'in_progress'
     ORDER BY updated_at DESC
     LIMIT 1;`,
  );

  if (res.rows.length === 0) return null;
  const row = res.rows.item(0);
  return {
    sessionId: row.session_id,
    commitmentId: row.commitment_id,
    startedAt: row.started_at,
    plannedDurationSeconds: row.planned_duration_seconds,
    nextSequenceNumber: row.next_sequence_number,
    status: row.status,
  };
}

/**
 * Updates local session status (e.g. when finished or marked interrupted).
 */
export async function updateLocalSessionStatus(
  sessionId: string,
  status: LocalActiveSession['status'],
): Promise<void> {
  await initGpsDatabase();
  await runSql(
    `UPDATE local_active_session SET status = ?, updated_at = ? WHERE session_id = ?;`,
    [status, new Date().toISOString(), sessionId],
  );
}

/**
 * Atomically assigns the next sequence number and buffers a GPS sample locally.
 * Samples survive navigation, backgrounding, network loss, and app restarts.
 */
export async function appendLocalGpsPoints(
  sessionId: string,
  samples: Array<Omit<GpsSampleInput, 'sequenceNumber'>>,
): Promise<GpsSampleInput[]> {
  if (samples.length === 0) return [];
  await initGpsDatabase();

  const db = getDb();
  return new Promise((resolve, reject) => {
    const inserted: GpsSampleInput[] = [];

    db.transaction(
      (tx) => {
        tx.executeSql(
          `SELECT next_sequence_number FROM local_active_session WHERE session_id = ?;`,
          [sessionId],
          (_tx, res) => {
            if (res.rows.length === 0) {
              return;
            }
            let seq: number = res.rows.item(0).next_sequence_number;
            const now = new Date().toISOString();

            for (const sample of samples) {
              const point: GpsSampleInput = {
                sequenceNumber: seq,
                latitude: sample.latitude,
                longitude: sample.longitude,
                recordedAt: sample.recordedAt,
                accuracyMeters: sample.accuracyMeters ?? null,
                speedMs: sample.speedMs ?? null,
              };
              inserted.push(point);

              tx.executeSql(
                `INSERT OR IGNORE INTO local_gps_points (
                  session_id, sequence_number, latitude, longitude,
                  recorded_at, accuracy_meters, speed_ms, synced, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?);`,
                [
                  sessionId,
                  point.sequenceNumber,
                  point.latitude,
                  point.longitude,
                  point.recordedAt,
                  point.accuracyMeters ?? null,
                  point.speedMs ?? null,
                  now,
                ],
              );

              seq += 1;
            }

            tx.executeSql(
              `UPDATE local_active_session
               SET next_sequence_number = ?, updated_at = ?
               WHERE session_id = ?;`,
              [seq, now, sessionId],
            );
          },
        );
      },
      (err) => reject(err),
      () => resolve(inserted),
    );
  });
}

/**
 * Reads unsynchronized GPS points in sequence order for batch upload.
 */
export async function getUnsyncedGpsPoints(
  sessionId: string,
  limit: number = 100,
): Promise<GpsSampleInput[]> {
  await initGpsDatabase();
  const res = await runSql(
    `SELECT sequence_number, latitude, longitude, recorded_at, accuracy_meters, speed_ms
     FROM local_gps_points
     WHERE session_id = ? AND synced = 0
     ORDER BY sequence_number ASC
     LIMIT ?;`,
    [sessionId, limit],
  );

  const points: GpsSampleInput[] = [];
  for (let i = 0; i < res.rows.length; i += 1) {
    const row = res.rows.item(i);
    points.push({
      sequenceNumber: row.sequence_number,
      latitude: row.latitude,
      longitude: row.longitude,
      recordedAt: row.recorded_at,
      accuracyMeters: row.accuracy_meters,
      speedMs: row.speed_ms,
    });
  }
  return points;
}

/**
 * Marks server-confirmed sequence numbers as synced so they are not re-uploaded.
 */
export async function markGpsPointsSynced(
  sessionId: string,
  sequenceNumbers: number[],
): Promise<void> {
  if (sequenceNumbers.length === 0) return;
  await initGpsDatabase();
  const placeholders = sequenceNumbers.map(() => '?').join(', ');
  await runSql(
    `UPDATE local_gps_points
     SET synced = 1
     WHERE session_id = ? AND sequence_number IN (${placeholders});`,
    [sessionId, ...sequenceNumbers],
  );
}

/**
 * Returns local buffer counts and all points for a session (for live map & recovery).
 */
export async function getLocalSessionStats(sessionId: string): Promise<{
  totalCount: number;
  unsyncedCount: number;
  points: GpsSampleInput[];
}> {
  await initGpsDatabase();
  const res = await runSql(
    `SELECT sequence_number, latitude, longitude, recorded_at, accuracy_meters, speed_ms, synced
     FROM local_gps_points
     WHERE session_id = ?
     ORDER BY sequence_number ASC;`,
    [sessionId],
  );

  const points: GpsSampleInput[] = [];
  let unsyncedCount = 0;

  for (let i = 0; i < res.rows.length; i += 1) {
    const row = res.rows.item(i);
    if (row.synced === 0) unsyncedCount += 1;
    points.push({
      sequenceNumber: row.sequence_number,
      latitude: row.latitude,
      longitude: row.longitude,
      recordedAt: row.recorded_at,
      accuracyMeters: row.accuracy_meters,
      speedMs: row.speed_ms,
    });
  }

  return {
    totalCount: points.length,
    unsyncedCount,
    points,
  };
}
