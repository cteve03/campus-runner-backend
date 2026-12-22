# 橙风跑腿 · 校园跑腿小程序（后端）

实验五「校园跑腿小程序（后端）」完整工程。基于 **Node.js + Express 5 + SQLite（better-sqlite3）**，实现了真实的数据库、JWT 认证、角色鉴权、订单状态机、事务、图片上传、站内通知、接口测试与前后端联调。

> 与实验四共用订单类型、状态、接口路径和领域契约；仓库内置实验四 H5 调试版 `/web/` 用于同源联调。真实后端 + 真实 SQLite 已走通“发布 → 接单 → 完成 → 评价 → 通知”全链路。

![联调首页](提交材料/images/图5-联调-首页.png)

## 快速开始

环境：Node.js 20+（本机 Node.js 24.12.0）、npm。无需安装 MySQL/MongoDB。

```powershell
npm install
npm start
```

- H5 联调页：<http://127.0.0.1:3000/web/>
- 健康检查：<http://127.0.0.1:3000/api/health>
- 数据库：`data/runner.db`
- 上传目录：`data/uploads/`

首次启动会自动建表并写入演示数据。不需要 `.env` 也可以按课程演示模式启动；长期使用请复制 `.env.example` 为 `.env` 并设置 `JWT_SECRET`。

重置演示数据：停止服务后删除 `data/runner.db*` 与 `data/uploads/`，再启动。

## 演示账号

| code | 昵称 | 角色 |
| --- | --- | --- |
| `demo:chen` | 陈夏新 | USER |
| `demo:lin` | 林小雨 | USER |
| `demo:wang` | 王浩 | RUNNER |
| `demo:zhao` | 赵敏 | RUNNER |
| `demo:zhou` | 周子昂 | RUNNER |
| `demo:admin` | 运营管理员 | ADMIN |

H5 默认自动登录陈夏新。管理员统计接口用 `demo:admin` 登录后调用；也可以用 Postman/curl 指定不同 `code`。

```powershell
# 登录换 token
$login = Invoke-RestMethod -Method Post -Uri http://127.0.0.1:3000/api/auth/login -ContentType 'application/json' -Body '{"code":"demo:wang"}'
$headers = @{ Authorization = 'Bearer ' + $login.data.token }

# 健康检查
Invoke-RestMethod http://127.0.0.1:3000/api/health

# 接单大厅
Invoke-RestMethod -Uri 'http://127.0.0.1:3000/api/orders?scope=hall' -Headers $headers
```

## 核心能力

- **数据模型**：`users / orders / order_images / take_records / reviews / notifications / uploads`，外键、CHECK、UNIQUE、索引齐全；金额按分存储
- **认证**：JWT（HS256，默认 2 小时），token 只带 `sub`；角色每次请求从数据库读取
- **鉴权**：`USER / RUNNER / ADMIN`；发布、接单、完成、取消、评价、统计逐接口判断角色与参与关系
- **订单状态机**：`PENDING → ONGOING → COMPLETED`，`PENDING → CANCELLED`；非法跃迁 409
- **事务**：接单同时写 `orders + take_records + notifications`；完成回填记录时间；故障注入测试验证回滚
- **并发**：`BEGIN IMMEDIATE` + `take_records.order_id UNIQUE`；两名跑腿员并发只成功一人
- **图片上传**：5MB、JPG/PNG/GIF/WEBP、文件头魔数校验、随机文件名、上传归属校验、防路径穿越
- **站内通知**：接单、完成、评价；支持分页、未读数和全部已读
- **安全加固**：Helmet/CSP、CORS 白名单、限流、请求体大小限制、无堆栈错误、SQL 参数化、生产开关
- **测试**：27 项 Node 接口/安全用例；32 项 H5 联调断言；持久化、事务回滚、并发、限流均有覆盖
- **运维**：健康检查、结构化请求日志（requestId）、WAL、备份建议、Nginx/systemd 部署说明

## 接口一览

| 方法 | 路径 | 鉴权 | 说明 |
| --- | --- | --- | --- |
| GET | `/api/health` | 否 | 健康检查、契约 |
| POST | `/api/auth/login` | 否 | 微信 code / 演示 code 换 JWT |
| GET | `/api/auth/me` | 是 | 当前用户 + 订单汇总 |
| PATCH | `/api/auth/role` | 是 | 切换 USER / RUNNER |
| GET | `/api/orders` | 是 | scope 列表、状态过滤、搜索、分页 |
| POST | `/api/orders` | 是 | 发布订单（USER/RUNNER） |
| GET | `/api/orders/:id` | 是 | 详情；参与方/待接单可见，联系方式按参与方脱敏 |
| POST | `/api/orders/:id/accept` | 是 | 接单（RUNNER、非发布者、PENDING） |
| POST | `/api/orders/:id/complete` | 是 | 完成（接单跑腿员、ONGOING） |
| POST | `/api/orders/:id/cancel` | 是 | 取消（发布者、PENDING） |
| POST | `/api/orders/:id/review` | 是 | 评价（发布者、COMPLETED、一次） |
| GET | `/api/notifications` | 是 | 本人消息列表 |
| POST | `/api/notifications/read` | 是 | 全部已读 |
| POST | `/api/uploads` | 是 | 图片上传（multipart 字段 `file`） |
| GET | `/api/admin/stats` | ADMIN | 运营统计 |
| GET | `/web/` | 否 | 实验四 H5 调试版 |
| GET | `/shared/domain.js` | 否 | 共享领域契约 |

