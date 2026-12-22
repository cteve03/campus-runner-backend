# 橙风跑腿 · 数据模型与 E-R 设计

![实验五 E-R 图](../提交材料/images/图2-E-R图.png)

E-R 图（`提交材料/images/图2-E-R图.png`）。图中 PK 为主键、FK 为外键、UK 为唯一约束；关系摘要覆盖了所有外键，主图只画出核心连线以避免遮挡。

## 1. 建模目标

根据实验五的业务流程，系统需要支撑：

1. 用户通过微信身份登录，持有 `USER / RUNNER / ADMIN` 角色；
2. 普通用户和跑腿员都可以发布订单，订单进入“待接单”；
3. 跑腿员接单时，订单状态从待接单变为进行中，同时产生一条**唯一的接单记录**；
4. 接单跑腿员完成订单后，订单变为已完成，接单记录回填完成时间；
5. 发布者对已完成订单评价一次；
6. 订单被接单、完成、评价时给对应参与方产生站内通知；
7. 上传图片与订单图片可追溯、可校验，避免任意外部链接或路径穿越。

由此抽象出 7 个实体：`users`、`orders`、`order_images`、`take_records`、`reviews`、`notifications`、`uploads`。

## 2. 关系模式

```text
users(id PK, openid UK, nickname, student_no, college, avatar_emoji, role, created_at)

orders(id PK, order_no UK, type, title, pickup, destination, reward_cents,
       note, contact, status, publisher_id FK→users.id,
       runner_id FK→users.id NULL, created_at, accepted_at, completed_at, cancelled_at)

order_images(order_id FK→orders.id, position, path, PK(order_id, position))

take_records(id PK, order_id FK→orders.id UK, taker_id FK→users.id, taken_at, finished_at)

reviews(id PK, order_id FK→orders.id, reviewer_id FK→users.id, score, comment, created_at,
        UK(order_id, reviewer_id))

notifications(id PK, user_id FK→users.id, order_id FK→orders.id, type,
              text, is_read, created_at)

uploads(id PK, owner_id FK→users.id, path UK, original_name, content_type,
        size_bytes, created_at)
```

## 3. 主要关系与基数

| 关系 | 基数 | 说明 |
| --- | --- | --- |
| users — orders（publisher_id） | 1 : N | 一个用户可发布多条订单；订单必须有一个发布者 |
| users — orders（runner_id） | 1 : N（可选） | 一个跑腿员可接多条订单；订单在待接单时为空；`runner_id <> publisher_id` |
| orders — order_images | 1 : N | 一单最多 3 张图，`position` 取 0~2 |
| orders — take_records | 1 : 1 | `order_id` 唯一；只有进入过进行中的订单才有一条接单记录 |
| orders — reviews | 1 : N | 目前业务规则是发布者最多评一次，用 `(order_id, reviewer_id)` 唯一约束保证 |
| users — reviews（reviewer_id） | 1 : N | 评价人必须是订单发布者（服务层校验） |
| orders — notifications | 1 : N | 一次订单可产生接单、完成、评价通知 |
| users — notifications（user_id） | 1 : N | 只允许本人读取自己的通知 |
| users — uploads（owner_id） | 1 : N | 上传文件归属；发布订单时校验图片属于当前用户 |
| uploads — order_images（path） | 1 : N（应用层） | `order_images.path` 引用 `uploads.path`，不是数据库外键；种子图片来自 `/media/` 时没有 `uploads` 记录，因此用应用层校验统一处理 |

## 4. 表结构说明

### 4.1 users 用户

| 字段 | 类型 | 约束 / 说明 |
| --- | --- | --- |
| `id` | TEXT | 主键，形如 `u_xxx`；演示用户使用 `u_chen` 等固定 ID |
| `openid` | TEXT | 非空、唯一；微信身份标识。数据库保留，接口永不返回 |
| `nickname` | TEXT | 非空 |
| `student_no` | TEXT | 学号，可为空 |
| `college` | TEXT | 学院，可为空 |
| `avatar_emoji` | TEXT | 头像 emoji，默认 🙂 |
| `role` | TEXT | CHECK 为 `USER / RUNNER / ADMIN` |
| `created_at` | TEXT | ISO 8601 UTC |

### 4.2 orders 订单

