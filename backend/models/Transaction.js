const { query } = require('../config/db');
exports.byDonation = async (id) => (await query('SELECT * FROM payment_transactions WHERE donation_id=$1 ORDER BY created_at DESC', [id])).rows;
exports.byExternalId = async (provider, externalId) => (await query('SELECT * FROM payment_transactions WHERE provider=$1 AND external_id=$2', [provider, externalId])).rows[0];
