exports.ok = (res, data, status = 200) => res.status(status).json({ success: true, data });
exports.created = (res, data) => exports.ok(res, data, 201);
exports.fail = (res, status, message, details) => { const body = { success: false, error: message }; if (details) body.details = details; return res.status(status).json(body); };
