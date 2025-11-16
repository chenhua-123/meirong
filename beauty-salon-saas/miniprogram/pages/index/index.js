const app = getApp();
const api = require('../../utils/api');
const config = require('../../config');

Page({
  data: {
    banners: [
      '/images/banner1.jpg',
      '/images/banner2.jpg',
      '/images/banner3.jpg'
    ],
    services: [],
    promotions: [],
    merchantInfo: null,
    tenantId: null
  },

  onLoad(options) {
    // 从选项或全局数据获取租户ID
    const tenantId = options.tenantId || app.globalData.tenantId || config.defaultTenantId;
    this.setData({ tenantId });
    app.setTenant(tenantId);

    this.loadData();
  },

  onShow() {
    // 检查登录状态
    if (!app.checkLogin()) {
      this.login();
    }
  },

  // 自动登录
  async login() {
    try {
      await app.login();
    } catch (error) {
      console.error('自动登录失败:', error);
    }
  },

  // 加载数据
  async loadData() {
    wx.showLoading({ title: '加载中...' });

    try {
      // 加载热门服务
      await this.loadServices();

      // 加载商家信息
      await this.loadMerchantInfo();
    } catch (error) {
      console.error('加载数据失败:', error);
    } finally {
      wx.hideLoading();
    }
  },

  // 加载服务列表
  async loadServices() {
    try {
      const res = await api.get('/services', {
        tenant_id: this.data.tenantId,
        status: 'active',
        limit: 6
      });

      if (res.data.success) {
        this.setData({
          services: res.data.data.services.map(service => ({
            ...service,
            image_urls: service.image_urls ? JSON.parse(service.image_urls) : []
          }))
        });
      }
    } catch (error) {
      console.error('加载服务失败:', error);
    }
  },

  // 加载商家信息
  async loadMerchantInfo() {
    try {
      const res = await api.get(`/tenants/${this.data.tenantId}`);

      if (res.data.success) {
        this.setData({
          merchantInfo: res.data.data
        });
      }
    } catch (error) {
      console.error('加载商家信息失败:', error);
    }
  },

  // 跳转到预约页面
  goBooking() {
    wx.navigateTo({
      url: '/pages/booking/booking'
    });
  },

  // 跳转到排队页面
  goQueue() {
    wx.switchTab({
      url: '/pages/queue/queue'
    });
  },

  // 跳转到我的预约
  goMyAppointments() {
    if (!app.checkLogin()) {
      wx.navigateTo({
        url: '/pages/login/login'
      });
      return;
    }
    wx.navigateTo({
      url: '/pages/my-appointments/my-appointments'
    });
  },

  // 跳转到服务列表
  goServices() {
    wx.switchTab({
      url: '/pages/services/services'
    });
  },

  // 跳转到服务详情
  goServiceDetail(e) {
    const { id } = e.currentTarget.dataset;
    wx.navigateTo({
      url: `/pages/service-detail/service-detail?id=${id}`
    });
  },

  // 拨打电话
  callPhone() {
    if (this.data.merchantInfo && this.data.merchantInfo.contact_phone) {
      wx.makePhoneCall({
        phoneNumber: this.data.merchantInfo.contact_phone
      });
    }
  },

  // 下拉刷新
  onPullDownRefresh() {
    this.loadData().then(() => {
      wx.stopPullDownRefresh();
    });
  }
});
