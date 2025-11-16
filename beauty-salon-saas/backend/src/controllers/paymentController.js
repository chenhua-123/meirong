const pool = require('../config/database');
const wechatPay = require('../services/payment/wechatPay');
const alipay = require('../services/payment/alipay');
const subscriptionService = require('../services/subscriptionService');

// 创建支付订单（预约）
exports.createAppointmentPayment = async (req, res) => {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const { appointment_id, payment_method } = req.body;
    const user_id = req.user.id;

    // 获取预约信息
    const [appointments] = await connection.query(
      'SELECT * FROM appointments WHERE id = ?',
      [appointment_id]
    );

    if (appointments.length === 0) {
      await connection.rollback();
      return res.status(404).json({ success: false, message: '预约不存在' });
    }

    const appointment = appointments[0];

    if (appointment.payment_status === 'paid') {
      await connection.rollback();
      return res.status(400).json({ success: false, message: '该预约已支付' });
    }

    // 创建支付记录
    const [paymentResult] = await connection.query(`
      INSERT INTO payments (tenant_id, user_id, order_type, order_id, payment_method, amount, status)
      VALUES (?, ?, 'appointment', ?, ?, ?, 'pending')
    `, [appointment.tenant_id, user_id, appointment_id, payment_method, appointment.actual_price]);

    const payment_id = paymentResult.insertId;

    let paymentData = null;

    // 根据支付方式创建支付订单
    if (payment_method === 'wechat') {
      const openid = req.user.openid;
      if (!openid) {
        await connection.rollback();
        return res.status(400).json({ success: false, message: '未绑定微信账号' });
      }

      paymentData = await wechatPay.createAppointmentOrder(
        appointment_id,
        openid,
        appointment.actual_price,
        '美容服务'
      );
    } else if (payment_method === 'alipay') {
      // TODO: 实现支付宝支付
    } else if (payment_method === 'balance') {
      // 余额支付
      const [users] = await connection.query(
        'SELECT balance FROM users WHERE id = ?',
        [user_id]
      );

      if (users[0].balance < appointment.actual_price) {
        await connection.rollback();
        return res.status(400).json({ success: false, message: '余额不足' });
      }

      // 扣除余额
      await connection.query(
        'UPDATE users SET balance = balance - ? WHERE id = ?',
        [appointment.actual_price, user_id]
      );

      // 更新支付状态
      await connection.query(
        'UPDATE payments SET status = "success", paid_at = NOW() WHERE id = ?',
        [payment_id]
      );

      // 更新预约支付状态
      await connection.query(
        'UPDATE appointments SET payment_status = "paid", payment_method = "balance" WHERE id = ?',
        [appointment_id]
      );

      await connection.commit();

      return res.json({
        success: true,
        message: '支付成功',
        data: {
          payment_id,
          payment_method: 'balance'
        }
      });
    }

    await connection.commit();

    res.json({
      success: true,
      data: {
        payment_id,
        payment_data: paymentData
      }
    });
  } catch (error) {
    await connection.rollback();
    console.error('创建支付订单错误:', error);
    res.status(500).json({ success: false, message: '创建支付订单失败' });
  } finally {
    connection.release();
  }
};

// 创建订阅支付订单
exports.createSubscriptionPayment = async (req, res) => {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const { tenant_id, plan_type, payment_method } = req.body;
    const user_id = req.user.id;

    // 计算金额
    const amount = parseFloat(process.env.MONTHLY_SUBSCRIPTION_FEE || 299);
    let actualAmount = amount;

    if (plan_type === 'quarterly') {
      actualAmount = amount * 3 * 0.95; // 95折
    } else if (plan_type === 'yearly') {
      actualAmount = amount * 12 * 0.9; // 9折
    }

    // 创建订阅账单
    const subscription = await subscriptionService.createSubscription(
      tenant_id,
      plan_type,
      actualAmount
    );

    // 创建支付记录
    const [paymentResult] = await connection.query(`
      INSERT INTO payments (tenant_id, user_id, order_type, order_id, payment_method, amount, status)
      VALUES (?, ?, 'subscription', ?, ?, ?, 'pending')
    `, [tenant_id, user_id, subscription.subscriptionId, payment_method, actualAmount]);

    const payment_id = paymentResult.insertId;

    let paymentData = null;

    // 创建支付订单
    if (payment_method === 'wechat') {
      const openid = req.user.openid;
      if (!openid) {
        await connection.rollback();
        return res.status(400).json({ success: false, message: '未绑定微信账号' });
      }

      paymentData = await wechatPay.createSubscriptionOrder(
        subscription.subscriptionId,
        openid,
        actualAmount
      );
    }

    await connection.commit();

    res.json({
      success: true,
      data: {
        payment_id,
        subscription_id: subscription.subscriptionId,
        payment_data: paymentData
      }
    });
  } catch (error) {
    await connection.rollback();
    console.error('创建订阅支付错误:', error);
    res.status(500).json({ success: false, message: '创建订阅支付失败' });
  } finally {
    connection.release();
  }
};

