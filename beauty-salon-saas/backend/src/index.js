require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const schedule = require('node-schedule');
const subscriptionService = require('./services/subscriptionService');

const app = express();

// 中间件
app.use(helmet());
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// 限流
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15分钟
  max: 100 // 限制100个请求
});
app.use('/api/', limiter);

// 路由
app.use('/api/auth', require('./routes/auth'));
app.use('/api/tenants', require('./routes/tenant'));
app.use('/api/appointments', require('./routes/appointment'));
app.use('/api/queues', require('./routes/queue'));
app.use('/api/payments', require('./routes/payment'));
app.use('/api/services', require('./routes/service'));

// 健康检查
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date() });
});

// 404处理
app.use((req, res) => {
  res.status(404).json({ success: false, message: '接口不存在' });
});

// 错误处理
app.use((err, req, res, next) => {
  console.error('服务器错误:', err);
  res.status(500).json({
    success: false,
    message: process.env.NODE_ENV === 'production' ? '服务器错误' : err.message
  });
});

// 定时任务：每天凌晨1点检查订阅状态
schedule.scheduleJob('0 1 * * *', async () => {
  console.log('开始检查订阅状态...');
  try {
    await subscriptionService.checkAllSubscriptions();
  } catch (error) {
    console.error('检查订阅状态失败:', error);
  }
});

// 启动服务器
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`服务器运行在端口 ${PORT}`);
  console.log(`环境: ${process.env.NODE_ENV || 'development'}`);
});

module.exports = app;
