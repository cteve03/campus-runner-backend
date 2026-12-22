# 橙风跑腿 · 实验五后端 API 文档

- 版本：v1.0.0（对应 Git 标签 `v1.0.0`）
- 基础地址：本地 `http://127.0.0.1:3000`，接口前缀 `/api`
- 数据格式：`Content-Type: application/json; charset=utf-8`；图片上传为 `multipart/form-data`
- 认证方式：`Authorization: Bearer <JWT>`；除健康检查、登录外所有接口都需要
- 与实验四前端的契约：订单类型、状态值、字段名、`{ code, message, data }` 响应包，以及 `accept` / `complete` / `cancel` / `review` 路径保持一致
- 在线联调页：`GET /web/`（复用实验四 H5 调试版，接口由本后端提供）
- 设计说明：指导书示例里的 `take` / `done` 在前端契约中实际叫 `accept` / `complete`，本项目以后者为准；非法状态冲突统一使用 `409 ORDER_STATE_CONFLICT`（指导书示例写 400，前端实验已采用 409，后端按同一口径实现）

## 1. 认证与登录

### 1.1 登录

```http
POST /api/auth/login
Content-Type: application/json

{ "code": "demo:chen" }
```

- `code` 必填，长度 1~512
- 课程演示模式（默认 `DEMO_LOGIN=true`）下支持：

| code | 用户 | 角色 |
| --- | --- | --- |
| `demo:chen` | 陈夏新 `u_chen` | USER |
| `demo:lin` | 林小雨 `u_lin` | USER |
| `demo:wang` | 王浩 `u_wang` | RUNNER |
| `demo:zhao` | 赵敏 `u_zhao` | RUNNER |
| `demo:zhou` | 周子昂 `u_zhou` | RUNNER |
| `demo:admin` | 运营管理员 `u_admin` | ADMIN |

- 演示模式下，没有配置 `WX_APPID/WX_SECRET` 时，其他 code（例如实验四小程序在测试号里的 `wx.login` 临时 code）回落到 `u_chen`，以便前端无缝联调
- 配置了 `WX_APPID/WX_SECRET` 时，真实 code 走微信 `jscode2session`，按 `openid` 创建或查找用户；首次登录的用户默认 `USER`、昵称为“微信用户”
- 生产环境 `DEMO_LOGIN=false` 时，`demo:*` 不会生效，必须配置微信登录参数

成功响应（HTTP 200）：

```json
{
  "code": 0,
  "message": "ok",
  "data": {
    "token": "<JWT>",
    "user": {
      "id": "u_chen",
      "nickname": "陈夏新",
      "studentNo": "116902024005",
      "college": "计算机科学与技术",
      "avatarEmoji": "🧑‍💻",
      "role": "USER"
    },
    "summary": {
      "publishedCount": 4,
      "acceptedCount": 0,
      "completedCount": 1,
      "publishedPendingCount": 1,
      "publishedOngoingCount": 1,
      "acceptedOngoingCount": 0,
      "pendingHallCount": 4,
      "unreadCount": 1
    }
  }
}
```

JWT 说明：

- 算法 `HS256`，`issuer=chengfeng-runner-api`，`audience=chengfeng-runner-client`，默认 `expiresIn=2h`
- payload 只放 `sub`（用户 ID）与 `typ=access`，**不放角色**
- 角色、昵称等每次请求从数据库读取；因此调用 `PATCH /api/auth/role` 后，旧 token 在下一次请求就按新角色生效
- 未登录返回 401 `UNAUTHORIZED`；前端会自动重新登录并重放一次

### 1.2 当前用户

```http
GET /api/auth/me
Authorization: Bearer <token>
```

返回 `{ user, summary }`。`user` 只包含昵称、学号、学院、头像、角色等公开字段，不返回 `openid`。

### 1.3 切换身份

```http
PATCH /api/auth/role
Authorization: Bearer <token>
Content-Type: application/json

{ "role": "RUNNER" }
```

