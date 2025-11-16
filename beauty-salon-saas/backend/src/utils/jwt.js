const jwt = require('jsonwebtoken');

// 生成访问令牌
exports.generateAccessToken = (userId, role, tenantId = null) => {
  return jwt.sign(
    {
      userId,
      role,
      tenantId,
      type: 'access'
    },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRE || '7d' }
  );
};

// 生成刷新令牌
exports.generateRefreshToken = (userId) => {
  return jwt.sign(
    {
      userId,
      type: 'refresh'
    },
    process.env.JWT_SECRET,
    { expiresIn: '30d' }
  );
};

// 验证令牌
exports.verifyToken = (token) => {
  try {
    return jwt.verify(token, process.env.JWT_SECRET);
  } catch (error) {
    throw new Error('无效的令牌');
  }
};
