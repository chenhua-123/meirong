const mysql = require('mysql2/promise');
require('dotenv').config();

const createDatabase = async () => {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: process.env.DB_PORT,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD
  });

  try {
    await connection.query(`CREATE DATABASE IF NOT EXISTS ${process.env.DB_NAME} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
    console.log('数据库创建成功');
    await connection.end();
  } catch (error) {
    console.error('数据库创建失败:', error);
    throw error;
  }
};

const createTables = async () => {
  const pool = require('../config/database');

  const tables = `
    -- 商家租户表（SaaS核心表）
    CREATE TABLE IF NOT EXISTS tenants (
      id INT PRIMARY KEY AUTO_INCREMENT,
      tenant_code VARCHAR(50) UNIQUE NOT NULL COMMENT '租户唯一编码',
      name VARCHAR(100) NOT NULL COMMENT '商家名称',
      contact_person VARCHAR(50) COMMENT '联系人',
      contact_phone VARCHAR(20) COMMENT '联系电话',
      email VARCHAR(100) COMMENT '邮箱',
      address VARCHAR(255) COMMENT '地址',
      logo_url VARCHAR(255) COMMENT 'Logo地址',
      status ENUM('active', 'suspended', 'expired', 'trial') DEFAULT 'trial' COMMENT '状态',
      subscription_plan VARCHAR(50) DEFAULT 'monthly' COMMENT '订阅计划',
      subscription_start_date DATETIME COMMENT '订阅开始日期',
      subscription_end_date DATETIME COMMENT '订阅结束日期',
      trial_end_date DATETIME COMMENT '试用结束日期',
      settings JSON COMMENT '商家配置',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_tenant_code (tenant_code),
      INDEX idx_status (status),
      INDEX idx_subscription_end (subscription_end_date)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='商家租户表';

    -- 订阅账单表
    CREATE TABLE IF NOT EXISTS subscriptions (
      id INT PRIMARY KEY AUTO_INCREMENT,
      tenant_id INT NOT NULL,
      plan_type VARCHAR(50) NOT NULL COMMENT '套餐类型',
      amount DECIMAL(10, 2) NOT NULL COMMENT '金额',
      period_start DATETIME NOT NULL COMMENT '账期开始',
      period_end DATETIME NOT NULL COMMENT '账期结束',
      status ENUM('pending', 'paid', 'overdue', 'cancelled') DEFAULT 'pending',
      payment_id INT COMMENT '关联支付记录',
      paid_at DATETIME COMMENT '支付时间',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (tenant_id) REFERENCES tenants(id),
      INDEX idx_tenant_status (tenant_id, status),
      INDEX idx_period (period_start, period_end)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='订阅账单表';

    -- 用户表（多角色）
    CREATE TABLE IF NOT EXISTS users (
      id INT PRIMARY KEY AUTO_INCREMENT,
      tenant_id INT COMMENT '所属租户ID（客户为NULL）',
      openid VARCHAR(100) UNIQUE COMMENT '微信openid',
      unionid VARCHAR(100) COMMENT '微信unionid',
      nickname VARCHAR(100) COMMENT '昵称',
      avatar_url VARCHAR(255) COMMENT '头像',
      phone VARCHAR(20) COMMENT '手机号',
      real_name VARCHAR(50) COMMENT '真实姓名',
      gender ENUM('male', 'female', 'unknown') DEFAULT 'unknown',
      birthday DATE COMMENT '生日',
      role ENUM('customer', 'merchant_admin', 'merchant_staff', 'super_admin') DEFAULT 'customer',
      password_hash VARCHAR(255) COMMENT '密码哈希（后台登录用）',
      status ENUM('active', 'blocked') DEFAULT 'active',
      member_level INT DEFAULT 0 COMMENT '会员等级',
      points INT DEFAULT 0 COMMENT '积分',
      balance DECIMAL(10, 2) DEFAULT 0.00 COMMENT '余额',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_openid (openid),
      INDEX idx_phone (phone),
      INDEX idx_tenant_role (tenant_id, role)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='用户表';

    -- 员工表
    CREATE TABLE IF NOT EXISTS employees (
      id INT PRIMARY KEY AUTO_INCREMENT,
      tenant_id INT NOT NULL,
      user_id INT COMMENT '关联用户ID',
      employee_no VARCHAR(50) COMMENT '工号',
      name VARCHAR(50) NOT NULL,
      phone VARCHAR(20),
      avatar_url VARCHAR(255),
      position VARCHAR(50) COMMENT '职位',
      specialty TEXT COMMENT '专长',
      introduction TEXT COMMENT '介绍',
      rating DECIMAL(3, 2) DEFAULT 5.00 COMMENT '评分',
      service_count INT DEFAULT 0 COMMENT '服务次数',
      status ENUM('active', 'inactive', 'on_leave') DEFAULT 'active',
      work_schedule JSON COMMENT '工作时间表',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (tenant_id) REFERENCES tenants(id),
      FOREIGN KEY (user_id) REFERENCES users(id),
      INDEX idx_tenant (tenant_id),
      INDEX idx_status (status)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='员工表';

    -- 服务项目表
    CREATE TABLE IF NOT EXISTS services (
      id INT PRIMARY KEY AUTO_INCREMENT,
      tenant_id INT NOT NULL,
      name VARCHAR(100) NOT NULL COMMENT '服务名称',
      category VARCHAR(50) COMMENT '分类',
      description TEXT COMMENT '描述',
      price DECIMAL(10, 2) NOT NULL COMMENT '价格',
      duration INT NOT NULL COMMENT '时长（分钟）',
      image_urls JSON COMMENT '图片',
      status ENUM('active', 'inactive') DEFAULT 'active',
      sort_order INT DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (tenant_id) REFERENCES tenants(id),
      INDEX idx_tenant_status (tenant_id, status),
      INDEX idx_category (category)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='服务项目表';

    -- 房间/工位表
    CREATE TABLE IF NOT EXISTS rooms (
      id INT PRIMARY KEY AUTO_INCREMENT,
      tenant_id INT NOT NULL,
      name VARCHAR(50) NOT NULL,
      room_type ENUM('single', 'double', 'vip', 'suite') DEFAULT 'single',
      status ENUM('available', 'occupied', 'maintenance') DEFAULT 'available',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (tenant_id) REFERENCES tenants(id),
      INDEX idx_tenant_status (tenant_id, status)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='房间表';

    -- 预约表
    CREATE TABLE IF NOT EXISTS appointments (
      id INT PRIMARY KEY AUTO_INCREMENT,
      tenant_id INT NOT NULL,
      customer_id INT NOT NULL COMMENT '客户ID',
      service_id INT NOT NULL,
      employee_id INT COMMENT '服务员工',
      room_id INT COMMENT '房间',
      appointment_date DATE NOT NULL,
      start_time TIME NOT NULL,
      end_time TIME NOT NULL,
      status ENUM('pending', 'confirmed', 'in_progress', 'completed', 'cancelled', 'no_show') DEFAULT 'pending',
      total_price DECIMAL(10, 2),
      actual_price DECIMAL(10, 2) COMMENT '实际支付',
      payment_status ENUM('unpaid', 'partial', 'paid', 'refunded') DEFAULT 'unpaid',
      payment_method VARCHAR(50),
      customer_note TEXT COMMENT '客户备注',
      merchant_note TEXT COMMENT '商家备注',
      cancelled_reason TEXT,
      cancelled_at DATETIME,
      confirmed_at DATETIME,
      completed_at DATETIME,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (tenant_id) REFERENCES tenants(id),
      FOREIGN KEY (customer_id) REFERENCES users(id),
      FOREIGN KEY (service_id) REFERENCES services(id),
      FOREIGN KEY (employee_id) REFERENCES employees(id),
      FOREIGN KEY (room_id) REFERENCES rooms(id),
      INDEX idx_tenant_date (tenant_id, appointment_date),
      INDEX idx_customer (customer_id),
      INDEX idx_employee (employee_id),
      INDEX idx_status (status)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='预约表';

    -- 排队表
    CREATE TABLE IF NOT EXISTS queues (
      id INT PRIMARY KEY AUTO_INCREMENT,
      tenant_id INT NOT NULL,
      customer_id INT NOT NULL,
      service_id INT,
      queue_number INT NOT NULL COMMENT '排队号',
      queue_date DATE NOT NULL,
      status ENUM('waiting', 'called', 'serving', 'completed', 'cancelled') DEFAULT 'waiting',
      called_at DATETIME,
      serving_at DATETIME,
      completed_at DATETIME,
      employee_id INT,
      room_id INT,
      wait_time INT COMMENT '等待时间（分钟）',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (tenant_id) REFERENCES tenants(id),
      FOREIGN KEY (customer_id) REFERENCES users(id),
      FOREIGN KEY (service_id) REFERENCES services(id),
      FOREIGN KEY (employee_id) REFERENCES employees(id),
      INDEX idx_tenant_date (tenant_id, queue_date),
      INDEX idx_status (status)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='排队表';

    -- 支付记录表
    CREATE TABLE IF NOT EXISTS payments (
      id INT PRIMARY KEY AUTO_INCREMENT,
      tenant_id INT NOT NULL,
      user_id INT NOT NULL,
      order_type ENUM('appointment', 'subscription', 'recharge', 'product') NOT NULL,
      order_id INT COMMENT '关联订单ID',
      payment_method ENUM('wechat', 'alipay', 'balance', 'cash', 'card') NOT NULL,
      amount DECIMAL(10, 2) NOT NULL,
      transaction_id VARCHAR(100) COMMENT '第三方交易号',
      status ENUM('pending', 'success', 'failed', 'refunded') DEFAULT 'pending',
      paid_at DATETIME,
      refunded_at DATETIME,
      refund_amount DECIMAL(10, 2),
      callback_data JSON,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (tenant_id) REFERENCES tenants(id),
      FOREIGN KEY (user_id) REFERENCES users(id),
      INDEX idx_tenant (tenant_id),
      INDEX idx_user (user_id),
      INDEX idx_transaction (transaction_id),
      INDEX idx_status (status)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='支付记录表';

    -- 会员卡表
    CREATE TABLE IF NOT EXISTS member_cards (
      id INT PRIMARY KEY AUTO_INCREMENT,
      tenant_id INT NOT NULL,
      name VARCHAR(100) NOT NULL,
      card_type ENUM('time', 'count', 'amount') NOT NULL COMMENT '类型：次卡、时间卡、储值卡',
      price DECIMAL(10, 2) NOT NULL,
      discount_rate DECIMAL(3, 2) DEFAULT 1.00 COMMENT '折扣率',
      validity_days INT COMMENT '有效期（天）',
      service_times INT COMMENT '服务次数',
      gift_amount DECIMAL(10, 2) COMMENT '赠送金额',
      description TEXT,
      status ENUM('active', 'inactive') DEFAULT 'active',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (tenant_id) REFERENCES tenants(id),
      INDEX idx_tenant (tenant_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='会员卡表';

    -- 用户会员卡表
    CREATE TABLE IF NOT EXISTS user_member_cards (
      id INT PRIMARY KEY AUTO_INCREMENT,
      user_id INT NOT NULL,
      card_id INT NOT NULL,
      tenant_id INT NOT NULL,
      remaining_times INT COMMENT '剩余次数',
      remaining_amount DECIMAL(10, 2) COMMENT '剩余金额',
      valid_until DATE COMMENT '有效期至',
      status ENUM('active', 'expired', 'used_up') DEFAULT 'active',
      purchased_at DATETIME,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id),
      FOREIGN KEY (card_id) REFERENCES member_cards(id),
      FOREIGN KEY (tenant_id) REFERENCES tenants(id),
      INDEX idx_user (user_id),
      INDEX idx_tenant (tenant_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='用户会员卡表';

    -- 评价表
    CREATE TABLE IF NOT EXISTS reviews (
      id INT PRIMARY KEY AUTO_INCREMENT,
      tenant_id INT NOT NULL,
      appointment_id INT NOT NULL,
      user_id INT NOT NULL,
      employee_id INT,
      rating INT NOT NULL COMMENT '评分1-5',
      content TEXT,
      images JSON,
      reply TEXT COMMENT '商家回复',
      status ENUM('visible', 'hidden') DEFAULT 'visible',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (tenant_id) REFERENCES tenants(id),
      FOREIGN KEY (appointment_id) REFERENCES appointments(id),
      FOREIGN KEY (user_id) REFERENCES users(id),
      FOREIGN KEY (employee_id) REFERENCES employees(id),
      INDEX idx_tenant (tenant_id),
      INDEX idx_employee (employee_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='评价表';

    -- 优惠券表
    CREATE TABLE IF NOT EXISTS coupons (
      id INT PRIMARY KEY AUTO_INCREMENT,
      tenant_id INT NOT NULL,
      name VARCHAR(100) NOT NULL,
      coupon_type ENUM('discount', 'cash', 'gift') NOT NULL,
      discount_rate DECIMAL(3, 2) COMMENT '折扣率',
      discount_amount DECIMAL(10, 2) COMMENT '优惠金额',
      min_amount DECIMAL(10, 2) COMMENT '最低消费',
      total_quantity INT COMMENT '总数量',
      received_quantity INT DEFAULT 0 COMMENT '已领取数量',
      valid_from DATE,
      valid_until DATE,
      status ENUM('active', 'inactive') DEFAULT 'active',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (tenant_id) REFERENCES tenants(id),
      INDEX idx_tenant (tenant_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='优惠券表';

    -- 用户优惠券表
    CREATE TABLE IF NOT EXISTS user_coupons (
      id INT PRIMARY KEY AUTO_INCREMENT,
      user_id INT NOT NULL,
      coupon_id INT NOT NULL,
      status ENUM('unused', 'used', 'expired') DEFAULT 'unused',
      used_at DATETIME,
      order_id INT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id),
      FOREIGN KEY (coupon_id) REFERENCES coupons(id),
      INDEX idx_user_status (user_id, status)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='用户优惠券表';

    -- 系统日志表
    CREATE TABLE IF NOT EXISTS system_logs (
      id INT PRIMARY KEY AUTO_INCREMENT,
      tenant_id INT,
      user_id INT,
      action VARCHAR(100) NOT NULL,
      module VARCHAR(50),
      ip_address VARCHAR(50),
      user_agent TEXT,
      request_data JSON,
      response_data JSON,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_tenant (tenant_id),
      INDEX idx_action (action),
      INDEX idx_created (created_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='系统日志表';
  `;

  const statements = tables.split(';').filter(stmt => stmt.trim());

  try {
    for (const statement of statements) {
      if (statement.trim()) {
        await pool.query(statement);
      }
    }
    console.log('数据表创建成功');
  } catch (error) {
    console.error('数据表创建失败:', error);
    throw error;
  }
};

const initializeData = async () => {
  const pool = require('../config/database');
  const bcrypt = require('bcryptjs');

  try {
    // 创建超级管理员
    const passwordHash = await bcrypt.hash('admin123456', 10);
    await pool.query(`
      INSERT INTO users (nickname, phone, role, password_hash, status)
      VALUES ('超级管理员', '13800138000', 'super_admin', ?, 'active')
      ON DUPLICATE KEY UPDATE phone=phone
    `, [passwordHash]);

    console.log('初始数据创建成功');
    console.log('超级管理员账号: 13800138000');
    console.log('超级管理员密码: admin123456');
  } catch (error) {
    console.error('初始数据创建失败:', error);
  }
};

const init = async () => {
  try {
    await createDatabase();
    await createTables();
    await initializeData();
    console.log('\n数据库初始化完成！');
    process.exit(0);
  } catch (error) {
    console.error('数据库初始化失败:', error);
    process.exit(1);
  }
};

init();
