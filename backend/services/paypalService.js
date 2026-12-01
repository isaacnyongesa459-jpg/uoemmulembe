const axios = require('axios');

const configuredMode = (process.env.PAYPAL_MODE || process.env.PAYPAL_ENV || 'sandbox').trim().toLowerCase();
const paypalMode = ['production', 'live'].includes(configuredMode) ? 'production' : 'sandbox';
const base = paypalMode === 'production' ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com';
const currency = (process.env.PAYPAL_CURRENCY || 'KES').trim().toUpperCase();

exports.clientConfig = () => ({
  enabled: Boolean(process.env.PAYPAL_CLIENT_ID && process.env.PAYPAL_CLIENT_SECRET),
  clientId: process.env.PAYPAL_CLIENT_ID || null,
  currency,
  mode: paypalMode,
  returnUrlConfigured: Boolean(process.env.PAYPAL_RETURN_URL),
  cancelUrlConfigured: Boolean(process.env.PAYPAL_CANCEL_URL),
});

exports.token = async () => {
  try {
    const response = await axios.post(`${base}/v1/oauth2/token`, 'grant_type=client_credentials', {
      auth: { username: process.env.PAYPAL_CLIENT_ID, password: process.env.PAYPAL_CLIENT_SECRET },
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      timeout: 15000,
    });
    return response.data.access_token;
  } catch (error) {
    if (error.response?.status === 401) {
      throw Object.assign(new Error(`PayPal credentials were rejected by the configured ${paypalMode} environment`), { status: 502, code: 'PAYPAL_AUTH' });
    }
    throw error;
  }
};

exports.createOrder = async (amount, orderCurrency = currency) => {
  const token = await exports.token();
  try {
    const response = await axios.post(`${base}/v2/checkout/orders`, {
      intent: 'CAPTURE',
      purchase_units: [{
        amount: { currency_code: orderCurrency, value: Number(amount).toFixed(2) },
      }],
      application_context: {
        return_url: process.env.PAYPAL_RETURN_URL,
        cancel_url: process.env.PAYPAL_CANCEL_URL,
        user_action: 'PAY_NOW',
        shipping_preference: 'NO_SHIPPING',
      },
    }, {
      headers: { Authorization: `Bearer ${token}` },
      timeout: 20000,
    });
    return response.data;
  } catch (error) {
    const detail = error.response?.data?.details?.[0];
    if (error.response?.status === 422) {
      throw Object.assign(new Error('PayPal rejected the order configuration'), {
        status: 422,
        code: 'PAYPAL_ORDER_REJECTED',
        providerCode: detail?.issue || error.response?.data?.name || 'UNSPECIFIED',
      });
    }
    throw error;
  }
};

exports.capture = async orderId => {
  const token = await exports.token();
  const response = await axios.post(`${base}/v2/checkout/orders/${encodeURIComponent(orderId)}/capture`, {}, {
    headers: { Authorization: `Bearer ${token}` },
    timeout: 20000,
  });
  return response.data;
};

exports.verifyWebhook = async (headers, body) => {
  if (!process.env.PAYPAL_WEBHOOK_ID) throw Object.assign(new Error('PayPal webhook verification is not configured'), { status: 503 });
  const token = await exports.token();
  const response = await axios.post(`${base}/v1/notifications/verify-webhook-signature`, {
    auth_algo: headers['paypal-auth-algo'],
    cert_url: headers['paypal-cert-url'],
    transmission_id: headers['paypal-transmission-id'],
    transmission_sig: headers['paypal-transmission-sig'],
    transmission_time: headers['paypal-transmission-time'],
    webhook_id: process.env.PAYPAL_WEBHOOK_ID,
    webhook_event: body,
  }, {
    headers: { Authorization: `Bearer ${token}` },
    timeout: 15000,
  });
  return response.data.verification_status === 'SUCCESS';
};
