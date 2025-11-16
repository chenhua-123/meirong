const AlipaySdk = require('alipay-sdk').default;

class AlipayService {
  constructor() {
    this.alipay = new AlipaySdk({
      appId: process.env.ALIPAY_APP_ID,
      privateKey: process.env.ALIPAY_PRIVATE_KEY,
      alipayPublicKey: process.env.ALIPAY_PUBLIC_KEY,
      gateway: 'https://openapi.alipay.com/gateway.do',
      charset: 'utf-8',
      version: '1.0',
      signType: 'RSA2'
    });
  }

  // 创建支付订单
  async createOrder(outTradeNo, totalAmount, subject, buyerId) {
    try {
      const result = await this.alipay.exec('alipay.trade.create', {
        notifyUrl: process.env.ALIPAY_NOTIFY_URL,
        bizContent: {
          out_trade_no: outTradeNo,
          total_amount: totalAmount.toFixed(2),
          subject: subject,
          buyer_id: buyerId,
          product_code: 'JSAPI_PAY'
        }
      });

      return result;
    } catch (error) {
      console.error('创建支付宝订单错误:', error);
      throw error;
    }
  }

  // 查询订单
  async queryOrder(outTradeNo) {
    try {
      const result = await this.alipay.exec('alipay.trade.query', {
        bizContent: {
          out_trade_no: outTradeNo
        }
      });

      return result;
    } catch (error) {
      console.error('查询支付宝订单错误:', error);
      throw error;
    }
  }

  // 退款
  async refund(outTradeNo, refundAmount, refundReason) {
    try {
      const result = await this.alipay.exec('alipay.trade.refund', {
        bizContent: {
          out_trade_no: outTradeNo,
          refund_amount: refundAmount.toFixed(2),
          refund_reason: refundReason
        }
      });

      return result;
    } catch (error) {
      console.error('支付宝退款错误:', error);
      throw error;
    }
  }

  // 验证回调签名
  checkNotifySign(postData) {
    try {
      return this.alipay.checkNotifySign(postData);
    } catch (error) {
      console.error('支付宝签名验证错误:', error);
      return false;
    }
  }
}

module.exports = new AlipayService();
