const jwt = require('jsonwebtoken');
const pool = require('../config/database');

// JWT认证中间件
exports.authenticate = async (req, res, next) => {
  try {
    const token = req.headers.authorization?.replace('Bearer ', '');

    if (!token) {
      return res.status(401).json({ success: false, message: '未提供认证令牌' });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const [users] = await pool.query(
      'SELECT * FROM users WHERE id = ? AND status = "active"',
      [decoded.userId]
    );

    if (users.length === 0) {
      return res.status(401).json({ success: false, message: '用户不存在或已被禁用' });
    }

    req.user = users[0];
    next();
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({ success: false, message: '令牌已过期' });
    }
    return res.status(401).json({ success: false, message: '无效的令牌' });
  }
};

// 角色验证中间件
exports.authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ success: false, message: '未认证' });
    }

    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ success: false, message: '权限不足' });
    }

    next();
  };
};

// SaaS租户验证中间件
exports.checkTenantSubscription = async (req, res, next) => {
  try {
    const tenantId = req.user.tenant_id || req.body.tenant_id || req.query.tenant_id;

    if (!tenantId) {
      return res.status(400).json({ success: false, message: '未指定租户' });
    }

    const [tenants] = await pool.query(
      'SELECT * FROM tenants WHERE id = ?',
      [tenantId]
    );

    if (tenants.length === 0) {
      return res.status(404).json({ success: false, message: '租户不存在' });
    }

    const tenant = tenants[0];

    // 检查订阅状态
    if (tenant.status === 'suspended') {
      return res.status(403).json({
        success: false,
        message: '账户已被暂停，请联系客服',
        code: 'ACCOUNT_SUSPENDED'
      });
    }

    if (tenant.status === 'expired') {
      return res.status(403).json({
        success: false,
        message: '订阅已过期，请续费',
        code: 'SUBSCRIPTION_EXPIRED'
      });
    }

    // 检查是否即将过期
    const now = new Date();
    const endDate = new Date(tenant.subscription_end_date);
    const daysLeft = Math.ceil((endDate - now) / (1000 * 60 * 60 * 24));

    if (daysLeft <= 3 && daysLeft > 0) {
      res.set('X-Subscription-Warning', `订阅将在${daysLeft}天后过期`);
    }

    req.tenant = tenant;
    next();
  } catch (error) {
    console.error('租户验证错误:', error);
    res.status(500).json({ success: false, message: '服务器错误' });
  }
};