完整请求参数、响应示例、错误码和权限矩阵见 [`docs/API.md`](docs/API.md)。

## 工程结构

```text
实验5-校园跑腿小程序-后端/
├─ src/
│  ├─ app.js / server.js        # 应用组装、启动与优雅关闭
│  ├─ config.js                 # 环境变量与生产校验
│  ├─ db/                       # schema.sql、连接、种子
│  ├─ domain/                   # 实验四共享契约 + 演示账号
│  ├─ routes/                   # Express 路由（只处理 HTTP 契约）
│  ├─ services/                 # 认证、订单状态机与事务、上传、通知、统计
│  ├─ middleware/               # 认证、统一异常、限流
│  ├─ models/                   # 参数化 SQL / 行映射
│  └─ utils/                    # JWT、响应、校验、图片魔数等
├─ test/                        # 27 项 Node 测试（api / security）
├─ scripts/                     # e2e 联调、图表、测试证据图
├─ seed/media/                  # 演示图片
├─ web/                         # 实验四 H5 调试版（同源联调）
├─ docs/                        # API、E-R、测试、部署、联调说明与证据
├─ 提交材料/                     # 实验报告、提交正文、心得、截图
├─ data/                        # 运行时生成（git 忽略）
└─ .env.example                 # 环境变量模板
```

## 测试与证据

```powershell
npm test              # 27 项通过
npm run e2e           # 32 项 H5 联调断言通过
npm run diagrams      # 生成图 1~图 3
npm run test-evidence # 由 api-tests.txt 生成图 4
npm run report        # 生成提交正文并检查字符数
```

证据：

- 测试输出：[`docs/evidence/api-tests.txt`](docs/evidence/api-tests.txt)
- 联调输出：[`docs/evidence/e2e-integration.txt`](docs/evidence/e2e-integration.txt)
- 启动验证：[`docs/evidence/runtime-start.json`](docs/evidence/runtime-start.json)
- 缺陷记录：[`docs/evidence/defect-case.md`](docs/evidence/defect-case.md)
- 证据索引：[`docs/evidence/README.md`](docs/evidence/README.md)

## 文档

- [`docs/API.md`](docs/API.md)：接口文档、错误码、权限矩阵、联调约定
- [`docs/ER.md`](docs/ER.md)：E-R 图、关系模式、表结构、索引与迁移
- [`docs/TESTING.md`](docs/TESTING.md)：27 项测试用例、并发/回滚/限流、E2E
- [`docs/DEPLOY.md`](docs/DEPLOY.md)：本地运行、生产环境变量、systemd/Nginx、微信白名单
- [`docs/FRONTEND-INTEGRATION.md`](docs/FRONTEND-INTEGRATION.md)：与实验四的接口契约和联调差异
- [`提交材料/实验报告-阅读版.md`](提交材料/实验报告-阅读版.md)：带图的实验报告
- [`提交材料/实验报告-提交正文.txt`](提交材料/实验报告-提交正文.txt)：可直接粘贴到平台
- [`提交材料/结果分析与心得.txt`](提交材料/结果分析与心得.txt)：100~500 字
- [`提交材料/提交步骤.txt`](提交材料/提交步骤.txt)：平台提交与插图顺序

## 已知边界

- 公网 HTTPS、域名备案与微信 `request/uploadFile` 白名单未实际配置（缺少云服务器与小程序管理员凭据），但启动验证、部署配置和操作步骤已提供
- 未实测真实微信 `jscode2session` 登录（需要真实 AppID/Secret）；代码路径已实现，演示环境使用课程登录映射
- 未重复进行实验四原生小程序真机测试；联调使用同契约的 H5 调试版，真实后端 + 真实 SQLite 完整跑通
- 未实现进行中取消、评价修改/删除、支付、图片私有访问；按实验四前端契约保持“待接单可取消、发布者可评价一次”
- 生产环境应关闭 `DEMO_LOGIN`、`ALLOW_SELF_ROLE_SWITCH`、`SEED_DEMO_DATA`，配置真实微信参数、HTTPS 与 CORS 白名单

## 版本与仓库

- 版本：`v1.0.0`
- Git 标签：`v1.0.0`
- 本地仓库：已初始化（提交时如未推送远程，请按实验报告封面说明创建 Gitee/GitHub 仓库后执行 `git push -u origin master --tags`）
- 远程仓库链接：提交前填入平台报告封面
