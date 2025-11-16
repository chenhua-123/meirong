const express = require('express');
const router = express.Router();
const tenantController = require('../controllers/tenantController');
const { authenticate, authorize } = require('../middleware/auth');

// 注册商家（公开）
router.post('/register', tenantController.createTenant);

// 获取租户列表（超级管理员）
router.get('/', authenticate, authorize('super_admin'), tenantController.getTenants);

// 获取租户详情
router.get('/:id', authenticate, tenantController.getTenantDetail);

// 更新租户信息
router.put('/:id', authenticate, authorize('merchant_admin', 'super_admin'), tenantController.updateTenant);

// 暂停租户（超级管理员）
router.post('/:id/suspend', authenticate, authorize('super_admin'), tenantController.suspendTenant);

// 恢复租户（超级管理员）
router.post('/:id/resume', authenticate, authorize('super_admin'), tenantController.resumeTenant);

// 获取租户统计
router.get('/:id/stats', authenticate, tenantController.getTenantStats);

// 获取平台统计（超级管理员）
router.get('/platform/stats', authenticate, authorize('super_admin'), tenantController.getPlatformStats);

module.exports = router;
