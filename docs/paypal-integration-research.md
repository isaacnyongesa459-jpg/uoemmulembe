# PayPal integration references

- PayPal JavaScript SDK reference: https://developer.paypal.com/sdk/js/v5/reference
  - Smart Buttons use `createOrder`, `onApprove`, `onCancel`, and `onError`; the backend remains responsible for order creation and capture.
- PayPal currency reference: https://developer.paypal.com/v5/checkout/fx/currency-codes
  - KES (Kenyan Shilling) is listed among PayPal checkout currency codes. The deployed PayPal account and environment must still be verified for eligibility.

The UOEM implementation keeps PayPal secrets server-side, exposes only the public client ID through a backend configuration endpoint, and verifies capture amount/currency before changing a donation to successful.

## Live diagnosis

The deployed live order request was tested with KSh 10 and KSh 100. PayPal returned HTTP 422 with `CURRENCY_NOT_SUPPORTED`. The live PayPal client credentials were accepted, so authentication was not the failure. The UOEM fix keeps the donation and public total in KES but uses a supported PayPal Checkout currency (USD by default) with an explicit configured KES-to-USD quote, stores that quote with the pending transaction, and verifies capture against the provider amount and currency.

Additional official references:

- PayPal Orders v2 create-order reference: https://developer.paypal.com/api/orders/v2/orders-create
- PayPal Orders v2 error messages: https://developer.paypal.com/api/orders/v2/error-messages
- PayPal exchange-rate quote API: https://developer.paypal.com/api/pricing/v2/quote-exchange-rates
