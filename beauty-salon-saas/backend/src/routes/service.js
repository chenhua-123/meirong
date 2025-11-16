const express = require('express');
const router = express.Router();
const serviceController = require('../controllers/serviceController');
const { authenticate, authorize } = require('../middleware/auth');

// 创建服务（商家）
router.post('/', authenticate, authorize('merchant_admin'), serviceController.createService);

// 获取服务列表
router.get('/', serviceController.getServices);

// 获取服务详情
router.get('/:id', serviceController.getServiceDetail);

// 更新服务（商家）
router.put('/:id', authenticate, authorize('merchant_admin'), serviceController.updateService);

// 删除服务（商家）
router.delete('/:id', authenticate, authorize('merchant_admin'), serviceController.deleteService);

// 获取服务分类
router.get('/categories/list', serviceController.getCategories);

module.exports = router;
