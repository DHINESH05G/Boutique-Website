import app from './app.js';
import { env } from './config/env.js';
import { pool } from './config/db.js';

async function start() {
  try {
    await pool.query('SELECT 1');
    console.log('✅ MySQL connected');
  } catch (err) {
    console.error('❌ Could not connect to MySQL. Is the database server running? (scripts/db-start.ps1)');
    console.error(`   ${err.message}`);
    process.exit(1);
  }

  app.listen(env.port, () => {
    console.log(`🚀 API server running on http://localhost:${env.port}`);
    console.log(`   Environment: ${env.nodeEnv} | SMS provider: ${env.smsProvider}`);
  });
}

start();
