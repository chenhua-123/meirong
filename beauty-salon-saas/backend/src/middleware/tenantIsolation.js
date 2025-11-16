// 多租户数据隔离中间件
exports.isolateTenantData = (req, res, next) => {
  const originalQuery = req.query || {};
  const originalBody = req.body || {};

  // 自动添加租户ID过滤（如果用户不是超级管理员）
  if (req.user && req.user.role !== 'super_admin' && req.user.tenant_id) {
    // 在查询参数中添加租户过滤
    req.query = {
      ...originalQuery,
      tenant_id: req.user.tenant_id
    };

    // 在请求体中添加租户ID
    if (req.method === 'POST' || req.method === 'PUT') {
      req.body = {
        ...originalBody,
        tenant_id: req.user.tenant_id
      };
    }
  }

  next();
};

// 验证数据属于当前租户
exports.verifyTenantOwnership = (tableName, idField = 'id') => {
  return async (req, res, next) => {
    const pool = require('../config/database');
    const resourceId = req.params[idField] || req.body[idField];
    const tenantId = req.user.tenant_id;

    if (req.user.role === 'super_admin') {
      return next(); // 超级管理员跳过检查
    }

    if (!resourceId) {
      return res.status(400).json({ success: false, message: '缺少资源ID' });
    }

    try {
      const [rows] = await pool.query(
        `SELECT tenant_id FROM ${tableName} WHERE id = ?`,
        [resourceId]
      );

      if (rows.length === 0) {
        return res.status(404).json({ success: false, message: '资源不存在' });
      }

      if (rows[0].tenant_id !== tenantId) {
        return res.status(403).json({ success: false, message: '无权访问该资源' });
      }

      next();
    } catch (error) {
      console.error('租户所有权验证错误:', error);
      res.status(500).json({ success: false, message: '服务器错误' });
    }
  };
};
