const axios = require('axios');

class WeChatService {
  constructor() {
    this.appId = process.env.WECHAT_APP_ID;
    this.appSecret = process.env.WECHAT_APP_SECRET;
    this.accessTokenCache = null;
    this.accessTokenExpire = 0;
  }

  // 获取访问令牌
  async getAccessToken() {
    const now = Date.now();
    if (this.accessTokenCache && now < this.accessTokenExpire) {
      return this.accessTokenCache;
    }

    try {
      const response = await axios.get('https://api.weixin.qq.com/cgi-bin/token', {
        params: {
          grant_type: 'client_credential',
          appid: this.appId,
          secret: this.appSecret
        }
      });

      if (response.data.access_token) {
        this.accessTokenCache = response.data.access_token;
        this.accessTokenExpire = now + (response.data.expires_in - 300) * 1000;
        return this.accessTokenCache;
      }

      throw new Error('获取访问令牌失败');
    } catch (error) {
      console.error('微信API错误:', error);
      throw error;
    }
  }

  // 小程序登录
  async login(code) {
    try {
      const response = await axios.get('https://api.weixin.qq.com/sns/jscode2session', {
        params: {
          appid: this.appId,
          secret: this.appSecret,
          js_code: code,
          grant_type: 'authorization_code'
        }
      });

      if (response.data.errcode) {
        throw new Error(response.data.errmsg);
      }

      return {
        openid: response.data.openid,
        session_key: response.data.session_key,
        unionid: response.data.unionid
      };
    } catch (error) {
      console.error('微信登录错误:', error);
      throw error;
    }
  }

  // 发送订阅消息
  async sendSubscribeMessage(openid, templateId, data, page) {
    try {
      const accessToken = await this.getAccessToken();
      const response = await axios.post(
        `https://api.weixin.qq.com/cgi-bin/message/subscribe/send?access_token=${accessToken}`,
        {
          touser: openid,
          template_id: templateId,
          page: page,
          data: data
        }
      );

      return response.data;
    } catch (error) {
      console.error('发送订阅消息错误:', error);
      throw error;
    }
  }

  // 生成小程序码
  async generateQRCode(scene, page) {
    try {
      const accessToken = await this.getAccessToken();
      const response = await axios.post(
        `https://api.weixin.qq.com/wxa/getwxacodeunlimit?access_token=${accessToken}`,
        {
          scene: scene,
          page: page,
          width: 280
        },
        {
          responseType: 'arraybuffer'
        }
      );

      return Buffer.from(response.data);
    } catch (error) {
      console.error('生成小程序码错误:', error);
      throw error;
    }
  }
}

module.exports = new WeChatService();
