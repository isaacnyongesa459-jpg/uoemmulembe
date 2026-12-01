const jwt = require('jsonwebtoken');
const { fail } = require('../utils/response');
exports.authenticate = (req, res, next) => { const header = req.get('authorization') || ''; const token = header.startsWith('Bearer ') ? header.slice(7) : null; if (!token) return fail(res, 401, 'Authentication required'); try { req.user = jwt.verify(token, process.env.JWT_SECRET); return next(); } catch { return fail(res, 401, 'Invalid or expired token'); } };
exports.authenticateOptional = (req, res, next) => { const header = req.get('authorization') || ''; const token = header.startsWith('Bearer ') ? header.slice(7) : null; if (!token) return next(); try { req.user = jwt.verify(token, process.env.JWT_SECRET); return next(); } catch { return fail(res, 401, 'Invalid or expired token'); } };
exports.requireRole = (...roles) => (req, res, next) => roles.includes(req.user?.role) ? next() : fail(res, 403, 'Administrative access required');
