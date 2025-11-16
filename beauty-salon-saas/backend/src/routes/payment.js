const express = require('express');
const router = express.Router();
const paymentController = require('../controllers/paymentController');
const { authenticate, authorize } = require('../middleware/auth');

// 创建预约支付订单
router.post('/appointment', authenticate, paymentController.createAppointmentPayment);

// 创建订阅支付订单
router.post('/subscription', authenticate, authorize('merchant_admin'), paymentController.createSubscriptionPayment);

// 微信支付回调
router.post('/wechat/notify', paymentController.wechatPayNotify);

// 支付宝支付回调
router.post('/alipay/notify', paymentController.alipayNotify);

// 查询支付状态
router.get('/:payment_id/status', authenticate, paymentController.queryPaymentStatus);

// 申请退款
router.post('/refund', authenticate, authorize('merchant_admin', 'super_admin'), paymentController.refund);

module.exports = router;
