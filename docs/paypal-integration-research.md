# PayPal integration references

- PayPal JavaScript SDK reference: https://developer.paypal.com/sdk/js/v5/reference
  - Smart Buttons use `createOrder`, `onApprove`, `onCancel`, and `onError`; the backend remains responsible for order creation and capture.
- PayPal currency reference: https://developer.paypal.com/v5/checkout/fx/currency-codes
  - KES (Kenyan Shilling) is listed among PayPal checkout currency codes. The deployed PayPal account and environment must still be verified for eligibility.

The UOEM implementation keeps PayPal secrets server-side, exposes only the public client ID through a backend configuration endpoint, and verifies capture amount/currency before changing a donation to successful.
