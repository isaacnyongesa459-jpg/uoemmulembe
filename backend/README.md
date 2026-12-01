# UoE Mulembe API

A production-structured Express/PostgreSQL API for authenticated users, donations, M-Pesa Daraja STK Push, PayPal orders/capture/webhooks, and administrative reporting. It is intentionally isolated under `backend/`; existing static-site files are not changed.

## Local setup

```bash
cd backend
cp .env.example .env
# fill in DATABASE_URL and JWT_SECRET; leave provider credentials blank for health checks
npm install
psql "$DATABASE_URL" -f database/schema.sql
npm start
```

`GET /api/health` verifies the database connection and returns HTTP 503 with `database: unavailable` until the schema/database is reachable. `GET /api/ready` is also available as a readiness probe. Run `npm test` for the automated HTTP smoke tests.

## Render

Create/configure the existing Render Web Service with:

- Root Directory: `backend`
- Build Command: `npm install`
- Start Command: `npm start`
- Environment: Node
- Add `DATABASE_URL` from the Render PostgreSQL database and all required variables in `.env.example`.
- Run `database/schema.sql` once against the database before accepting donations.

Set `DB_SSL=true` for Render PostgreSQL. Set `FRONTEND_ORIGIN` to the exact HTTPS origin(s) allowed to call the API, comma-separated; do not use `*` for a credential-bearing API.

## Frontend connection

The static frontend is configured with the public HTTPS API origin in `data/donation-client-config.json`. Keep only the endpoint, currency, limits and public request contract there; never place Daraja, PayPal, database, JWT secrets or payment PINs in the static site. Provider credentials and callback configuration must be verified in the Render environment before advertising a provider as live.

Typical flow: `POST /api/donations` creates a pending KES donation, then an authenticated client calls `/api/mpesa/stkpush` or `/api/paypal/create-order`. The API only changes a donation to `successful` after a verified provider result. PayPal webhook delivery requires a configured `PAYPAL_WEBHOOK_ID` and REST signature verification.

## Admin provisioning

Registration always creates a normal `user`. After reviewing the account, promote it using a controlled SQL session and record it in `admin_users`:

```sql
UPDATE users SET role = 'admin' WHERE email = 'admin@example.com';
INSERT INTO admin_users (user_id) SELECT id FROM users WHERE email = 'admin@example.com'
ON CONFLICT (user_id) DO NOTHING;
```

Do not expose this operation as a public endpoint.

## Sandbox testing

For M-Pesa sandbox, obtain Daraja sandbox credentials, use `MPESA_ENVIRONMENT=sandbox`, set the sandbox shortcode/passkey, and expose `POST /api/mpesa/callback` on a public HTTPS Render URL. Use a sandbox-supported phone number. Initiation is not proof of payment; verify the callback record and transaction status.

For PayPal sandbox, create sandbox REST app credentials, set `PAYPAL_MODE=sandbox`, configure the return/cancel URLs and the PayPal webhook URL as `https://<render-host>/api/paypal/webhook`. Copy the webhook ID into `PAYPAL_WEBHOOK_ID`, subscribe to the relevant payment events, create an order, approve it with a sandbox buyer, and capture it. Do not use production credentials during development.

## Verification checklist

- [ ] `GET /api/health` returns 200.
- [ ] `GET /api/ready` returns 200 after schema/database setup.
- [ ] Registration and login return a JWT; passwords are stored as bcrypt hashes.
- [ ] Unauthenticated protected routes return 401 and admin routes reject normal users.
- [ ] Donation bounds, KES currency, UUIDs, and M-Pesa phone numbers are validated.
- [ ] M-Pesa callback is reachable over HTTPS and successful status comes only from a callback result code of 0.
- [ ] PayPal webhook signature verification succeeds and duplicate transmission IDs are ignored.
- [ ] No `.env`, credentials, access tokens, or database URLs are committed.
- [ ] Only after each provider's live or sandbox checks pass should that provider be advertised as available on the static frontend.
