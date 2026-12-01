import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig } from '../config.mjs';
import { createDatabasePool } from './pool.mjs';

const ID_PATTERN = /^[a-f0-9]{64}$/iu;
const SOURCE_ID = 'opportunities-for-youth';
const SOURCE_NAME = 'Opportunities for Youth';
const SOURCE_ORIGIN = 'https://opportunitiesforyouth.org';
const SOURCE_HOME = `${SOURCE_ORIGIN}/`;
const SOURCE_ROBOTS = `${SOURCE_ORIGIN}/robots.txt`;

function argument(name) {
  const prefix = `--${name}=`;
  const value = process.argv.find((item) => item.startsWith(prefix));
  return value ? value.slice(prefix.length).trim() : '';
}

function sqlDate(value) {
  if (!value || typeof value !== 'string') return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString().slice(0, 19).replace('T', ' ');
}

function sqlDeadline(value) {
  if (!value || typeof value !== 'string') return { date: null, text: null };
  if (/^\d{4}-\d{2}-\d{2}$/u.test(value)) return { date: value, text: null };
  const parsed = new Date(value);
  if (!Number.isNaN(parsed.getTime())) return { date: parsed.toISOString().slice(0, 10), text: null };
  return { date: null, text: value.slice(0, 160) };
}

function json(value, fallback) {
  return JSON.stringify(value ?? fallback);
}

function mapRecord(record) {
  if (!record || !ID_PATTERN.test(String(record.id ?? ''))) return null;
  if (typeof record.title !== 'string' || record.title.trim().length < 5) return null;
  if (typeof record.sourceLink !== 'string' || !/^https:\/\//u.test(record.sourceLink)) return null;
  const deadline = sqlDeadline(record.deadline);
  return {
    id: String(record.id).toLowerCase(),
    title: record.title.slice(0, 500),
    organization: record.organization?.slice(0, 255) ?? null,
    category: record.category || 'other',
    description: record.description ?? null,
    eligibility: record.eligibility ?? null,
    location: record.location?.slice(0, 255) ?? null,
    applicationLink: record.applicationLink?.slice(0, 2048) ?? null,
    applicationLinkCandidates: record.applicationLinkCandidates ?? [],
    sourceLink: record.sourceLink.slice(0, 2048),
    deadline: deadline.date,
    deadlineText: deadline.text,
    publicationDate: sqlDate(record.publicationDate),
    discoveredAt: sqlDate(record.discoveredAt) ?? new Date().toISOString().slice(0, 19).replace('T', ' '),
    lastUpdatedAt: sqlDate(record.lastUpdatedAt) ?? new Date().toISOString().slice(0, 19).replace('T', ' '),
    workMode: ['remote', 'onsite', 'hybrid'].includes(record.workMode) ? record.workMode : 'unknown',
    fundingDetails: record.fundingDetails ?? null,
    verificationFlags: record.verificationFlags ?? ['pending_provider_verification'],
    sourceCategorySlugs: record.sourceCategorySlugs ?? [],
  };
}

async function main() {
  const input = argument('file') || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../scraper/out/pending-opportunities.json');
  const actor = argument('actor') || 'scraper-import';
  const records = JSON.parse(await readFile(input, 'utf8'));
  if (!Array.isArray(records)) throw new Error('Pending input must be a JSON array.');
  const mapped = records.map(mapRecord).filter(Boolean);
  const config = loadConfig();
  if (!config.databaseUrl) throw new Error('DATABASE_URL is required for import operations.');
  const pool = createDatabasePool(config.databaseUrl, { mysqlSsl: config.mysqlSsl });
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    await connection.execute(
      `INSERT INTO opportunity_sources
       (source_id, name, origin, homepage_url, robots_url, enabled, policy_reviewed_at)
       VALUES (?, ?, ?, ?, ?, 1, CURRENT_TIMESTAMP)
       ON DUPLICATE KEY UPDATE name=VALUES(name), origin=VALUES(origin), homepage_url=VALUES(homepage_url), robots_url=VALUES(robots_url), enabled=1`,
      [SOURCE_ID, SOURCE_NAME, SOURCE_ORIGIN, SOURCE_HOME, SOURCE_ROBOTS],
    );
    for (const record of mapped) {
      await connection.execute(
        `INSERT INTO opportunities
         (id, source_id, source_url_hash, title, organization, category, description, eligibility,
          location, application_link, application_link_candidates, source_name, source_link,
          deadline, deadline_text, publication_date, discovered_at, last_updated_at, status,
          work_mode, funding_details, verification_flags, source_category_slugs)
         VALUES (?, ?, SHA2(?, 256), ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending_verification', ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
          title=VALUES(title), organization=VALUES(organization), category=VALUES(category),
          description=VALUES(description), eligibility=VALUES(eligibility), location=VALUES(location),
          application_link=VALUES(application_link), application_link_candidates=VALUES(application_link_candidates),
          source_link=VALUES(source_link), deadline=VALUES(deadline), deadline_text=VALUES(deadline_text),
          publication_date=VALUES(publication_date), last_updated_at=VALUES(last_updated_at), work_mode=VALUES(work_mode),
          funding_details=VALUES(funding_details), verification_flags=VALUES(verification_flags),
          source_category_slugs=VALUES(source_category_slugs),
          status=IF(opportunities.status='active', opportunities.status, 'pending_verification')`,
        [record.id, SOURCE_ID, record.sourceLink, record.title, record.organization, record.category,
          record.description, record.eligibility, record.location, record.applicationLink,
          json(record.applicationLinkCandidates, []), SOURCE_NAME, record.sourceLink, record.deadline,
          record.deadlineText, record.publicationDate, record.discoveredAt, record.lastUpdatedAt,
          record.workMode, record.fundingDetails, json(record.verificationFlags, []), json(record.sourceCategorySlugs, [])],
      );
    }
    await connection.execute(
      'UPDATE opportunity_sources SET last_successful_run_at=CURRENT_TIMESTAMP, last_error_code=NULL WHERE source_id=?',
      [SOURCE_ID],
    );
    await connection.commit();
    console.log(JSON.stringify({ event: 'pending_imported', input, actor, recordsRead: records.length, recordsImported: mapped.length, publication: 'disabled' }));
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
    await pool.end();
  }
}

main().catch((error) => {
  console.error(JSON.stringify({ event: 'pending_import_failed', message: error.message }));
  process.exitCode = 1;
});