| 字段 | 类型 | 约束 / 说明 |
| --- | --- | --- |
| `id` | TEXT | 主键，形如 `o_xxx` |
| `order_no` | TEXT | 非空、唯一；`PTYYYYMMDD-0001`，按日递增 |
| `type` | TEXT | CHECK 为四类需求 |
| `title` | TEXT | 发布时由 `domain.buildOrderTitle()` 生成的展示标题 |
| `pickup` | TEXT | 取件 / 集合地点 |
| `destination` | TEXT | 送达 / 完成地点 |
| `reward_cents` | INTEGER | 金额（分），CHECK 50~20000，避免浮点误差 |
| `note` | TEXT | 备注，默认空串 |
| `contact` | TEXT | 联系方式，只对参与方返回 |
| `status` | TEXT | CHECK 为 `PENDING / ONGOING / COMPLETED / CANCELLED` |
| `publisher_id` | TEXT | FK → `users.id`，非空 |
| `runner_id` | TEXT | FK → `users.id`，可空；CHECK 不等于发布者 |
| `created_at` | TEXT | 发布时间 |
| `accepted_at` | TEXT | 接单时间，待接单为空 |
| `completed_at` | TEXT | 完成时间，已完成时非空 |
| `cancelled_at` | TEXT | 取消时间，已取消时非空 |

状态一致性由 `CHECK` 兜底：

```sql
CHECK (
  (status = 'PENDING' AND runner_id IS NULL AND accepted_at IS NULL
     AND completed_at IS NULL AND cancelled_at IS NULL)
  OR (status = 'ONGOING' AND runner_id IS NOT NULL AND accepted_at IS NOT NULL
     AND completed_at IS NULL AND cancelled_at IS NULL)
  OR (status = 'COMPLETED' AND runner_id IS NOT NULL AND accepted_at IS NOT NULL
     AND completed_at IS NOT NULL AND cancelled_at IS NULL)
  OR (status = 'CANCELLED' AND runner_id IS NULL AND accepted_at IS NULL
     AND completed_at IS NULL AND cancelled_at IS NOT NULL)
)
```

这让“已完成但没有接单记录 / 进行中却没有接单跑腿员”之类的脏数据在数据库层就无法写入。

### 4.3 order_images 订单图片

| 字段 | 类型 | 约束 / 说明 |
| --- | --- | --- |
| `order_id` | TEXT | FK → `orders.id`，联合主键之一；订单删除时级联清理 |
| `position` | INTEGER | 0~2，联合主键之一，保证顺序 |
| `path` | TEXT | 站内相对路径，如 `/uploads/img_xxx.png` 或 `/media/parcel.png` |

为什么独立成表而不是 JSON 字段：方便按图片追溯、保持 SQL 可查询、校验位置上限；同时保留与前端 `images[]` 字段的映射。

### 4.4 take_records 接单记录

| 字段 | 类型 | 约束 / 说明 |
| --- | --- | --- |
| `id` | TEXT | 主键，形如 `t_xxx` |
| `order_id` | TEXT | FK → `orders.id`，**唯一**，保证一单最多一条接单记录 |
| `taker_id` | TEXT | FK → `users.id`，接单跑腿员 |
| `taken_at` | TEXT | 接单时间 |
| `finished_at` | TEXT | 完成时间，进行中为空 |

接单事务必须同时写 `orders` 与 `take_records`；完成事务回填 `finished_at`。T23 测试用数据库触发器模拟通知写入失败，验证三张表一起回滚。

### 4.5 reviews 评价

| 字段 | 类型 | 约束 / 说明 |
| --- | --- | --- |
| `id` | TEXT | 主键，`r_xxx` |
| `order_id` | TEXT | FK → `orders.id` |
| `reviewer_id` | TEXT | FK → `users.id` |
| `score` | INTEGER | CHECK 1~5 |
| `comment` | TEXT | 最多 200 字（服务层校验） |
| `created_at` | TEXT | 评价时间 |
| — | — | UNIQUE(`order_id`, `reviewer_id`) |

### 4.6 notifications 站内通知

