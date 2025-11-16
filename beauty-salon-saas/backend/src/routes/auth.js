const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const { authenticate } = require('../middleware/auth');

// 微信小程序登录
router.post('/wechat/login', authController.wechatLogin);

// 后台管理员登录
router.post('/admin/login', authController.adminLogin);

// 绑定手机号（需要认证）
router.post('/bind-phone', authenticate, authController.bindPhone);

// 获取当前用户信息
router.get('/me', authenticate, authController.getCurrentUser);

module.exports = router;
