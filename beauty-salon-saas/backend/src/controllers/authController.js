const pool = require('../config/database');
const bcrypt = require('bcryptjs');
const jwtUtils = require('../utils/jwt');
const wechatService = require('../utils/wechat');

// 微信小程序登录
exports.wechatLogin = async (req, res) => {
  try {
    const { code, userInfo, tenantCode } = req.body;

    if (!code) {
      return res.status(400).json({ success: false, message: '缺少登录码' });
    }

    // 获取微信用户信息
    const wxData = await wechatService.login(code);

    // 查找或创建用户
    let [users] = await pool.query(
      'SELECT * FROM users WHERE openid = ?',
      [wxData.openid]
    );

    let user;
    let isNewUser = false;

    if (users.length === 0) {
      // 创建新用户
      const [result] = await pool.query(`
        INSERT INTO users (openid, unionid, nickname, avatar_url, gender, role, status)
        VALUES (?, ?, ?, ?, ?, 'customer', 'active')
      `, [
        wxData.openid,
        wxData.unionid,
        userInfo?.nickName || '微信用户',
        userInfo?.avatarUrl,
        userInfo?.gender === 1 ? 'male' : (userInfo?.gender === 2 ? 'female' : 'unknown')
      ]);

      user = {
        id: result.insertId,
        openid: wxData.openid,
        unionid: wxData.unionid,
        nickname: userInfo?.nickName || '微信用户',
        avatar_url: userInfo?.avatarUrl,
        role: 'customer',
        tenant_id: null
      };
      isNewUser = true;
    } else {
      user = users[0];

      // 更新用户信息
      if (userInfo) {
        await pool.query(`
          UPDATE users
          SET nickname = ?, avatar_url = ?, unionid = ?
          WHERE id = ?
        `, [userInfo.nickName, userInfo.avatarUrl, wxData.unionid, user.id]);
      }
    }

    // 如果提供了租户代码，关联用户到租户（用于员工登录）
    if (tenantCode) {
      const [tenants] = await pool.query(
        'SELECT id FROM tenants WHERE tenant_code = ? AND status != "suspended"',
        [tenantCode]
      );

      if (tenants.length > 0) {
        user.tenant_id = tenants[0].id;
      }
    }

    // 生成JWT令牌
    const token = jwtUtils.generateAccessToken(user.id, user.role, user.tenant_id);

    res.json({
      success: true,
      data: {
        token,
        user: {
          id: user.id,
          nickname: user.nickname,
          avatar_url: user.avatar_url,
          role: user.role,
          tenant_id: user.tenant_id
        },
        isNewUser
      }
    });
  } catch (error) {
    console.error('微信登录错误:', error);
    res.status(500).json({ success: false, message: '登录失败' });
  }
};

// 后台管理员登录
exports.adminLogin = async (req, res) => {
  try {
    const { phone, password } = req.body;

    if (!phone || !password) {
      return res.status(400).json({ success: false, message: '请输入手机号和密码' });
    }

    const [users] = await pool.query(`
      SELECT * FROM users
      WHERE phone = ?
      AND role IN ('merchant_admin', 'merchant_staff', 'super_admin')
      AND status = 'active'
    `, [phone]);

    if (users.length === 0) {
      return res.status(401).json({ success: false, message: '用户不存在或密码错误' });
    }

    const user = users[0];

    // 验证密码
    const isValidPassword = await bcrypt.compare(password, user.password_hash);
    if (!isValidPassword) {
      return res.status(401).json({ success: false, message: '用户不存在或密码错误' });
    }

    // 如果是商家管理员，检查租户状态
    if (user.role !== 'super_admin' && user.tenant_id) {
      const [tenants] = await pool.query(
        'SELECT * FROM tenants WHERE id = ?',
        [user.tenant_id]
      );

      if (tenants.length === 0 || tenants[0].status === 'suspended') {
        return res.status(403).json({
          success: false,
          message: '账户已被暂停，请联系客服',
          code: 'ACCOUNT_SUSPENDED'
        });
      }

      if (tenants[0].status === 'expired') {
        return res.status(403).json({
          success: false,
          message: '订阅已过期，请续费',
          code: 'SUBSCRIPTION_EXPIRED'
        });
      }
    }

    // 生成JWT令牌
    const token = jwtUtils.generateAccessToken(user.id, user.role, user.tenant_id);

    res.json({
      success: true,
      data: {
        token,
        user: {
          id: user.id,
          nickname: user.nickname,
          phone: user.phone,
          role: user.role,
          tenant_id: user.tenant_id
        }
      }
    });
  } catch (error) {
    console.error('管理员登录错误:', error);
    res.status(500).json({ success: false, message: '登录失败' });
  }
};

// 绑定手机号
exports.bindPhone = async (req, res) => {
  try {
    const { phone, code } = req.body;
    const userId = req.user.id;

    // TODO: 验证短信验证码

    // 更新手机号
    await pool.query(
      'UPDATE users SET phone = ? WHERE id = ?',
      [phone, userId]
    );

    res.json({
      success: true,
      message: '手机号绑定成功'
    });
  } catch (error) {
    console.error('绑定手机号错误:', error);
    res.status(500).json({ success: false, message: '绑定失败' });
  }
};

// 获取当前用户信息
exports.getCurrentUser = async (req, res) => {
  try {
    const [users] = await pool.query(`
      SELECT
        u.*,
        t.name as tenant_name,
        t.status as tenant_status,
        t.subscription_end_date
      FROM users u
      LEFT JOIN tenants t ON u.tenant_id = t.id
      WHERE u.id = ?
    `, [req.user.id]);

    if (users.length === 0) {
      return res.status(404).json({ success: false, message: '用户不存在' });
    }

    const user = users[0];
    delete user.password_hash;

    res.json({
      success: true,
      data: user
    });
  } catch (error) {
    console.error('获取用户信息错误:', error);
    res.status(500).json({ success: false, message: '获取用户信息失败' });
  }
};
