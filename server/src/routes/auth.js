const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const saasController = require('../controllers/saasController');
const { authenticateToken } = require('../middleware/auth');
const { createRateLimiter } = require('../middleware/security');

const authLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 30 });

router.post('/register', authLimiter, authController.register);
router.post('/login', authLimiter, authController.login);
router.post('/firebase', authLimiter, authController.firebaseLogin);
router.post('/email-otp/send', authLimiter, authController.sendEmailOtp);
router.post('/email-otp/verify', authLimiter, authController.verifyEmailOtp);
router.post('/email-otp/magic', authLimiter, authController.verifyEmailMagicLink);
router.get('/me', authenticateToken, authController.getMe);
router.put('/profile', authenticateToken, authController.updateProfile);
router.post('/password', authenticateToken, authController.setOrChangePassword);
router.get('/login-history', authenticateToken, authController.getMyLoginHistory);
router.get('/sync', authenticateToken, authController.getSyncState);
router.put('/sync', authenticateToken, authController.saveSyncState);
router.delete('/account', authenticateToken, authController.deleteMyAccount);

router.get('/addresses', authenticateToken, saasController.getAddresses);
router.post('/addresses', authenticateToken, saasController.saveAddress);
router.put('/addresses/:id/primary', authenticateToken, saasController.setPrimaryAddress);
router.delete('/addresses/:id', authenticateToken, saasController.deleteAddress);

module.exports = router;
