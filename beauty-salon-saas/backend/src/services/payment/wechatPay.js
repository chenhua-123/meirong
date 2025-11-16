const Payment = require('wechatpay-node-v3');
const fs = require('fs');

class WeChatPayService {
  constructor() {
    this.payment = new Payment({
      appid: process.env.WECHAT_APP_ID,
      mchid: process.env.WECHAT_PAY_MCH_ID,
      serial_no: process.env.WECHAT_PAY_SERIAL_NO,
      privateKey: fs.readFileSync(process.env.WECHAT_PAY_PRIVATE_KEY_PATH),
      key: process.env.WECHAT_PAY_API_V3_KEY
    });
  }

  // 创建预约支付订单
  async createAppointmentOrder(appointmentId, openid, amount, description) {
    try {
      const params = {
        description: description || '美容服务',
        out_trade_no: `APT${appointmentId}_${Date.now()}`,
        notify_url: process.env.WECHAT_PAY_NOTIFY_URL,
        amount: {
          total: Math.round(amount * 100), // 转换为分
          currency: 'CNY'
        },
        payer: {
          openid: openid
        }
      };

      const result = await this.payment.transactions_jsapi(params);
      return result;
    } catch (error) {
      console.error('创建微信支付订单错误:', error);
      throw error;
    }
  }

  // 创建订阅支付订单
  async createSubscriptionOrder(subscriptionId, openid, amount) {
    try {
      const params = {
        description: 'SaaS系统订阅费用',
        out_trade_no: `SUB${subscriptionId}_${Date.now()}`,
        notify_url: process.env.WECHAT_PAY_NOTIFY_URL,
        amount: {
          total: Math.round(amount * 100),
          currency: 'CNY'
        },
        payer: {
          openid: openid
        }
      };

      const result = await this.payment.transactions_jsapi(params);
      return result;
    } catch (error) {
      console.error('创建订阅支付订单错误:', error);
      throw error;
    }
  }

  // 查询订单
  async queryOrder(outTradeNo) {
    try {
      const result = await this.payment.query({
        out_trade_no: outTradeNo
      });
      return result;
    } catch (error) {
      console.error('查询订单错误:', error);
      throw error;
    }
  }

  // 申请退款
  async refund(outTradeNo, refundNo, totalAmount, refundAmount, reason) {
    try {
      const params = {
        out_trade_no: outTradeNo,
        out_refund_no: refundNo,
        reason: reason || '用户申请退款',
        amount: {
          refund: Math.round(refundAmount * 100),
          total: Math.round(totalAmount * 100),
          currency: 'CNY'
        }
      };

      const result = await this.payment.refunds(params);
      return result;
    } catch (error) {
      console.error('退款错误:', error);
      throw error;
    }
  }

  // 验证回调签名
  verifySignature(headers, body) {
    try {
      return this.payment.verifySign({
        headers: headers,
        body: body
      });
    } catch (error) {
      console.error('签名验证错误:', error);
      return false;
    }
  }

  // 解密回调数据
  decryptData(ciphertext, associatedData, nonce) {
    try {
      return this.payment.decipher_gcm(
        ciphertext,
        associatedData,
        nonce,
        process.env.WECHAT_PAY_API_V3_KEY
      );
    } catch (error) {
      console.error('数据解密错误:', error);
      throw error;
    }
  }
}

module.exports = new WeChatPayService();
