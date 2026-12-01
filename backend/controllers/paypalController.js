const { query, withTransaction } = require('../config/db');
const svc = require('../services/paypalService');
const { ok, fail } = require('../utils/response');

exports.config = async (req, res) => ok(res, svc.clientConfig());

exports.create = async (req, res, next) => {
  try {
    const donation = (await query('SELECT * FROM donations WHERE id=$1', [req.body.donationId])).rows[0];
    if (!donation) return fail(res, 404, 'Donation not found');
    if (donation.status !== 'pending') return fail(res, 409, 'This donation is no longer available for payment');
    if (donation.currency !== svc.clientConfig().donationCurrency) return fail(res, 409, 'Donation currency is not supported by PayPal configuration');

    const created = await svc.createOrder(donation.amount);
    const order = created.order;
    await query(
      'INSERT INTO payment_transactions (donation_id,provider,external_id,status,amount,currency,raw_response) VALUES ($1,\'paypal\',$2,\'pending\',$3,$4,$5) ON CONFLICT (provider,external_id) DO NOTHING',
      [donation.id, order.id, donation.amount, donation.currency, { order, quote: created.quote }],
    );
    return ok(res, {
      orderId: order.id,
      approvalUrl: order.links?.find(link => link.rel === 'approve')?.href || null,
      status: order.status,
    });
  } catch (error) {
    if (error.code === 'PAYPAL_ORDER_REJECTED') return fail(res, 422, 'PayPal rejected this checkout configuration.', { providerCode: error.providerCode });
    if (error.code === 'PAYPAL_FX_CONFIG') return fail(res, 503, 'PayPal currency conversion is not configured on the backend.');
    return next(error);
  }
};

exports.capture = async (req, res, next) => {
  try {
    const transaction = (await query('SELECT * FROM payment_transactions WHERE provider=\'paypal\' AND external_id=$1', [req.body.orderId])).rows[0];
    if (!transaction) return fail(res, 404, 'PayPal order not found');
    if (transaction.status === 'successful') return ok(res, { status: 'successful' });
    if (transaction.status === 'cancelled' || transaction.status === 'failed') return ok(res, { status: transaction.status });

    const result = await svc.capture(req.body.orderId);
    const capture = result.purchase_units?.[0]?.payments?.captures?.[0];
    const expectedQuote = transaction.raw_response?.quote || { amount: transaction.amount, currency: transaction.currency };
    const capturedAmount = capture?.amount?.value;
    const capturedCurrency = capture?.amount?.currency_code;
    const amountMatches = capturedAmount !== undefined && Number(capturedAmount) === Number(expectedQuote.amount);
    const currencyMatches = capturedCurrency === expectedQuote.currency;
    if (!amountMatches || !currencyMatches) {
      return fail(res, 409, 'PayPal payment details did not match the donation');
    }

    const successful = result.status === 'COMPLETED' && capture?.status === 'COMPLETED';
    await withTransaction(async connection => {
      await connection.query(
        'UPDATE payment_transactions SET status=$1,provider_reference=$2,completed_at=CASE WHEN $1=\'successful\' THEN now() ELSE completed_at END,raw_response=$3 WHERE id=$4 AND status=\'pending\'',
        [successful ? 'successful' : 'failed', capture?.id || null, result, transaction.id],
      );
      await connection.query(
        'UPDATE donations SET status=$1,updated_at=now() WHERE id=$2 AND status=\'pending\'',
        [successful ? 'successful' : 'failed', transaction.donation_id],
      );
    });
    return ok(res, { status: successful ? 'successful' : 'failed' });
  } catch (error) {
    return next(error);
  }
};

exports.cancel = async (req, res, next) => {
  try {
    const transaction = (await query('SELECT * FROM payment_transactions WHERE provider=\'paypal\' AND external_id=$1', [req.body.orderId])).rows[0];
    if (!transaction) return fail(res, 404, 'PayPal order not found');
    if (transaction.status === 'successful') return fail(res, 409, 'A completed PayPal payment cannot be cancelled');
    await withTransaction(async connection => {
      await connection.query('UPDATE payment_transactions SET status=\'cancelled\',completed_at=now() WHERE id=$1 AND status=\'pending\'', [transaction.id]);
      await connection.query('UPDATE donations SET status=\'cancelled\',updated_at=now() WHERE id=$1 AND status=\'pending\'', [transaction.donation_id]);
    });
    return ok(res, { status: 'cancelled' });
  } catch (error) {
    return next(error);
  }
};

exports.webhook = async (req, res, next) => {
  try {
    const eventId = req.get('paypal-transmission-id');
    if (!eventId) return fail(res, 400, 'Missing webhook transmission id');
    const valid = await svc.verifyWebhook(req.headers, req.body);
    if (!valid) return fail(res, 400, 'Invalid PayPal webhook signature');
    const duplicate = (await query('SELECT 1 FROM paypal_webhooks WHERE event_id=$1', [eventId])).rowCount > 0;
    if (duplicate) return ok(res, { received: true });
    await query('INSERT INTO paypal_webhooks(event_id,event_type,payload) VALUES($1,$2,$3)', [eventId, req.body.event_type, req.body]);
    const orderId = req.body.resource?.supplementary_data?.related_ids?.order_id || req.body.resource?.id;
    const successful = req.body.event_type === 'PAYMENT.CAPTURE.COMPLETED';
    const failed = /\.DENIED$|\.DECLINED$|\.FAILED$/.test(req.body.event_type || '');
    if (orderId && (successful || failed)) {
      const status = successful ? 'successful' : 'failed';
      await withTransaction(async connection => {
        await connection.query(
          'UPDATE payment_transactions SET status=$1,provider_reference=COALESCE(provider_reference,$2),completed_at=CASE WHEN $1=\'successful\' THEN now() ELSE completed_at END,raw_response=$3 WHERE provider=\'paypal\' AND external_id=$4 AND status=\'pending\'',
          [status, req.body.resource?.id || null, req.body, orderId],
        );
        await connection.query(
          'UPDATE donations SET status=$1,updated_at=now() WHERE id IN (SELECT donation_id FROM payment_transactions WHERE provider=\'paypal\' AND external_id=$2) AND status=\'pending\'',
          [status, orderId],
        );
      });
    }
    return ok(res, { received: true });
  } catch (error) {
    return next(error);
  }
};
