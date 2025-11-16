const pool = require('../config/database');
const bcrypt = require('bcryptjs');
const moment = require('moment');

// 创建租户（注册商家）
exports.createTenant = async (req, res) => {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const {
      name,
      contact_person,
      contact_phone,
      email,
      address,
      admin_password
    } = req.body;

    // 生成租户编码
    const tenant_code = `T${Date.now()}${Math.random().toString(36).substring(2, 6).toUpperCase()}`;

    // 计算试用期结束日期
    const trial_end_date = moment().add(parseInt(process.env.TRIAL_PERIOD_DAYS || 7), 'days').toDate();

    // 创建租户
    const [tenantResult] = await connection.query(`
      INSERT INTO tenants (
        tenant_code, name, contact_person, contact_phone, email, address,
        status, trial_end_date
      ) VALUES (?, ?, ?, ?, ?, ?, 'trial', ?)
    `, [tenant_code, name, contact_person, contact_phone, email, address, trial_end_date]);

    const tenant_id = tenantResult.insertId;

    // 创建管理员账号
    const password_hash = await bcrypt.hash(admin_password, 10);

    await connection.query(`
      INSERT INTO users (
        tenant_id, phone, real_name, nickname, role, password_hash, status
      ) VALUES (?, ?, ?, ?, 'merchant_admin', ?, 'active')
    `, [tenant_id, contact_phone, contact_person, contact_person, password_hash]);

    await connection.commit();

    res.json({
      success: true,
      message: '注册成功',
      data: {
        tenant_id,
        tenant_code,
        trial_end_date,
        admin_phone: contact_phone
      }
    });
  } catch (error) {
    await connection.rollback();
    console.error('创建租户错误:', error);
    res.status(500).json({ success: false, message: '注册失败' });
  } finally {
    connection.release();
  }
};

// 获取租户列表（超级管理员）
exports.getTenants = async (req, res) => {
  try {
    const { status, page = 1, limit = 20, keyword } = req.query;

    let whereConditions = [];
    let params = [];

    if (status) {
      whereConditions.push('status = ?');
      params.push(status);
    }

    if (keyword) {
      whereConditions.push('(name LIKE ? OR tenant_code LIKE ? OR contact_phone LIKE ?)');
      const searchTerm = `%${keyword}%`;
      params.push(searchTerm, searchTerm, searchTerm);
    }

    const whereClause = whereConditions.length > 0
      ? 'WHERE ' + whereConditions.join(' AND ')
      : '';

    const [countResult] = await pool.query(`
      SELECT COUNT(*) as total FROM tenants ${whereClause}
    `, params);

    const total = countResult[0].total;
    const offset = (page - 1) * limit;

    params.push(parseInt(limit), offset);

    const [tenants] = await pool.query(`
      SELECT * FROM tenants
      ${whereClause}
      ORDER BY created_at DESC
      LIMIT ? OFFSET ?
    `, params);

    res.json({
      success: true,
      data: {
        tenants,
        pagination: {
          total,
          page: parseInt(page),
          limit: parseInt(limit),
          pages: Math.ceil(total / limit)
        }
      }
    });
  } catch (error) {
    console.error('获取租户列表错误:', error);
    res.status(500).json({ success: false, message: '获取租户列表失败' });
  }
};

// 获取租户详情
exports.getTenantDetail = async (req, res) => {
  try {
    const { id } = req.params;

    const [tenants] = await pool.query(
      'SELECT * FROM tenants WHERE id = ?',
      [id]
    );

    if (tenants.length === 0) {
      return res.status(404).json({ success: false, message: '租户不存在' });
    }

    const tenant = tenants[0];

    // 获取订阅统计
    const subscriptionService = require('../services/subscriptionService');
    const stats = await subscriptionService.getTenantSubscriptionStats(id);

    res.json({
      success: true,
      data: {
        ...tenant,
        subscription_stats: stats
      }
    });
  } catch (error) {
    console.error('获取租户详情错误:', error);
    res.status(500).json({ success: false, message: '获取租户详情失败' });
  }
};

// 更新租户信息
exports.updateTenant = async (req, res) => {
  try {
    const { id } = req.params;
    const {
      name,
      contact_person,
      contact_phone,
      email,
      address,
      logo_url,
      settings
    } = req.body;

    const [result] = await pool.query(`
      UPDATE tenants
      SET name = COALESCE(?, name),
          contact_person = COALESCE(?, contact_person),
          contact_phone = COALESCE(?, contact_phone),
          email = COALESCE(?, email),
          address = COALESCE(?, address),
          logo_url = COALESCE(?, logo_url),
          settings = COALESCE(?, settings)
      WHERE id = ?
    `, [name, contact_person, contact_phone, email, address, logo_url,
        settings ? JSON.stringify(settings) : null, id]);

    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: '租户不存在' });
    }

    res.json({
      success: true,
      message: '更新成功'
    });
  } catch (error) {
    console.error('更新租户错误:', error);
    res.status(500).json({ success: false, message: '更新失败' });
  }
};