- 只允许 `USER` / `RUNNER`，传入 `ADMIN` 返回 400
- 管理员账号不能切换（403 `FORBIDDEN_ROLE`）
- 生产/验收环境可通过 `ALLOW_SELF_ROLE_SWITCH=false` 关闭自选角色（403 `ROLE_SWITCH_DISABLED`），改为由运营审核后写库
- 成功返回 `{ user, summary }`

## 2. 订单契约

### 2.1 订单类型

| type | 中文 | 前端 short |
| --- | --- | --- |
| `PARCEL` | 代取快递 | 取快递 |
| `BUY` | 代买餐饮 | 带饭 |
| `DELIVER` | 代送物品 | 送东西 |
| `OTHER` | 其他代办 | 代办 |

### 2.2 状态机

```text
PENDING 待接单 ──accept（RUNNER 且非发布者）──> ONGOING 进行中
ONGOING 进行中 ──complete（该订单接单跑腿员）──> COMPLETED 已完成
PENDING 待接单 ──cancel（仅发布者）──> CANCELLED 已取消
```

- `COMPLETED` 后可由**发布者**追加一条评价，评价不改变订单状态
- `CANCELLED` 是终态
- 没有实现 `ONGOING -> CANCELLED`，因为实验四前端契约只允许待接单阶段取消；指导书里的“进行中取消（需说明理由）”作为可扩展项记录在实验报告中
- 状态转换全部在服务端校验，数据库另有 `CHECK` 约束兜底
- 角色 / 参与方不匹配返回 403；非法状态跃迁返回 409 `ORDER_STATE_CONFLICT`；参数错误 400

### 2.3 订单对象

详情接口在发布者 / 接单跑腿员视角返回完整对象；列表接口和待接单的非参与者详情中 `contact` 为空字符串、`contactHidden=true`。

```json
{
  "id": "o_5f89d0c2b1a4",
  "orderNo": "PT20261223-0009",
  "type": "DELIVER",
  "typeLabel": "代送物品",
  "typeShort": "送东西",
  "typeEmoji": "🎒",
  "typeTone": "deliver",
  "title": "代送物品｜行政楼一楼 → 教学楼 B203",
  "pickup": "行政楼一楼",
  "destination": "教学楼 B203",
  "reward": 8.5,
  "note": "实验五联调用订单",
  "images": ["http://127.0.0.1:3000/uploads/img_...png"],
  "status": "PENDING",
  "statusLabel": "待接单",
  "statusTone": "pending",
  "publisherId": "u_chen",
  "publisherName": "陈夏新",
  "publisherAvatar": "🧑‍💻",
  "publisherCollege": "计算机科学与技术",
  "runnerId": null,
  "runnerName": "",
  "runnerAvatar": "",
  "createdAt": "2026-12-23T00:54:00.000Z",
  "acceptedAt": null,
  "completedAt": null,
  "cancelledAt": null,
  "reviews": [],
  "contact": "陈夏新 13800000001",
  "contactHidden": false
}
```

评价记录 `reviews[]`：

```json
{
  "id": "r_8a7b6c5d4e",
  "orderId": "o_5f89d0c2b1a4",
  "userId": "u_chen",
  "nickname": "陈夏新",
  "role": "USER",
  "score": 5,
  "comment": "接单快，送达及时，沟通顺利",
  "createdAt": "2026-12-23T01:02:00.000Z"
}
```

> 金额以“分”入库（`reward_cents`），接口输出时转成两位小数以内的元；时间统一为 ISO 8601 UTC，由前端格式化为本地时间。

## 3. 订单接口

### 3.1 订单列表

```http
GET /api/orders?scope=published&status=PENDING&q=快递&page=1&pageSize=10
Authorization: Bearer <token>
```

| 参数 | 必填 | 说明 |
| --- | --- | --- |
| `scope` | 否 | `published`（我发布的，默认）/ `accepted`（我接的）/ `hall`（接单大厅：待接单且非本人发布） |
| `status` | 否 | `PENDING / ONGOING / COMPLETED / CANCELLED` |
| `q` | 否 | 最长 60 字；在标题、取件地、送达地、备注、发布者昵称、类型标签中做包含匹配（大小写不敏感） |
| `page` | 否 | 从 1 开始的整数，默认 1；非法返回 400 |
| `pageSize` | 否 | 默认 10，最大 50；超过 50 会截到 50，非法返回 400 |

