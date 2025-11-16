# 美容护肤小程序SaaS系统

## 项目简介

这是一个完整的美容护肤行业SaaS系统，支持多商家入驻，按月订阅收费模式。系统包含：

- 微信小程序客户端（客户预约、排队、支付）
- 商家管理后台（订单管理、员工管理、数据统计）
- 超级管理员后台（租户管理、订阅管理、财务管理）
- 完整的支付系统（微信支付、支付宝支付）
- SaaS订阅管理（自动扣费、到期停用）

## 核心功能

### 1. 客户端功能（微信小程序）
- 用户登录/注册
- 浏览服务项目
- 在线预约服务
- 现场排队取号
- 查看预约记录
- 在线支付
- 评价服务

### 2. 商家管理功能
- 服务项目管理
- 员工管理
- 预约管理
- 排队管理
- 订单管理
- 数据统计
- 会员管理
- 优惠券管理

### 3. SaaS平台功能
- 多租户管理
- 订阅计划管理
- 自动计费
- 到期停用
- 财务报表
- 系统监控

## 技术栈

### 后端
- Node.js + Express
- MySQL 8.0
- Redis
- JWT认证
- 微信支付SDK
- 支付宝SDK

### 前端
- 微信小程序
- 原生WXML/WXSS/JS

### 部署
- Docker + Docker Compose
- Nginx反向代理
- 腾讯云服务器
- 腾讯云COS（对象存储）

## 项目结构

```
beauty-salon-saas/
├── backend/                 # 后端API服务
│   ├── src/
│   │   ├── config/         # 配置文件
│   │   ├── controllers/    # 控制器
│   │   ├── middleware/     # 中间件
│   │   ├── routes/         # 路由
│   │   ├── services/       # 业务逻辑
│   │   ├── utils/          # 工具类
│   │   └── index.js        # 入口文件
│   ├── package.json
│   ├── Dockerfile
│   └── .env.example
├── miniprogram/            # 微信小程序
│   ├── pages/              # 页面
│   ├── utils/              # 工具类
│   ├── images/             # 图片资源
│   ├── app.js
│   ├── app.json
│   └── config.js
├── admin-panel/            # 商家管理后台
├── super-admin/            # 超级管理员后台
├── deploy/                 # 部署配置
│   ├── docker-compose.yml
│   ├── nginx/
│   └── .env.example
└── docs/                   # 文档
```

## 快速开始

### 1. 环境要求

- Node.js >= 18
- MySQL >= 8.0
- Redis >= 6.0
- Docker & Docker Compose（生产环境）

### 2. 本地开发

#### 后端服务

```bash
# 进入后端目录
cd backend

# 安装依赖
npm install

# 复制环境变量文件
cp .env.example .env

# 编辑.env文件，配置数据库等信息
vim .env

# 初始化数据库
npm run init-db

# 启动开发服务器
npm run dev
```

#### 微信小程序

```bash
# 1. 使用微信开发者工具打开miniprogram目录
# 2. 修改config.js中的apiBaseUrl为后端服务地址
# 3. 配置小程序AppID
# 4. 编译运行
```

### 3. 生产部署（腾讯云）

#### 准备工作

1. 购买腾讯云服务器（推荐2核4G以上）
2. 购买域名并备案
3. 申请SSL证书
4. 配置微信小程序
5. 配置微信支付商户号

#### 部署步骤

```bash
# 1. 登录服务器
ssh root@your-server-ip

# 2. 安装Docker和Docker Compose
curl -fsSL https://get.docker.com | bash
curl -L "https://github.com/docker/compose/releases/latest/download/docker-compose-$(uname -s)-$(uname -m)" -o /usr/local/bin/docker-compose
chmod +x /usr/local/bin/docker-compose

# 3. 克隆项目（或上传代码）
git clone your-repo-url
cd beauty-salon-saas

# 4. 配置环境变量
cd deploy
cp .env.example .env
vim .env  # 填写实际配置

# 5. 配置SSL证书
mkdir -p nginx/ssl
# 上传证书文件到nginx/ssl目录

# 6. 配置微信支付证书
mkdir -p certs
# 上传微信支付证书到certs目录

# 7. 启动服务
docker-compose up -d

# 8. 查看日志
docker-compose logs -f

# 9. 初始化数据库（首次部署）
docker-compose exec backend npm run init-db
```

#### 域名配置

1. 将域名解析到服务器IP
2. 修改`deploy/nginx/nginx.conf`中的`server_name`
3. 重启Nginx：`docker-compose restart nginx`

## 数据库设计

### 核心表

- **tenants** - 商家租户表（SaaS核心）
- **subscriptions** - 订阅账单表
- **users** - 用户表（多角色）
- **employees** - 员工表
- **services** - 服务项目表
- **appointments** - 预约表
- **queues** - 排队表
- **payments** - 支付记录表
- **member_cards** - 会员卡表
- **coupons** - 优惠券表

