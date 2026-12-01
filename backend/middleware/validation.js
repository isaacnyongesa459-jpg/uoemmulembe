const { validationResult } = require('express-validator');
exports.validate = (req, res, next) => { const errors = validationResult(req); if (!errors.isEmpty()) return res.status(422).json({ success: false, error: 'Validation failed', details: errors.array().map(({ path, msg }) => ({ field: path, message: msg })) }); next(); };