列表中的 `contact` 永远为空，`contactHidden=true`，避免列表接口泄露联系方式。

```json
{
  "items": [],
  "total": 5,
  "page": 1,
  "pageSize": 10,
  "hasMore": false
}
```

排序：`created_at DESC, id DESC`。搜索使用参数化的 `instr(lower(...), lower(?))`，不拼接 SQL，也不把 `%`、`_` 当作通配符。

### 3.2 发布订单

```http
POST /api/orders
Authorization: Bearer <token>
Content-Type: application/json

{
  "type": "DELIVER",
  "pickup": "行政楼一楼",
  "destination": "教学楼 B203",
  "reward": "8.5",
  "note": "实验五联调用订单",
  "contact": "陈夏新 13800000001",
  "images": ["http://127.0.0.1:3000/uploads/img_....png"]
}
```

- 允许角色：`USER` / `RUNNER`；管理员发布返回 403
- 校验规则与实验四 `domain.validateDraft` 共用同一份契约：
  - 类型必须是四类之一
  - 取件地、送达地 2~40 字
  - 酬劳 0.5~200 元，最多两位小数
  - 联系方式 5~30 字
  - 备注不超过 120 字
  - 图片最多 3 张
- 图片字段额外约束：
  - 只允许 `/uploads/` 或 `/media/` 下的站内图片，或当前服务同源 URL；外部域名图片被拒绝
  - 文件必须真实存在
  - `/uploads/` 图片必须属于当前用户（上传时写入 `uploads.owner_id`），防止引用他人上传文件
  - 数据库只存站内路径（如 `/uploads/img_...png`），响应时再拼当前请求的 origin
- 成功 HTTP 201，`data` 是带 `id`、`orderNo` 的订单对象，初始状态 `PENDING`
- 插入订单和订单图片在同一事务中
- `orderNo` 形如 `PTYYYYMMDD-0001`，当日递增；数据库有唯一约束

### 3.3 订单详情

```http
GET /api/orders/:id
Authorization: Bearer <token>
```

- 发布者、接单跑腿员始终可以查看
- **待接单**订单允许其他登录用户查看（用于接单大厅），但联系方式隐藏
- 已进入 `ONGOING / COMPLETED / CANCELLED` 后，非参与方返回 403 `FORBIDDEN_VIEW`，避免非参与方查看地址、备注等详情
- 不存在返回 404 `ORDER_NOT_FOUND`

### 3.4 接单

```http
POST /api/orders/:id/accept
Authorization: Bearer <token>
```

| 条件 | 不满足时 |
| --- | --- |
| 当前用户角色为 `RUNNER` | 403 `FORBIDDEN_ROLE` |
| 不是订单发布者 | 403 `OWN_ORDER` |
| 订单当前为 `PENDING` | 409 `ORDER_STATE_CONFLICT` |
| 订单存在 | 404 `ORDER_NOT_FOUND` |

成功返回更新后的订单（HTTP 200）：`status=ONGOING`、`runnerId`、`acceptedAt`，并让接单跑腿员看到联系方式。

事务 T1（使用 `BEGIN IMMEDIATE`，SQLite 写锁）：

```text
1. 读取订单并校验存在、角色、非发布者、PENDING
2. UPDATE orders SET status='ONGOING', runner_id=?, accepted_at=?
   WHERE id=? AND status='PENDING'
3. INSERT take_records(order_id UNIQUE, taker_id, taken_at, finished_at=NULL)
4. INSERT notifications(发布者, ORDER_ACCEPTED)
5. 任一步失败整体回滚
```

### 3.5 标记完成

```http
POST /api/orders/:id/complete
Authorization: Bearer <token>
```

| 条件 | 不满足时 |
| --- | --- |
| 角色 `RUNNER` | 403 `FORBIDDEN_ROLE` |
| 是接单跑腿员本人 | 403 `FORBIDDEN_RUNNER` |
| 订单为 `ONGOING` | 409 `ORDER_STATE_CONFLICT` |