// 微信支付回调
exports.wechatPayNotify = async (req, res) => {
  const connection = await pool.getConnection();
  try {
    // 验证签名
    const isValid = wechatPay.verifySignature(req.headers, req.body);
    if (!isValid) {
      return res.status(400).json({ code: 'FAIL', message: '签名验证失败' });
    }

    // 解密数据
    const { resource } = req.body;
    const decryptedData = wechatPay.decryptData(
      resource.ciphertext,
      resource.associated_data,
      resource.nonce
    );

    const paymentData = JSON.parse(decryptedData);
    const outTradeNo = paymentData.out_trade_no;
    const transactionId = paymentData.transaction_id;
    const tradeState = paymentData.trade_state;

    if (tradeState === 'SUCCESS') {
      await connection.beginTransaction();

      // 更新支付记录
      const [payments] = await connection.query(`
        UPDATE payments
        SET status = 'success', transaction_id = ?, paid_at = NOW(), callback_data = ?
        WHERE id IN (
          SELECT id FROM (
            SELECT id FROM payments
            WHERE transaction_id IS NULL
            AND (
              (order_type = 'appointment' AND CONCAT('APT', order_id, '_') = SUBSTRING(?, 1, LOCATE('_', ?)))
              OR (order_type = 'subscription' AND CONCAT('SUB', order_id, '_') = SUBSTRING(?, 1, LOCATE('_', ?)))
            )
            LIMIT 1
          ) as tmp
        )
      `, [transactionId, JSON.stringify(paymentData), outTradeNo, outTradeNo, outTradeNo, outTradeNo]);

      if (payments.affectedRows > 0) {
        // 获取支付记录
        const [paymentRecords] = await connection.query(
          'SELECT * FROM payments WHERE transaction_id = ?',
          [transactionId]
        );

        const payment = paymentRecords[0];

        if (payment.order_type === 'appointment') {
          // 更新预约支付状态
          await connection.query(
            'UPDATE appointments SET payment_status = "paid", payment_method = "wechat" WHERE id = ?',
            [payment.order_id]
          );
        } else if (payment.order_type === 'subscription') {
          // 处理订阅支付
          await subscriptionService.handleSubscriptionPayment(
            payment.order_id,
            payment.id
          );
        }
      }

      await connection.commit();
    }

    res.json({ code: 'SUCCESS', message: '成功' });
  } catch (error) {
    await connection.rollback();
    console.error('微信支付回调错误:', error);
    res.status(500).json({ code: 'FAIL', message: '处理失败' });
  } finally {
    connection.release();
  }
};

// 支付宝支付回调
exports.alipayNotify = async (req, res) => {
  const connection = await pool.getConnection();
  try {
    // 验证签名
    const isValid = alipay.checkNotifySign(req.body);
    if (!isValid) {
      return res.send('fail');
    }

    const { out_trade_no, trade_no, trade_status } = req.body;

    if (trade_status === 'TRADE_SUCCESS') {
      await connection.beginTransaction();

      // 类似微信支付的处理逻辑
      // TODO: 实现支付宝支付处理

      await connection.commit();
    }

    res.send('success');
  } catch (error) {
    await connection.rollback();
    console.error('支付宝回调错误:', error);
    res.send('fail');
  } finally {
    connection.release();
  }
};

// 查询支付状态
exports.queryPaymentStatus = async (req, res) => {
  try {
    const { payment_id } = req.params;

    const [payments] = await pool.query(
      'SELECT * FROM payments WHERE id = ?',
      [payment_id]
    );

    if (payments.length === 0) {
      return res.status(404).json({ success: false, message: '支付记录不存在' });
    }

    res.json({
      success: true,
      data: payments[0]
    });
  } catch (error) {
    console.error('查询支付状态错误:', error);
    res.status(500).json({ success: false, message: '查询支付状态失败' });
  }
};

// 申请退款
exports.refund = async (req, res) => {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const { payment_id, reason } = req.body;

    const [payments] = await connection.query(
      'SELECT * FROM payments WHERE id = ? AND status = "success"',
      [payment_id]
    );

    if (payments.length === 0) {
      await connection.rollback();
      return res.status(404).json({ success: false, message: '支付记录不存在或不可退款' });
    }

    const payment = payments[0];

    let refundResult;
    const refundNo = `REF${payment_id}_${Date.now()}`;

    if (payment.payment_method === 'wechat') {
      refundResult = await wechatPay.refund(
        payment.transaction_id,
        refundNo,
        payment.amount,
        payment.amount,
        reason
      );
    } else if (payment.payment_method === 'alipay') {
      refundResult = await alipay.refund(
        payment.transaction_id,
        payment.amount,
        reason
      );
    } else if (payment.payment_method === 'balance') {
      // 余额退款，直接退回余额
      await connection.query(
        'UPDATE users SET balance = balance + ? WHERE id = ?',
        [payment.amount, payment.user_id]
      );
    }

    // 更新支付状态
    await connection.query(`
      UPDATE payments
      SET status = 'refunded', refunded_at = NOW(), refund_amount = ?
      WHERE id = ?
    `, [payment.amount, payment_id]);

    // 更新订单状态
    if (payment.order_type === 'appointment') {
      await connection.query(
        'UPDATE appointments SET payment_status = "refunded" WHERE id = ?',
        [payment.order_id]
      );
    }

    await connection.commit();

    res.json({
      success: true,
      message: '退款成功'
    });
  } catch (error) {
    await connection.rollback();
    console.error('退款错误:', error);
    res.status(500).json({ success: false, message: '退款失败' });
  } finally {
    connection.release();
  }
};
