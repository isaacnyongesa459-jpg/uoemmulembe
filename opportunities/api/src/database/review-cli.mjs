import crypto from 'node:crypto';
import { loadConfig } from '../config.mjs';
import { createDatabasePool } from './pool.mjs';

const ID_PATTERN = /^[a-f0-9]{64}$/iu;
const ACTIONS = new Set(['approve', 'reject', 'archive', 'reopen']);

function argument(name) {
  const prefix = `--${name}=`;
  const value = process.argv.find((item) => item.startsWith(prefix));
  return value ? value.slice(prefix.length).trim() : '';
}

function fail(message) {
  throw new Error(message);
}

async function main() {
  const id = argument('id').toLowerCase();
  const action = argument('action').toLowerCase();
  const actor = argument('actor');
  const notes = argument('notes') || null;
  if (!ID_PATTERN.test(id)) fail('--id must be a 64-character hexadecimal opportunity ID.');
  if (!ACTIONS.has(action)) fail('--action must be approve, reject, archive, or reopen.');
  if (!actor || actor.length > 255) fail('--actor is required and must be at most 255 characters.');
  if (notes && notes.length > 5000) fail('--notes must be at most 5,000 characters.');

  const config = loadConfig();
  if (!config.databaseUrl) fail('DATABASE_URL is required for review operations.');
  const pool = createDatabasePool(config.databaseUrl, { mysqlSsl: config.mysqlSsl });
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute(
      'SELECT id, status, application_link, deadline, source_link FROM opportunities WHERE id = ? FOR UPDATE',
      [id],
    );
    const opportunity = rows[0];
    if (!opportunity) fail('Opportunity not found.');
    const nextStatus = { approve: 'active', reject: 'archived', archive: 'archived', reopen: 'pending_verification' }[action];
    if (action === 'approve' && !opportunity.application_link) {
      fail('Cannot approve an opportunity without a verified application_link.');
    }
    if (action === 'approve' && opportunity.deadline && new Date(opportunity.deadline) < new Date()) {
      fail('Cannot approve an opportunity whose deadline has passed.');
    }
    const verified = action === 'approve';
    await connection.execute(
      `UPDATE opportunities
       SET status = ?, verified_at = ?, verified_by = ?, reviewed_at = CURRENT_TIMESTAMP,
           review_notes = ?, expired_at = NULL
       WHERE id = ?`,
      [nextStatus, verified ? new Date() : null, verified ? actor : null, notes, id],
    );
    await connection.execute(
      `INSERT INTO opportunity_review_events
       (event_id, opportunity_id, action, actor_id, previous_status, new_status, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [crypto.randomUUID(), id, action === 'approve' ? 'approved' : action, actor, opportunity.status, nextStatus, notes],
    );
    await connection.commit();
    console.log(JSON.stringify({ opportunityId: id, action, previousStatus: opportunity.status, status: nextStatus }));
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
    await pool.end();
  }
}

main().catch((error) => {
  console.error(JSON.stringify({ event: 'review_failed', message: error.message }));
  process.exitCode = 1;
});
