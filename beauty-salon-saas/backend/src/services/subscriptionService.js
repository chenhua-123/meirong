const pool = require('../config/database');
const moment = require('moment');

class SubscriptionService {
  // 检查并更新所有租户的订阅状态
  async checkAllSubscriptions() {
    try {
      const [tenants] = await pool.query(`
        SELECT * FROM tenants
        WHERE status IN ('active', 'trial')
      `);

      for (const tenant of tenants) {
        await this.checkTenantSubscription(tenant.id);
      }

      console.log(`检查了 ${tenants.length} 个租户的订阅状态`);
    } catch (error) {
      console.error('检查订阅状态错误:', error);
    }
  }

  // 检查单个租户订阅状态
  async checkTenantSubscription(tenantId) {
    try {
      const [tenants] = await pool.query(
        'SELECT * FROM tenants WHERE id = ?',
        [tenantId]
      );

      if (tenants.length === 0) {
        return;
      }

      const tenant = tenants[0];
      const now = new Date();
      let newStatus = tenant.status;

      // 检查试用期
      if (tenant.status === 'trial' && tenant.trial_end_date) {
        const trialEnd = new Date(tenant.trial_end_date);
        if (now > trialEnd) {
          newStatus = 'expired';
        }
      }

      // 检查订阅期
      if (tenant.status === 'active' && tenant.subscription_end_date) {
        const subEnd = new Date(tenant.subscription_end_date);
        if (now > subEnd) {
          // 检查是否有未支付的续费订单
          const [pendingSubscriptions] = await pool.query(`
            SELECT * FROM subscriptions
            WHERE tenant_id = ?
            AND status = 'pending'
            AND period_start <= NOW()
            ORDER BY period_start DESC
            LIMIT 1
          `, [tenantId]);

          if (pendingSubscriptions.length > 0) {
            newStatus = 'expired'; // 有未支付订单，设为过期
          }
        }
      }

      // 更新状态
      if (newStatus !== tenant.status) {
        await pool.query(
          'UPDATE tenants SET status = ? WHERE id = ?',
          [newStatus, tenantId]
        );

        console.log(`租户 ${tenant.name} (ID: ${tenantId}) 状态更新为: ${newStatus}`);

        // 发送通知
        await this.sendSubscriptionNotification(tenantId, newStatus);
      }
    } catch (error) {
      console.error(`检查租户 ${tenantId} 订阅状态错误:`, error);
    }
  }

  // 创建订阅账单
  async createSubscription(tenantId, planType = 'monthly', amount) {
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      const [tenant] = await connection.query(
        'SELECT * FROM tenants WHERE id = ?',
        [tenantId]
      );

      if (tenant.length === 0) {
        throw new Error('租户不存在');
      }

      const currentTenant = tenant[0];
      let periodStart, periodEnd;

      // 如果是首次订阅或已过期，从现在开始
      if (!currentTenant.subscription_end_date ||
          new Date(currentTenant.subscription_end_date) < new Date()) {
        periodStart = new Date();
      } else {
        // 续费从当前订阅结束日期开始
        periodStart = new Date(currentTenant.subscription_end_date);
      }

      // 计算结束日期
      if (planType === 'monthly') {
        periodEnd = moment(periodStart).add(1, 'month').toDate();
      } else if (planType === 'quarterly') {
        periodEnd = moment(periodStart).add(3, 'months').toDate();
      } else if (planType === 'yearly') {
        periodEnd = moment(periodStart).add(1, 'year').toDate();
      }

      // 创建订阅记录
      const [result] = await connection.query(`
        INSERT INTO subscriptions (tenant_id, plan_type, amount, period_start, period_end, status)
        VALUES (?, ?, ?, ?, ?, 'pending')
      `, [tenantId, planType, amount, periodStart, periodEnd]);

      await connection.commit();

      return {
        subscriptionId: result.insertId,
        periodStart,
        periodEnd,
        amount
      };
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }

