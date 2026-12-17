/**
 * Waits for the embedded MySQL server (TCP 127.0.0.1), creates the database
 * and application user, imports database/schema.sql on a fresh database and
 * writes /tmp/seed-required when the products table is still empty.
 *
 * Uses Node + mysql2 (pure JS over TCP) instead of the native mysql CLI so it
 * works regardless of Unix-socket behaviour in the container sandbox.
 */
import fs from 'node:fs';
import mysql from 'mysql2/promise';

const host = '127.0.0.1';
const port = Number(process.env.DB_PORT || 3306);
const dbName = process.env.DB_NAME || 'boutique_db';
const dbUser = process.env.DB_USER || 'boutique';
const dbPassword = process.env.DB_PASSWORD || '';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const qid = (name) => '`' + String(name).replaceAll('`', '``') + '`';

function connectRoot() {
  return mysql.createConnection({
    host,
    port,
    user: 'root',
    password: '',
    connectTimeout: 5000,
    multipleStatements: true,
  });
}

let conn = null;
let lastError = null;
const deadline = Date.now() + 60_000;
while (Date.now() < deadline) {
  try {
    conn = await connectRoot();
    break;
  } catch (err) {
    lastError = err;
    await sleep(1000);
  }
}
if (!conn) {
  console.error(`Could not connect to MySQL on ${host}:${port} within 60s: ${lastError?.message}`);
  process.exit(1);
}
console.log('✓ MySQL is ready');

try {
  await conn.query(
    `CREATE DATABASE IF NOT EXISTS ${qid(dbName)} CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci`,
  );
  for (const userHost of ['%', 'localhost']) {
    await conn.query('CREATE USER IF NOT EXISTS ?@? IDENTIFIED BY ?', [dbUser, userHost, dbPassword]);
    await conn.query('ALTER USER ?@? IDENTIFIED BY ?', [dbUser, userHost, dbPassword]);
    await conn.query(`GRANT ALL PRIVILEGES ON ${qid(dbName)}.* TO ?@?`, [dbUser, userHost]);
  }
  await conn.query('FLUSH PRIVILEGES');

  const [tableRows] = await conn.query(
    'SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_schema = ?',
    [dbName],
  );
  if (Number(tableRows[0].n) === 0) {
    console.log('→ Importing schema...');
    const schema = fs
      .readFileSync('/app/database/schema.sql', 'utf8')
      .replaceAll('boutique_db', dbName);
    await conn.query(schema);
  }

  const [productRows] = await conn.query(`SELECT COUNT(*) AS n FROM ${qid(dbName)}.products`);
  const productCount = Number(productRows[0].n);
  if (productCount === 0) fs.writeFileSync('/tmp/seed-required', '1');
  console.log(`✓ Database ready (${productCount} products)`);
} catch (err) {
  console.error(`Database preparation failed: ${err.message}`);
  if (err.sqlMessage && err.sqlMessage !== err.message) console.error(err.sqlMessage);
  process.exit(1);
} finally {
  await conn.end().catch(() => {});
}
