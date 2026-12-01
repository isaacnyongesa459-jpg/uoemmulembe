const express = require('express');
const { body } = require('express-validator');
const controller = require('../controllers/paypalController');
const { validate } = require('../middleware/validation');
const { authenticateOptional } = require('../middleware/auth');

const router = express.Router();
router.get('/config', controller.config);
router.post('/create-order', authenticateOptional, [body('donationId').isUUID()], validate, controller.create);
router.post('/capture-order', authenticateOptional, [body('orderId').isString().trim().isLength({ min: 5, max: 100 })], validate, controller.capture);
router.post('/cancel-order', authenticateOptional, [body('orderId').isString().trim().isLength({ min: 5, max: 100 })], validate, controller.cancel);
router.post('/webhook', express.json({ limit: '200kb' }), controller.webhook);
module.exports = router;