  // 处理订阅支付成功
  async handleSubscriptionPayment(subscriptionId, paymentId) {
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      // 更新订阅状态
      await connection.query(`
        UPDATE subscriptions
        SET status = 'paid', payment_id = ?, paid_at = NOW()
        WHERE id = ?
      `, [paymentId, subscriptionId]);

      // 获取订阅信息
      const [subscription] = await connection.query(
        'SELECT * FROM subscriptions WHERE id = ?',
        [subscriptionId]
      );

      if (subscription.length === 0) {
        throw new Error('订阅不存在');
      }

      const sub = subscription[0];

      // 更新租户订阅状态
      await connection.query(`
        UPDATE tenants
        SET status = 'active',
            subscription_plan = ?,
            subscription_start_date = ?,
            subscription_end_date = ?
        WHERE id = ?
      `, [sub.plan_type, sub.period_start, sub.period_end, sub.tenant_id]);

      await connection.commit();

      console.log(`订阅 ${subscriptionId} 支付成功，租户 ${sub.tenant_id} 已激活`);

      return true;
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }

  // 暂停租户服务
  async suspendTenant(tenantId, reason) {
    try {
      await pool.query(`
        UPDATE tenants
        SET status = 'suspended'
        WHERE id = ?
      `, [tenantId]);

      // 记录日志
      await pool.query(`
        INSERT INTO system_logs (tenant_id, action, module, request_data)
        VALUES (?, 'suspend_tenant', 'subscription', ?)
      `, [tenantId, JSON.stringify({ reason })]);

      console.log(`租户 ${tenantId} 已被暂停: ${reason}`);
    } catch (error) {
      console.error('暂停租户错误:', error);
      throw error;
    }
  }

  // 恢复租户服务
  async resumeTenant(tenantId) {
    try {
      const [tenant] = await pool.query(
        'SELECT * FROM tenants WHERE id = ?',
        [tenantId]
      );

      if (tenant.length === 0) {
        throw new Error('租户不存在');
      }

      const currentTenant = tenant[0];
      const now = new Date();
      let newStatus = 'active';

      // 检查订阅是否过期
      if (currentTenant.subscription_end_date &&
          new Date(currentTenant.subscription_end_date) < now) {
        newStatus = 'expired';
      }

      await pool.query(`
        UPDATE tenants
        SET status = ?
        WHERE id = ?
      `, [newStatus, tenantId]);

      console.log(`租户 ${tenantId} 已恢复为: ${newStatus}`);
    } catch (error) {
      console.error('恢复租户错误:', error);
      throw error;
    }
  }

  // 发送订阅通知
  async sendSubscriptionNotification(tenantId, status) {
    try {
      const [admins] = await pool.query(`
        SELECT u.* FROM users u
        WHERE u.tenant_id = ?
        AND u.role = 'merchant_admin'
        AND u.openid IS NOT NULL
      `, [tenantId]);

      const wechatService = require('../utils/wechat');

      for (const admin of admins) {
        let message = '';
        switch (status) {
          case 'expired':
            message = '您的订阅已过期，请及时续费以继续使用服务';
            break;
          case 'suspended':
            message = '您的账户已被暂停，请联系客服';
            break;
        }

        // 这里应该发送微信订阅消息
        console.log(`通知租户管理员 ${admin.nickname}: ${message}`);
      }
    } catch (error) {
      console.error('发送通知错误:', error);
    }
  }

  // 获取租户订阅统计
  async getTenantSubscriptionStats(tenantId) {
    try {
      const [stats] = await pool.query(`
        SELECT
          COUNT(*) as total_subscriptions,
          SUM(CASE WHEN status = 'paid' THEN amount ELSE 0 END) as total_paid,
          SUM(CASE WHEN status = 'pending' THEN amount ELSE 0 END) as total_pending
        FROM subscriptions
        WHERE tenant_id = ?
      `, [tenantId]);

      return stats[0];
    } catch (error) {
      console.error('获取订阅统计错误:', error);
      throw error;
    }
  }
}

module.exports = new SubscriptionService();
