const crypto = require('node:crypto');
const { fail } = require('../utils/response');
exports.notFound = (req, res) => fail(res, 404, 'Route not found');
exports.errorHandler = (err, req, res, next) => {
  const errorId = crypto.randomUUID();
  console.error(JSON.stringify({ errorId, method: req.method, path: req.originalUrl, message: err.message, code: err.code, stack: err.stack }));
  if (res.headersSent) return next(err);
  const status = err.status || 500;
  if (status < 500) return fail(res, status, err.message);
  const body = { success: false, error: 'Internal server error', errorId };
  if (typeof err.code === 'string' && /^[A-Z0-9]{5}$/.test(err.code)) body.errorCode = err.code;
  return res.status(status).json(body);
};
