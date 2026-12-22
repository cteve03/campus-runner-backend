# 与实验四前端的联调说明

## 1. 共用契约

后端没有另定义一套字段和状态，而是直接复用了实验四的领域契约与接口路径：

- 领域契约：`src/domain/contract.js` 与实验四 `miniprogram/utils/domain.js` 内容一致（UMD 包装，后端 Node 也可以 `require`）
- 订单类型：`PARCEL / BUY / DELIVER / OTHER`
- 订单状态：`PENDING / ONGOING / COMPLETED / CANCELLED`
- 角色：`USER / RUNNER`，后端额外预留 `ADMIN` 只用于统计接口
- 响应包：`{ code: 0, message: "ok", data }` / 错误 `{ code, message }`
- 登录、订单、消息、上传接口的路径与实验四 `docs/API.md` 对齐

| 实验四调用 | 实验五实现 |
| --- | --- |
| `POST /api/auth/login` | Express 路由 → auth.service → JWT；演示模式沿用实验四 code |
| `GET /api/auth/me` | 从 JWT `sub` 查库，返回当前 user 与 summary |
| `PATCH /api/auth/role` | 更新 `users.role`，旧 token 下次请求立即生效 |
| `GET/POST /api/orders` | SQLite 查询 / 发布事务 |
| `POST /api/orders/:id/accept` | 事务：订单 + 接单记录 + 通知 |
| `POST /api/orders/:id/complete` | 事务：订单 + 接单记录完成时间 + 通知 |
| `POST /api/orders/:id/cancel` | 发布者 + `PENDING` 才允许 |
| `POST /api/orders/:id/review` | 发布者 + `COMPLETED` + 唯一一次 |
| `GET /api/notifications`、`POST /api/notifications/read` | 站内消息，持久化在 `notifications` |
| `POST /api/uploads` | 字段名 `file`、5MB、魔数格式校验、随机文件名 |
| H5 的 `/shared/domain.js` | 后端直接托管共用契约文件 |

## 2. 与实验四 Mock API 的差异

| 差异 | 实验四 Mock API | 实验五后端 | 对前端的影响 |
| --- | --- | --- | --- |
| 数据存储 | 进程内 JSON 文件 | SQLite 文件 + WAL | 无需改前端；重启后数据保留 |
| token | 进程内随机字符串，重启遗失 | JWT，HMAC-SHA256，2 小时过期 | 无需改前端；401 时实验四的请求封装会自动重新登录并重放 |
| token 中的角色 | 无 token 角色概念 | JWT 只放 `sub`，角色从数据库读 | 切换身份后旧 token 立即生效 |
| 接单记录 | 只在订单上写 runner | 额外写 `take_records`，订单与记录同事务 | 响应字段不变 |
| 联系方式 | 列表隐藏、详情按参与方显示 | 同样；并增加已进入进行中/终态后非参与方详情 403 | 实验四所有正常路径不受影响；接单大厅仍能打开待接单详情 |
| 管理员统计 | 无 | 新增 `GET /api/admin/stats`，仅 ADMIN | 前端不调用，不影响 |
| 错误码 | 状态冲突 409 | 同样使用 409；角色/参与方 403；参数 400 | 前端错误处理逻辑不变 |
| 演示登录 | 任意 code 回落陈夏新 | 演示模式保持同样回落；生产关闭 | 联调零改动；生产需配微信登录 |
| 图片存储 | 本地文件 | 本地文件 + `uploads` 归属表；外部 URL 拒绝 | 上传、回显路径一致 |
| 进行中取消 | 不支持 | 不支持（按前端状态契约） | 保持前端按钮逻辑一致 |

## 3. 联调方式

本仓库自带 `/web/`（实验四 H5 调试版，只做了文案上的后端地址说明）与共享 `domain.js`，启动后端即可同源联调：

```powershell
npm start
# 浏览器打开 http://127.0.0.1:3000/web/
```

自动化联调脚本 `npm run e2e` 使用 Chromium 打开上面的 H5，走完整链路，截图图 5~图 13。脚本中的账号会话：

- 陈夏新：H5 自动登录（`demo:chen`）
- 林小雨：脚本先调真实 `POST /api/auth/login` 换 token，再写入 H5 的 `localStorage`，模拟小程序已登录用户

这是为了在同一台 H5 上验证“发布者”和“跑腿员”两个账号；不是绕过后端认证。

## 4. 原生小程序接入步骤

1. 启动后端（或部署到 HTTPS 域名）。
2. 修改 `miniprogram/config.js`：
   ```js
   API_BASE: 'https://api.example.com/api',
   FILE_BASE: 'https://api.example.com'
   ```
3. 微信公众平台配置 `request` / `uploadFile` 合法域名。
4. 开发环境如果使用 HTTP 局域网地址，在微信开发者工具中勾选“不校验合法域名、web-view（业务域名）、TLS 版本以及 HTTPS 证书”。
5. 演示模式下的 `wx.login` 临时 code 会被后端回落到陈夏新账号；正式环境要配置 `WX_APPID` / `WX_SECRET` 并关闭 `DEMO_LOGIN`，这样临时 code 才能真正换到 openid。

## 5. 已知联调边界

- 本次后端联调用的是实验四 H5 调试版，没有重复在微信真机上扫码；实验四已对原生小程序做过真机验证，二者共用同一套 `services/` 与 `domain.js`。
- H5 本身只做了实验四的“演示账号登录”交互；后端已实现真实微信登录分支，但需要小程序凭据才能实测。
- 公网 HTTPS、域名备案与微信白名单属于账号配置项，本次没有可用云服务器和微信管理员权限，未实际配置；部署文档给出了完整步骤。