// 暂停租户（超级管理员）
exports.suspendTenant = async (req, res) => {
  try {
    const { id } = req.params;
    const { reason } = req.body;

    const subscriptionService = require('../services/subscriptionService');
    await subscriptionService.suspendTenant(id, reason);

    res.json({
      success: true,
      message: '租户已暂停'
    });
  } catch (error) {
    console.error('暂停租户错误:', error);
    res.status(500).json({ success: false, message: '暂停租户失败' });
  }
};

// 恢复租户（超级管理员）
exports.resumeTenant = async (req, res) => {
  try {
    const { id } = req.params;

    const subscriptionService = require('../services/subscriptionService');
    await subscriptionService.resumeTenant(id);

    res.json({
      success: true,
      message: '租户已恢复'
    });
  } catch (error) {
    console.error('恢复租户错误:', error);
    res.status(500).json({ success: false, message: '恢复租户失败' });
  }
};

// 获取租户统计数据
exports.getTenantStats = async (req, res) => {
  try {
    const { id } = req.params;
    const { start_date, end_date } = req.query;

    const today = new Date().toISOString().split('T')[0];

    // 今日预约统计
    const [appointmentStats] = await pool.query(`
      SELECT
        COUNT(*) as total_appointments,
        SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pending_appointments,
        SUM(CASE WHEN status = 'confirmed' THEN 1 ELSE 0 END) as confirmed_appointments,
        SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed_appointments,
        SUM(CASE WHEN status = 'completed' THEN actual_price ELSE 0 END) as total_revenue
      FROM appointments
      WHERE tenant_id = ?
      AND appointment_date = ?
    `, [id, today]);

    // 今日排队统计
    const [queueStats] = await pool.query(`
      SELECT
        COUNT(*) as total_queues,
        SUM(CASE WHEN status = 'waiting' THEN 1 ELSE 0 END) as waiting_queues,
        SUM(CASE WHEN status = 'serving' THEN 1 ELSE 0 END) as serving_queues,
        AVG(CASE WHEN wait_time > 0 THEN wait_time ELSE NULL END) as avg_wait_time
      FROM queues
      WHERE tenant_id = ?
      AND queue_date = ?
    `, [id, today]);

    // 客户统计
    const [customerStats] = await pool.query(`
      SELECT COUNT(DISTINCT customer_id) as total_customers
      FROM appointments
      WHERE tenant_id = ?
    `, [id]);

    // 员工统计
    const [employeeStats] = await pool.query(`
      SELECT
        COUNT(*) as total_employees,
        SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) as active_employees
      FROM employees
      WHERE tenant_id = ?
    `, [id]);

    res.json({
      success: true,
      data: {
        today: {
          ...appointmentStats[0],
          ...queueStats[0]
        },
        overall: {
          ...customerStats[0],
          ...employeeStats[0]
        }
      }
    });
  } catch (error) {
    console.error('获取租户统计错误:', error);
    res.status(500).json({ success: false, message: '获取统计数据失败' });
  }
};

// 获取平台统计（超级管理员）
exports.getPlatformStats = async (req, res) => {
  try {
    // 租户统计
    const [tenantStats] = await pool.query(`
      SELECT
        COUNT(*) as total_tenants,
        SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) as active_tenants,
        SUM(CASE WHEN status = 'trial' THEN 1 ELSE 0 END) as trial_tenants,
        SUM(CASE WHEN status = 'expired' THEN 1 ELSE 0 END) as expired_tenants,
        SUM(CASE WHEN status = 'suspended' THEN 1 ELSE 0 END) as suspended_tenants
      FROM tenants
    `);

    // 收入统计
    const [revenueStats] = await pool.query(`
      SELECT
        COUNT(*) as total_subscriptions,
        SUM(CASE WHEN status = 'paid' THEN amount ELSE 0 END) as total_revenue,
        SUM(CASE WHEN status = 'paid' AND DATE(paid_at) = CURDATE() THEN amount ELSE 0 END) as today_revenue,
        SUM(CASE WHEN status = 'paid' AND YEAR(paid_at) = YEAR(CURDATE()) AND MONTH(paid_at) = MONTH(CURDATE()) THEN amount ELSE 0 END) as month_revenue
      FROM subscriptions
    `);

    // 即将过期租户
    const [expiringTenants] = await pool.query(`
      SELECT id, name, tenant_code, subscription_end_date
      FROM tenants
      WHERE status = 'active'
      AND subscription_end_date <= DATE_ADD(CURDATE(), INTERVAL 7 DAY)
      ORDER BY subscription_end_date ASC
      LIMIT 10
    `);

    res.json({
      success: true,
      data: {
        tenant_stats: tenantStats[0],
        revenue_stats: revenueStats[0],
        expiring_tenants: expiringTenants
      }
    });
  } catch (error) {
    console.error('获取平台统计错误:', error);
    res.status(500).json({ success: false, message: '获取平台统计失败' });
  }
};