事务 T2：

```text
1. 校验当前状态与接单者
2. UPDATE orders SET status='COMPLETED', completed_at=?
3. UPDATE take_records SET finished_at=?（必须命中一行，否则 500 并回滚）
4. INSERT notifications(发布者, ORDER_COMPLETED)
```

### 3.6 取消订单

```http
POST /api/orders/:id/cancel
Authorization: Bearer <token>
```

- 只有发布者可以取消（否则 403 `FORBIDDEN_PUBLISHER`）
- 只有 `PENDING` 可以取消（否则 409 `ORDER_STATE_CONFLICT`）
- 成功写入 `status=CANCELLED`、`cancelled_at`；不产生接单记录
- 不提供 `ONGOING` 取消接口，原因见 2.2

### 3.7 评价

```http
POST /api/orders/:id/review
Authorization: Bearer <token>
Content-Type: application/json

{ "score": 4, "comment": "接单快，沟通顺利" }
```

- 只有已完成订单的发布者可以评价（否则 403 `FORBIDDEN_PUBLISHER`）
- 订单必须为 `COMPLETED`（否则 409 `ORDER_STATE_CONFLICT`）
- 同一发布者对同一订单只能评价一次（`UNIQUE(order_id, reviewer_id)`，否则 409 `ALREADY_REVIEWED`）
- `score` 必须为 1~5 的整数；`comment` 最多 200 字
- 评价只追加到 `reviews`，不改变 `COMPLETED` 状态；同时向接单跑腿员写入 `ORDER_REVIEWED` 通知
- 跑腿员不能评价发布者

## 4. 消息通知

### 4.1 消息列表

```http
GET /api/notifications?page=1&pageSize=20
Authorization: Bearer <token>
```

只返回当前用户消息。`pageSize` 默认 20，最大 50。

```json
{
  "items": [
    {
      "id": "n_...",
      "orderId": "o_...",
      "type": "ORDER_ACCEPTED",
      "text": "陈夏新 接下了你的订单「代送物品｜东区菜鸟驿站 → 7 号宿舍楼 302」。",
      "read": false,
      "createdAt": "2026-12-23T00:54:00.000Z",
      "orderTitle": "代送物品｜东区菜鸟驿站 → 7 号宿舍楼 302",
      "orderStatus": "ONGOING"
    }
  ],
  "total": 2,
  "page": 1,
  "pageSize": 20,
  "hasMore": false,
  "unreadCount": 2
}
```

> `orderStatus` 取订单当前状态，示例中的订单在接单后为 `ONGOING`。

### 4.2 全部标为已读

```http
POST /api/notifications/read
Authorization: Bearer <token>
```

返回 `{ marked, unreadCount }`；重复调用时 `marked=0`。

通知时机：

| 事件 | 接收人 | type |
| --- | --- | --- |
| 被接单 | 发布者 | `ORDER_ACCEPTED` |
| 被完成 | 发布者 | `ORDER_COMPLETED` |
| 被评价 | 接单跑腿员 | `ORDER_REVIEWED` |

通知在对应业务事务内写入，业务失败不会出现“订单失败但通知已发”的脏数据。

## 5. 图片上传

```http
POST /api/uploads
Authorization: Bearer <token>
Content-Type: multipart/form-data; boundary=...

file=<binary>
```

- 字段名 `file`，一次只接收一张；缺文件返回 400
- 单张最大 5MB；超过返回 413 `FILE_TOO_LARGE`
- 只支持 JPG / PNG / GIF / WEBP，通过文件头魔数识别，不信任文件扩展名和 `Content-Type`
- 伪造或非图片内容返回 400 `UNSUPPORTED_IMAGE`
- 服务端生成随机文件名 `img_<timestamp>_<random>.<ext>`，不使用用户提供的文件名，防覆盖与路径穿越
- 文件落盘在 `UPLOAD_DIR`；数据库 `uploads` 记录归属、原文件名、类型、大小
- 成功返回 HTTP 200：

