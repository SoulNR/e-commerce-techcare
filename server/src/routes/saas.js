const express = require('express');
const router = express.Router();
const saasController = require('../controllers/saasController');
const { optionalAuth } = require('../middleware/auth');
const { createRateLimiter } = require('../middleware/security');

const publicLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 60 });

// Coupons validation & public active promos
router.get('/coupons/active', publicLimiter, saasController.getPublicActiveCoupons);
router.post('/coupons/validate', publicLimiter, saasController.validateCoupon);

// IT Service bookings
router.get('/services/slots', saasController.getBookedSlots);
router.get('/services/track', publicLimiter, saasController.trackServiceBooking);
router.post('/services', publicLimiter, optionalAuth, saasController.createServiceBooking);

module.exports = router;
