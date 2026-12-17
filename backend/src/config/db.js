import mysql from 'mysql2/promise';
import { env } from './env.js';

export const pool = mysql.createPool({
  host: env.db.host,
  port: env.db.port,
  user: env.db.user,
  password: env.db.password,
  database: env.db.name,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  // MySQL runs on the same machine with time_zone = SYSTEM, and DATETIME
  // columns are written with NOW() (local time). Reading them as local keeps
  // stored values and JS Date objects consistent.
  timezone: 'local',
  decimalNumbers: true,
  charset: 'utf8mb4',
  // Local MySQL 8.4 uses caching_sha2_password; allow fetching its public key
  // over the loopback connection (no TLS on localhost).
  allowPublicKeyRetrieval: true,
});

/**
 * Run a query and return rows (or the OkPacket for writes).
 * Uses mysql2's client-side escaping, so `?` placeholders are always safe.
 */
export async function query(sql, params = []) {
  const [rows] = await pool.query(sql, params);
  return rows;
}

/** Run a set of queries inside a single transaction. */
export async function withTransaction(fn) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const result = await fn(conn);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}
