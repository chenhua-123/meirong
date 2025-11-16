const config = require('./config');
const api = require('./utils/api');

App({
  globalData: {
    userInfo: null,
    token: null,
    tenantId: null,
    tenantInfo: null
  },

  onLaunch() {
    // 获取本地存储的token
    const token = wx.getStorageSync('token');
    if (token) {
      this.globalData.token = token;
      this.getUserInfo();
    }

    // 获取租户信息
    const tenantId = wx.getStorageSync('tenantId');
    if (tenantId) {
      this.globalData.tenantId = tenantId;
    }
  },

  // 微信登录
  async login() {
    try {
      // 获取微信登录code
      const { code } = await wx.login();

      // 调用后端登录接口
      const res = await api.post('/auth/wechat/login', {
        code,
        tenantCode: this.globalData.tenantCode
      });

      if (res.data.success) {
        const { token, user } = res.data.data;
        this.globalData.token = token;
        this.globalData.userInfo = user;

        // 保存到本地存储
        wx.setStorageSync('token', token);
        wx.setStorageSync('userInfo', user);

        return user;
      } else {
        throw new Error(res.data.message);
      }
    } catch (error) {
      console.error('登录失败:', error);
      wx.showToast({
        title: '登录失败',
        icon: 'none'
      });
      throw error;
    }
  },

  // 获取用户信息
  async getUserInfo() {
    try {
      const res = await api.get('/auth/me');
      if (res.data.success) {
        this.globalData.userInfo = res.data.data;
        wx.setStorageSync('userInfo', res.data.data);
        return res.data.data;
      }
    } catch (error) {
      console.error('获取用户信息失败:', error);
      // token可能过期，清除本地存储
      this.logout();
    }
  },

  // 登出
  logout() {
    this.globalData.token = null;
    this.globalData.userInfo = null;
    wx.removeStorageSync('token');
    wx.removeStorageSync('userInfo');
  },

  // 检查登录状态
  checkLogin() {
    return !!this.globalData.token;
  },

  // 设置租户
  setTenant(tenantId) {
    this.globalData.tenantId = tenantId;
    wx.setStorageSync('tenantId', tenantId);
  }
});