```json
{
  "path": "/uploads/img_1766498400000_ab12cd34.png",
  "url": "http://127.0.0.1:3000/uploads/img_1766498400000_ab12cd34.png",
  "name": "parcel.png",
  "size": 27301,
  "contentType": "image/png"
}
```

静态访问：

- `/uploads/<name>`：上传图片；只读，禁止目录访问与 `..` 穿越
- `/media/<name>`：四张演示种子图片，只读
- 图片地址无需登录即可按 URL 访问（与小程序 `<image>` 行为一致）；文件名随机，且发布订单时会校验图片归属。生产环境若要求图片私有，可改为带签名的临时 URL

## 6. 管理接口

### 6.1 运营统计

```http
GET /api/admin/stats
Authorization: Bearer <admin-token>
```

只允许 `ADMIN`，其他角色返回 403 `FORBIDDEN_ROLE`。

```json
{
  "totalUsers": 6,
  "runners": 3,
  "admins": 1,
  "totalOrders": 10,
  "ordersByStatus": { "PENDING": 4, "ONGOING": 2, "COMPLETED": 3, "CANCELLED": 1 },
  "ordersByType": { "BUY": 3, "DELIVER": 2, "OTHER": 2, "PARCEL": 3 },
  "totalNotifications": 5,
  "unreadNotifications": 2,
  "completedOrders": 3,
  "completedReward": 16.5,
  "generatedAt": "2026-12-23T01:00:00.000Z"
}
```

## 7. 健康检查

```http
GET /api/health
```

不需要登录，用于部署校验。

```json
{
  "code": 0,
  "message": "ok",
  "data": {
    "status": "ok",
    "db": "connected",
    "name": "chengfeng-runner-api",
    "version": "1.0.0",
    "time": "2026-12-23T01:00:00.000Z",
    "contracts": {
      "types": ["PARCEL", "BUY", "DELIVER", "OTHER"],
      "statuses": ["PENDING", "ONGOING", "COMPLETED", "CANCELLED"],
      "roles": ["USER", "RUNNER", "ADMIN"]
    }
  }
}
```

数据库不可用时返回 503 `DB_UNAVAILABLE`。

## 8. 静态入口

| 路径 | 说明 |
| --- | --- |
| `/` | 302 跳转到 `/web/` |
| `/web/` | 实验四 H5 调试版（同源调用本后端 `/api`） |
| `/shared/domain.js` | 与实验四共用的订单领域契约脚本 |
| `/media/<name>` | 种子图片 |
| `/uploads/<name>` | 用户上传图片 |

## 9. 统一响应与错误码

成功：

```json
{ "code": 0, "message": "ok", "data": {} }
```

失败：

```json
{ "code": "ERROR_CODE", "message": "中文说明" }
```

失败响应不带堆栈、SQL、文件路径或内部异常信息。HTTP 状态码与业务 `code` 同时使用。

| HTTP | code | 含义 |
| --- | --- | --- |
| 400 | `BAD_JSON` | 请求体不是合法 JSON |
| 400 | `VALIDATION_ERROR` | 参数 / 表单 / 上传字段不合法 |
| 400 | `UNSUPPORTED_IMAGE` | 上传内容不是允许的图片 |
| 401 | `UNAUTHORIZED` | 未登录或 token 失效 |
| 401 | `WX_LOGIN_FAILED` | 微信登录 code 换取 openid 失败 |
| 403 | `FORBIDDEN_ROLE` | 角色不符（如普通用户接单、普通用户访问统计） |
| 403 | `FORBIDDEN_VIEW` | 非参与方查看进行中 / 终态订单 |
| 403 | `OWN_ORDER` | 不能接自己发布的订单 |
| 403 | `FORBIDDEN_RUNNER` | 不是该订单的接单跑腿员 |
| 403 | `FORBIDDEN_PUBLISHER` | 不是订单发布者（取消 / 评价） |
| 403 | `ROLE_SWITCH_DISABLED` | 当前环境关闭了自选角色 |
| 404 | `ORDER_NOT_FOUND` | 订单不存在 |
| 404 | `API_NOT_FOUND` | 接口不存在 |
| 409 | `ORDER_STATE_CONFLICT` | 当前状态不允许该操作 |
| 409 | `ALREADY_REVIEWED` | 已评价过该订单 |
| 413 | `FILE_TOO_LARGE` | 单张图片超过 5MB |
| 413 | `PAYLOAD_TOO_LARGE` | JSON 请求体超过 256KB |
| 429 | `RATE_LIMITED` | 请求过于频繁 |
| 500 | `INTERNAL_ERROR` | 未知服务端异常（不返回技术细节） |
| 503 | `DB_UNAVAILABLE` | 健康检查发现数据库不可用 |
| 503 | `WX_NOT_CONFIGURED` | 生产环境未配置微信登录参数 |

