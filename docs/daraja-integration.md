# Donation payment integration

## Current state

The existing static website now communicates with the deployed API at `https://uoemulembe-api.onrender.com` over HTTPS. `data/donation-client-config.json` exposes only the public API origin, currency and amount bounds. It contains no Daraja credentials, PayPal secrets, database credentials, access tokens or M-Pesa PINs.

The donation page keeps the existing layout and supports:

- M-Pesa STK Push through `POST /api/donations` followed by `POST /api/mpesa/stkpush`.
- M-Pesa status polling through `GET /api/mpesa/status/:checkoutRequestId`.
- PayPal order creation through `POST /api/donations` followed by `POST /api/paypal/create-order`.
- PayPal approval return and server-side capture through `POST /api/paypal/capture-order`.
- Backend-confirmed `pending`, `successful` and `failed` statuses.

Anonymous payment initiation is allowed for the public donation flow. Protected donation history and administration routes still require JWT authentication. Provider credentials and callback/webhook processing stay on Render.

## API contract

The browser creates a pending KES donation:

```json
{
  "amount": 500,
  "currency": "KES",
  "anonymous": true,
  "purpose": "MULEMBE_UNION_DONATION"
}
```

The browser then sends the returned donation ID to the selected provider flow. The backend never treats an STK Push request or PayPal order creation as successful. M-Pesa success requires the Daraja callback result code `0`; PayPal success requires a completed capture or verified PayPal webhook.

## Verification

1. Open `https://isaacnyongesa459-jpg.github.io/uoemmulembe/donations.html`.
2. Open browser DevTools → Network.
3. Select an amount and enter a sandbox-compatible phone number.
4. Click **Donate with M-Pesa** and verify requests go to `https://uoemulembe-api.onrender.com/api/donations` and `/api/mpesa/stkpush`.
5. Confirm the response remains `pending` until Daraja calls `/api/mpesa/callback`.
6. For PayPal, click **Continue with PayPal**, approve in the sandbox, and verify the return request calls `/api/paypal/capture-order`.
7. Verify status and receipts in the PostgreSQL transaction tables or admin API.

The static site must remain HTTPS so browser mixed-content protection does not block the API calls. Render CORS must include the GitHub Pages origin `https://isaacnyongesa459-jpg.github.io`.