| 字段 | 类型 | 约束 / 说明 |
| --- | --- | --- |
| `id` | TEXT | 主键，`n_xxx` |
| `user_id` | TEXT | FK → `users.id`，接收人 |
| `order_id` | TEXT | FK → `orders.id` |
| `type` | TEXT | CHECK 为 `ORDER_ACCEPTED / ORDER_COMPLETED / ORDER_REVIEWED` |
| `text` | TEXT | 面向用户的提示文本 |
| `is_read` | INTEGER | 0/1，默认 0 |
| `created_at` | TEXT | 创建时间 |

### 4.7 uploads 上传文件

| 字段 | 类型 | 约束 / 说明 |
| --- | --- | --- |
| `id` | TEXT | 主键，`f_xxx` |
| `owner_id` | TEXT | FK → `users.id`，上传者 |
| `path` | TEXT | 唯一；`/uploads/img_...png` |
| `original_name` | TEXT | 清理过路径和控制字符的原始文件名（只用于返回展示） |
| `content_type` | TEXT | 魔数识别出的真实 MIME |
| `size_bytes` | INTEGER | 大于 0 |
| `created_at` | TEXT | 上传时间 |

## 5. 索引设计

| 索引 | 列 | 用途 |
| --- | --- | --- |
| `idx_orders_status_created` | `orders(status, created_at DESC)` | 大厅按状态筛选 + 时间排序 |
| `idx_orders_publisher_created` | `orders(publisher_id, created_at DESC)` | 我发布的订单 |
| `idx_orders_runner_created` | `orders(runner_id, created_at DESC)` | 我接的单 |
| `idx_orders_created` | `orders(created_at DESC)` | 列表默认排序 / 分页 |
| `idx_take_records_taker` | `take_records(taker_id, taken_at DESC)` | 查询某跑腿员的接单历史（后续扩展） |
| `idx_reviews_order` | `reviews(order_id, created_at)` | 订单详情加载评价 |
| `idx_notifications_user_created` | `notifications(user_id, created_at DESC)` | 消息列表 |
| `idx_notifications_user_unread` | `notifications(user_id, is_read)` | 未读数 |
| `idx_uploads_owner` | `uploads(owner_id, created_at DESC)` | 上传归属校验 / 管理 |

另外主键、`order_no`、`openid`、`uploads.path` 自带唯一索引。

> 索引不是越多越好：本项目的列表查询集中在“状态 + 时间”和“发布者/接单者 + 时间”，没有为低选择性的字段单独建索引；写入量增大时优先检查 `orders` 的写放大。

## 6. 关键设计决策

1. **金额用分**：`reward_cents` 整数，API 层转元；避免 SQLite/JS 浮点精度问题。
2. **状态 + 时间戳 + 外键共同约束**：服务层以状态机校验，数据库以 `CHECK` 兜底；测试同时验证两层。
3. **接单记录一对一**：用 `UNIQUE(order_id)` 保证一单只有一条记录；并发接单由事务 + 唯一约束双保险。
4. **图片归属可追溯**：`uploads` 记录上传者，创建订单时不仅校验路径，还校验图片属于当前用户；`/media/` 只用于演示种子。
5. **展示标题快照**：`orders.title` 在建单时生成，后续查询列表不需要重复拼类型/地点；与前端 `domain.buildOrderTitle` 同一规则。
6. **订单图片独立成表**：兼顾前端 JSON 数组和数据库规范化；最多 3 张。
7. **敏感字段隔离**：`openid` 不出接口；`contact` 只对参与方返回；列表统一隐藏。
8. **SQLite 选型**：实验环境无需独立数据库服务、支持事务和外键、便于一键演示；数据量与并发要求提高后可平滑迁移到 MySQL（SQL 结构基本一致）。

## 7. 迁移到 MySQL 时的注意事项

- 时间字段改为 `DATETIME(3)` 或 `TIMESTAMP`，接口保持 ISO 字符串
- `TEXT` 主键可保留为 `VARCHAR(64)` 并加 `utf8mb4` 排序规则
- `CHECK` 在 MySQL 8.0.16+ 才真正执行，低版本需用触发器或应用层保证
- SQLite 的 `INTEGER` 自增主键没有使用（本项目用应用层随机 ID），迁移时可以保持
- 外键删除策略保持一致：用户删除受限、订单删除级联清理子表
- SQLite 的 WAL 单写者模式适合单机小流量；高并发写订单建议连接池 + MySQL 事务隔离

完整建表语句见 [`src/db/schema.sql`](../src/db/schema.sql)。
