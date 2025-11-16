// 工具函数

// 格式化时间
function formatTime(date) {
  const year = date.getFullYear();
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const hour = date.getHours();
  const minute = date.getMinutes();
  const second = date.getSeconds();

  return `${[year, month, day].map(formatNumber).join('-')} ${[hour, minute, second].map(formatNumber).join(':')}`;
}

function formatNumber(n) {
  n = n.toString();
  return n[1] ? n : `0${n}`;
}

// 格式化日期
function formatDate(date) {
  if (typeof date === 'string') {
    date = new Date(date);
  }
  const year = date.getFullYear();
  const month = date.getMonth() + 1;
  const day = date.getDate();
  return `${year}-${formatNumber(month)}-${formatNumber(day)}`;
}

// 格式化时间（HH:mm）
function formatTimeHM(date) {
  if (typeof date === 'string') {
    date = new Date(date);
  }
  const hour = date.getHours();
  const minute = date.getMinutes();
  return `${formatNumber(hour)}:${formatNumber(minute)}`;
}

// 获取星期
function getWeekDay(date) {
  const weekDays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  return weekDays[date.getDay()];
}

// 计算相对时间
function getRelativeTime(dateStr) {
  const date = new Date(dateStr);
  const now = new Date();
  const diff = now - date;
  const seconds = Math.floor(diff / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);

  if (days > 0) return `${days}天前`;
  if (hours > 0) return `${hours}小时前`;
  if (minutes > 0) return `${minutes}分钟前`;
  return '刚刚';
}

// 价格格式化
function formatPrice(price) {
  return `¥${parseFloat(price).toFixed(2)}`;
}

// 手机号验证
function validatePhone(phone) {
  return /^1[3-9]\d{9}$/.test(phone);
}

// 防抖
function debounce(fn, delay = 500) {
  let timer = null;
  return function(...args) {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      fn.apply(this, args);
    }, delay);
  };
}

// 节流
function throttle(fn, delay = 500) {
  let lastTime = 0;
  return function(...args) {
    const now = Date.now();
    if (now - lastTime >= delay) {
      fn.apply(this, args);
      lastTime = now;
    }
  };
}

// 显示加载中
function showLoading(title = '加载中...') {
  wx.showLoading({
    title,
    mask: true
  });
}

// 隐藏加载中
function hideLoading() {
  wx.hideLoading();
}

// 显示成功提示
function showSuccess(title = '操作成功') {
  wx.showToast({
    title,
    icon: 'success'
  });
}

// 显示失败提示
function showError(title = '操作失败') {
  wx.showToast({
    title,
    icon: 'none'
  });
}

// 确认对话框
function showConfirm(content, title = '提示') {
  return new Promise((resolve) => {
    wx.showModal({
      title,
      content,
      success(res) {
        resolve(res.confirm);
      }
    });
  });
}

module.exports = {
  formatTime,
  formatDate,
  formatTimeHM,
  getWeekDay,
  getRelativeTime,
  formatPrice,
  validatePhone,
  debounce,
  throttle,
  showLoading,
  hideLoading,
  showSuccess,
  showError,
  showConfirm
};
