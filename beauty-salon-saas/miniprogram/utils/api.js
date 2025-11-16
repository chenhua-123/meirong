const config = require('../config');
const app = getApp();

// HTTP请求封装
function request(url, options = {}) {
  return new Promise((resolve, reject) => {
    wx.request({
      url: config.apiBaseUrl + url,
      method: options.method || 'GET',
      data: options.data || {},
      header: {
        'Content-Type': 'application/json',
        'Authorization': app.globalData.token ? `Bearer ${app.globalData.token}` : '',
        ...options.header
      },
      success(res) {
        // 处理认证失败
        if (res.statusCode === 401) {
          app.logout();
          wx.navigateTo({
            url: '/pages/login/login'
          });
          reject(new Error('未登录或登录已过期'));
          return;
        }

        // 处理订阅过期
        if (res.data.code === 'SUBSCRIPTION_EXPIRED' || res.data.code === 'ACCOUNT_SUSPENDED') {
          wx.showModal({
            title: '提示',
            content: res.data.message,
            showCancel: false
          });
          reject(new Error(res.data.message));
          return;
        }

        if (res.statusCode >= 200 && res.statusCode < 300) {
          resolve(res);
        } else {
          reject(res);
        }
      },
      fail(error) {
        wx.showToast({
          title: '网络请求失败',
          icon: 'none'
        });
        reject(error);
      }
    });
  });
}

// GET请求
function get(url, data = {}) {
  return request(url, {
    method: 'GET',
    data
  });
}

// POST请求
function post(url, data = {}) {
  return request(url, {
    method: 'POST',
    data
  });
}

// PUT请求
function put(url, data = {}) {
  return request(url, {
    method: 'PUT',
    data
  });
}

// DELETE请求
function del(url, data = {}) {
  return request(url, {
    method: 'DELETE',
    data
  });
}

// 上传文件
function uploadFile(filePath, formData = {}) {
  return new Promise((resolve, reject) => {
    wx.uploadFile({
      url: config.uploadUrl,
      filePath,
      name: 'file',
      formData,
      header: {
        'Authorization': app.globalData.token ? `Bearer ${app.globalData.token}` : ''
      },
      success(res) {
        if (res.statusCode === 200) {
          resolve(JSON.parse(res.data));
        } else {
          reject(res);
        }
      },
      fail(error) {
        reject(error);
      }
    });
  });
}

module.exports = {
  request,
  get,
  post,
  put,
  del,
  uploadFile
};