## 10. 权限矩阵

| 操作 | USER | RUNNER | ADMIN |
| --- | --- | --- | --- |
| 登录 / 查看自己 | 允许 | 允许 | 允许 |
| 发布订单 | 允许 | 允许 | 拒绝（403） |
| 查看列表 / 待接单详情 | 允许，联系方式隐藏 | 允许，联系方式隐藏 | 允许，联系方式隐藏 |
| 接单 | 拒绝（403） | 允许，必须非发布者且订单待接单 | 拒绝 |
| 标记完成 | 拒绝 | 仅本人接下的进行中订单 | 拒绝 |
| 取消 | 仅本人发布的待接单订单 | 仅本人发布的待接单订单 | 拒绝 |
| 评价 | 仅本人发布的已完成订单 | 仅本人发布的已完成订单 | 拒绝 |
| 上传图片 | 允许 | 允许 | 允许 |
| 消息 | 仅本人 | 仅本人 | 仅本人 |
| 运营统计 | 拒绝（403） | 拒绝（403） | 允许 |

- 列表接口按 `scope` 限定为本人发布 / 本人接单 / 大厅待接单，不会把全量订单返回给普通用户
- 联系方式是独立敏感字段：只有发布者和接单跑腿员可见
- 前端隐藏按钮不等于鉴权：所有动作都在后端按“角色 + 参与关系 + 当前状态”三重判断

## 11. 限流与安全响应头

默认值（均可用环境变量覆盖）：

| 范围 | 默认阈值 | 环境变量 |
| --- | --- | --- |
| `/api` 全局 | 600 次 / 15 分钟 / IP | `RATE_LIMIT_MAX`、`RATE_WINDOW_MS` |
| `/api/auth/login` | 30 次 / 15 分钟 / IP | `RATE_LIMIT_LOGIN_MAX` |
| `/api/uploads` | 100 次 / 15 分钟 / IP | `RATE_LIMIT_UPLOAD_MAX` |

- 响应头包含 Helmet 安全头：`Content-Security-Policy`、`X-Content-Type-Options: nosniff` 等
- 关闭 `X-Powered-By`
- API 响应 `Cache-Control: no-store`
- JSON 请求体上限 256KB（`JSON_LIMIT` 可调）
- 认证 token 不写入日志；日志只记录 requestId、方法、路径、状态码与耗时

## 12. 联调约定

实验四小程序 / H5 的调用方式不需要修改：

| 前端动作 | 后端接口 |
| --- | --- |
| `auth.login()` | `POST /api/auth/login` |
| `auth.ensureSession()` / `fetchMe()` | `GET /api/auth/me` |
| `auth.switchRole()` | `PATCH /api/auth/role` |
| `orders.list()` | `GET /api/orders` |
| `orders.create()` / `accept()` / `complete()` / `cancel()` / `review()` | `/api/orders`、`/:id/accept`、`/:id/complete`、`/:id/cancel`、`/:id/review` |
| `notifications.list()` / `markRead()` | `GET /api/notifications`、`POST /api/notifications/read` |
| H5 选图上传 / 小程序 `wx.uploadFile` | `POST /api/uploads`，字段名 `file` |

前端只需把 `miniprogram/config.js` 的 `API_BASE`、`FILE_BASE` 改成后端地址。H5 调试版已由本后端直接托管在 `/web/`，无需改地址。
