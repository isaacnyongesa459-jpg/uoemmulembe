const fs = require('node:fs/promises');
const path = require('node:path');
const { pool } = require('../config/db');

async function initializeDatabase() {
  const schema = await fs.readFile(path.join(__dirname, 'schema.sql'), 'utf8');
  await pool.query(schema);
  // CREATE TABLE IF NOT EXISTS does not update tables created by an older
  // deployment. Keep this migration idempotent so Render restarts repair
  // schema drift before the donation routes accept traffic.
  await pool.query(`
    ALTER TABLE donations
      ADD COLUMN IF NOT EXISTS user_id uuid,
      ADD COLUMN IF NOT EXISTS donor_id uuid,
      ADD COLUMN IF NOT EXISTS amount numeric(12,2),
      ADD COLUMN IF NOT EXISTS currency char(3) DEFAULT 'KES',
      ADD COLUMN IF NOT EXISTS purpose text,
      ADD COLUMN IF NOT EXISTS anonymous boolean NOT NULL DEFAULT false,
      ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'pending',
      ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now(),
      ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
    ALTER TABLE donations ALTER COLUMN user_id DROP NOT NULL;
    ALTER TABLE donations ALTER COLUMN donor_id DROP NOT NULL;
    ALTER TABLE donations ALTER COLUMN anonymous SET DEFAULT false;
    ALTER TABLE donations ALTER COLUMN status SET DEFAULT 'pending';
    UPDATE donations SET currency = 'KES' WHERE currency IS NULL;
    UPDATE donations SET anonymous = false WHERE anonymous IS NULL;
    UPDATE donations SET status = 'pending' WHERE status IS NULL;
  `);
}

module.exports = { initializeDatabase };