详细设计见：`backend/src/scripts/initDatabase.js`

## API接口文档

### 认证接口

#### 微信登录
```
POST /api/auth/wechat/login
Body: { code, userInfo, tenantCode }
Response: { token, user }
```

#### 管理员登录
```
POST /api/auth/admin/login
Body: { phone, password }
Response: { token, user }
```

### 预约接口

#### 创建预约
```
POST /api/appointments
Headers: Authorization: Bearer {token}
Body: { tenant_id, service_id, employee_id, appointment_date, start_time }
```

#### 获取预约列表
```
GET /api/appointments?tenant_id=1&customer_id=1
Headers: Authorization: Bearer {token}
```

### 支付接口

#### 创建支付订单
```
POST /api/payments/appointment
Headers: Authorization: Bearer {token}
Body: { appointment_id, payment_method }
```

更多接口见后端代码中的路由定义。

## SaaS订阅管理

### 订阅流程

1. 商家注册 -> 获得7天试用期
2. 试用期内可正常使用所有功能
3. 试用期结束前需要付费订阅
4. 支持月付、季付、年付（有折扣）
5. 订阅到期未续费 -> 自动停用
6. 欠费商家无法登录系统

### 计费规则

- 月费：299元/月
- 季付：299 * 3 * 0.95 = 852.15元
- 年付：299 * 12 * 0.9 = 3,226.80元

### 自动化管理

系统每天凌晨1点自动检查所有租户订阅状态：

```javascript
// 定时任务
schedule.scheduleJob('0 1 * * *', async () => {
  await subscriptionService.checkAllSubscriptions();
});
```

- 试用期到期 -> 状态改为`expired`
- 订阅期到期 -> 状态改为`expired`
- 有未支付续费订单 -> 保持`expired`
- 支付成功 -> 状态改为`active`

## 微信支付配置

### 1. 申请微信支付

1. 注册微信商户号
2. 配置支付参数
3. 下载API证书

### 2. 配置环境变量

```env
WECHAT_PAY_MCH_ID=你的商户号
WECHAT_PAY_SERIAL_NO=证书序列号
WECHAT_PAY_PRIVATE_KEY_PATH=./certs/apiclient_key.pem
WECHAT_PAY_API_V3_KEY=API v3密钥
WECHAT_PAY_NOTIFY_URL=https://your-domain.com/api/payments/wechat/notify
```

### 3. 上传证书

将微信支付证书放到`backend/certs/`目录。

## 安全性

### 1. 数据隔离

- 每个租户的数据完全隔离
- 使用`tenant_id`字段区分
- 中间件自动添加租户过滤

### 2. 认证授权

- JWT令牌认证
- 角色权限控制（customer, merchant_admin, merchant_staff, super_admin）
- 订阅状态验证

### 3. 支付安全

- 微信支付签名验证
- 回调数据加密
- 防重放攻击

## 监控与维护

### 日志管理

```bash
# 查看后端日志
docker-compose logs -f backend

# 查看Nginx日志
docker-compose logs -f nginx

# 查看数据库日志
docker-compose logs -f mysql
```

### 数据备份

```bash
# 备份数据库
docker-compose exec mysql mysqldump -u root -p beauty_salon_saas > backup_$(date +%Y%m%d).sql

# 恢复数据库
docker-compose exec -T mysql mysql -u root -p beauty_salon_saas < backup_20240101.sql
```

### 性能优化

1. 使用Redis缓存热点数据
2. 数据库索引优化
3. Nginx静态资源缓存
4. CDN加速（腾讯云COS）

## 常见问题

### Q1: 如何添加新商家？

A: 有两种方式：
1. 商家自主注册：`POST /api/tenants/register`
2. 超级管理员后台添加

### Q2: 如何停用欠费商家？

A: 系统自动处理，也可以手动操作：
```bash
# 超级管理员接口
POST /api/tenants/{id}/suspend
Body: { reason: "订阅过期" }
```

### Q3: 如何恢复被停用的商家？

A: 商家支付订阅费用后自动恢复，或管理员手动恢复：
```bash
POST /api/tenants/{id}/resume
```

### Q4: 如何修改订阅价格？

A: 修改环境变量`MONTHLY_SUBSCRIPTION_FEE`，重启服务。

### Q5: 支持哪些支付方式？

A:
- 微信支付（小程序支付）
- 支付宝支付
- 余额支付
- 现金支付（线下）

## 开发计划

- [ ] 商家管理后台（Web版）
- [ ] 超级管理员后台（Web版）
- [ ] 营销工具（拼团、砍价）
- [ ] 数据报表（营收、客流）
- [ ] 短信通知
- [ ] 企业微信集成
- [ ] 小程序直播
- [ ] AI智能推荐

## 联系方式

- 技术支持：support@example.com
- 商务合作：business@example.com

## 许可证

本项目采用私有许可证，未经授权不得用于商业用途。

---

© 2024 美容护肤SaaS系统. All Rights Reserved.
