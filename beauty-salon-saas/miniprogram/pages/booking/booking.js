const app = getApp();
const api = require('../../utils/api');
const util = require('../../utils/util');

Page({
  data: {
    tenantId: null,
    services: [],
    employees: [],
    selectedService: null,
    selectedEmployee: null,
    date: '',
    today: '',
    selectedTime: '',
    note: '',
    showServiceModal: false,
    showTimeModal: false,
    timeSlots: [],
    canSubmit: false
  },

  onLoad() {
    const tenantId = app.globalData.tenantId;
    const today = util.formatDate(new Date());

    this.setData({
      tenantId,
      date: today,
      today
    });

    this.loadServices();
  },

  // 加载服务列表
  async loadServices() {
    try {
      const res = await api.get('/services', {
        tenant_id: this.data.tenantId,
        status: 'active',
        limit: 100
      });

      if (res.data.success) {
        this.setData({
          services: res.data.data.services
        });
      }
    } catch (error) {
      util.showError('加载服务失败');
    }
  },

  // 选择服务
  selectService() {
    this.setData({ showServiceModal: true });
  },

  // 确认选择服务
  onServiceSelect(e) {
    const service = e.currentTarget.dataset.service;
    this.setData({
      selectedService: service,
      showServiceModal: false,
      selectedTime: '',
      timeSlots: []
    });
    this.checkCanSubmit();
    this.loadTimeSlots();
  },

  // 关闭服务选择
  closeServiceModal() {
    this.setData({ showServiceModal: false });
  },

  // 选择员工
  selectEmployee() {
    // TODO: 实现员工选择
    util.showError('功能开发中');
  },

  // 日期改变
  onDateChange(e) {
    this.setData({
      date: e.detail.value,
      selectedTime: '',
      timeSlots: []
    });
    this.loadTimeSlots();
  },

  // 选择时间
  selectTime() {
    if (this.data.timeSlots.length === 0) {
      return;
    }
    this.setData({ showTimeModal: true });
  },

  // 确认选择时间
  onTimeSelect(e) {
    const { time, available } = e.currentTarget.dataset;
    if (!available) return;

    this.setData({
      selectedTime: time,
      showTimeModal: false
    });
    this.checkCanSubmit();
  },

  // 关闭时间选择
  closeTimeModal() {
    this.setData({ showTimeModal: false });
  },

  // 加载可用时间段
  async loadTimeSlots() {
    if (!this.data.selectedService || !this.data.date) {
      return;
    }

    util.showLoading();

    try {
      const res = await api.get('/appointments/available-slots', {
        tenant_id: this.data.tenantId,
        service_id: this.data.selectedService.id,
        employee_id: this.data.selectedEmployee?.id || '',
        date: this.data.date
      });

      if (res.data.success) {
        this.setData({
          timeSlots: res.data.data
        });
      }
    } catch (error) {
      util.showError('加载时间段失败');
    } finally {
      util.hideLoading();
    }
  },

  // 备注输入
  onNoteInput(e) {
    this.setData({
      note: e.detail.value
    });
  },

  // 检查是否可以提交
  checkCanSubmit() {
    const canSubmit = !!(
      this.data.selectedService &&
      this.data.date &&
      this.data.selectedTime
    );
    this.setData({ canSubmit });
  },

  // 提交预约
  async submit() {
    if (!this.data.canSubmit) return;

    if (!app.checkLogin()) {
      wx.navigateTo({
        url: '/pages/login/login'
      });
      return;
    }

    util.showLoading('提交中...');

    try {
      const res = await api.post('/appointments', {
        tenant_id: this.data.tenantId,
        service_id: this.data.selectedService.id,
        employee_id: this.data.selectedEmployee?.id,
        appointment_date: this.data.date,
        start_time: this.data.selectedTime,
        customer_note: this.data.note
      });

      if (res.data.success) {
        util.showSuccess('预约成功');

        setTimeout(() => {
          wx.navigateTo({
            url: `/pages/appointment-detail/appointment-detail?id=${res.data.data.appointment_id}`
          });
        }, 1500);
      } else {
        util.showError(res.data.message);
      }
    } catch (error) {
      util.showError('预约失败');
    } finally {
      util.hideLoading();
    }
  },

  // 阻止冒泡
  stopPropagation() {}
});
