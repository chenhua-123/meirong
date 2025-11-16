const express = require('express');
const router = express.Router();
const queueController = require('../controllers/queueController');
const { authenticate, authorize, checkTenantSubscription } = require('../middleware/auth');

// 加入排队
router.post('/join', authenticate, checkTenantSubscription, queueController.joinQueue);

// 获取排队信息
router.get('/:id', authenticate, queueController.getQueueInfo);

// 获取排队列表
router.get('/', authenticate, queueController.getQueues);

// 叫号（商家）
router.post('/:id/call', authenticate, authorize('merchant_admin', 'merchant_staff'), queueController.callQueue);

// 开始服务（商家）
router.post('/:id/start', authenticate, authorize('merchant_admin', 'merchant_staff'), queueController.startQueueService);

// 完成服务（商家）
router.post('/:id/complete', authenticate, authorize('merchant_admin', 'merchant_staff'), queueController.completeQueue);

// 取消排队
router.post('/:id/cancel', authenticate, queueController.cancelQueue);

// 获取排队统计
router.get('/stats/current', authenticate, queueController.getQueueStats);

module.exports = router;
