const { fail } = require('../utils/response');
exports.notFound = (req, res) => fail(res, 404, 'Route not found');
exports.errorHandler = (err, req, res, next) => { console.error(`${req.method} ${req.originalUrl}: ${err.message}`); if (res.headersSent) return next(err); const status = err.status || 500; return fail(res, status, status >= 500 ? 'Internal server error' : err.message); };
