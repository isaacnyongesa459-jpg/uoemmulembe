const test = require('node:test');
const assert = require('node:assert/strict');
const app = require('./server');

let server;
let base;
test.before(async () => { server = app.listen(0); await new Promise(resolve => server.once('listening', resolve)); base = `http://127.0.0.1:${server.address().port}`; });
test.after(() => server.close());

async function request(path, options) { const response = await fetch(`${base}${path}`, options); return { status: response.status, body: await response.json() }; }

test('health endpoint is public and does not require a database', async () => { const result = await request('/api/health'); assert.equal(result.status, 200); assert.equal(result.body.data.status, 'ok'); });
test('unknown routes return a JSON 404', async () => { const result = await request('/does-not-exist'); assert.equal(result.status, 404); assert.equal(result.body.success, false); });
test('protected donation listing requires authentication', async () => { const result = await request('/api/donations'); assert.equal(result.status, 401); });
test('registration validates weak input before database access', async () => { const result = await request('/api/auth/register', { method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({ email: 'not-an-email', password: 'short', name: 'A' }) }); assert.equal(result.status, 422); assert.equal(result.body.error, 'Validation failed'); });
