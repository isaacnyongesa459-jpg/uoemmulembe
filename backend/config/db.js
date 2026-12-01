const { Pool } = require('pg');
const isProduction = process.env.NODE_ENV === 'production';
if (!process.env.DATABASE_URL) console.warn('DATABASE_URL is not configured; database calls will fail until it is set.');
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DB_SSL === 'false' ? false : (isProduction || process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false),
  max: Number(process.env.DB_POOL_MAX || 10), idleTimeoutMillis: 30000, connectionTimeoutMillis: 10000
});
pool.on('error', (err) => console.error('Unexpected database pool error:', err.message));
const query = (text, params) => pool.query(text, params);
const withTransaction = async (work) => { const client = await pool.connect(); try { await client.query('BEGIN'); const result = await work(client); await client.query('COMMIT'); return result; } catch (e) { await client.query('ROLLBACK'); throw e; } finally { client.release(); } };
module.exports = { pool, query, withTransaction };
