const express = require('express');
const router = express.Router();
const appointmentController = require('../controllers/appointmentController');
const { authenticate, authorize, checkTenantSubscription } = require('../middleware/auth');

// 创建预约
router.post('/', authenticate, checkTenantSubscription, appointmentController.createAppointment);

// 获取预约列表
router.get('/', authenticate, appointmentController.getAppointments);

// 获取预约详情
router.get('/:id', authenticate, appointmentController.getAppointmentDetail);

// 确认预约（商家）
router.post('/:id/confirm', authenticate, authorize('merchant_admin', 'merchant_staff'), appointmentController.confirmAppointment);

// 取消预约
router.post('/:id/cancel', authenticate, appointmentController.cancelAppointment);

// 开始服务（商家）
router.post('/:id/start', authenticate, authorize('merchant_admin', 'merchant_staff'), appointmentController.startService);

// 完成服务（商家）
router.post('/:id/complete', authenticate, authorize('merchant_admin', 'merchant_staff'), appointmentController.completeAppointment);

// 获取可用时间段
router.get('/available-slots', appointmentController.getAvailableTimeSlots);

module.exports = router;
