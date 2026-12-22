# 运行与部署说明

## 1. 本地运行

### 1.1 环境要求

- Node.js 20+（本机验证 Node.js 24.12.0）
- npm 10+（本机验证 npm 11.6.2）
- Windows / macOS / Linux 均可；无需安装独立数据库服务
- 联调 H5 需要 Chrome / Edge（`npm run e2e` 会自动调用本机 Chrome/Edge；也可用 `CHROME_PATH` 指定）

### 1.2 启动步骤

```powershell
# 在项目根目录
npm install

# 可选：生成本地配置（不配置也能以课程演示模式启动，只是每次重启 token 失效）
Copy-Item .env.example .env
# 编辑 .env，至少把 JWT_SECRET 换成足够长的随机字符串
# 生成方法：
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"

npm start
```

启动后访问：

- H5 联调页：<http://127.0.0.1:3000/web/>
- 健康检查：<http://127.0.0.1:3000/api/health>
- 数据库：`data/runner.db`（首次启动自动建表并写入演示数据）
- 上传目录：`data/uploads/`

重置演示数据：停止服务，删除 `data/runner.db`、`data/runner.db-wal`、`data/runner.db-shm` 与 `data/uploads/`，再启动。

第一次启动时如果没有配置 `.env`，日志会提示“已生成临时密钥”；正式提交/长期运行时请配置 `JWT_SECRET`。

### 1.3 局域网真机调试

如果要用另一台手机或实验四小程序真机访问电脑上的后端：

```powershell
$env:HOST='0.0.0.0'
$env:PORT='3000'
npm start
```

然后把实验四 `miniprogram/config.js` 的 `API_BASE`、`FILE_BASE` 改为电脑的局域网 IP（例如 `http://192.168.1.20:3000`），并确认 Windows 防火墙放行 3000 端口、手机与电脑在同一局域网。开发阶段需要在微信开发者工具里勾选“不校验合法域名”。

> 生产环境不要这样暴露 HTTP 端口：使用 Nginx HTTPS 反向代理，Node 只监听 127.0.0.1。

## 2. 本机部署验证结果

本项目实际执行了本地启动验证，记录在 [`docs/evidence/runtime-start.json`](evidence/runtime-start.json)：

| 检查 | 实际结果 |
| --- | --- |
| `PORT=3055 npm start` | 成功监听 127.0.0.1:3055，日志打印健康检查与 H5 地址 |
| `GET /api/health` | 200，`status=ok`，`db=connected`，契约包含 4 种类型、4 种状态、3 种角色 |
| `POST /api/auth/login` | 200，发放 JWT，陈夏新 summary 正确 |
| `GET /api/orders?scope=published` | 200，返回 4 条；列表 contact 为空 |
| 普通用户访问 `/api/admin/stats` | 403 `FORBIDDEN_ROLE` |
| `GET /web/` | 200，H5 联调页可加载 |
| `npm test` | 27 项全部通过 |
| `npm run e2e` | 32 项联调断言通过；真实后端 + 实验四 H5 走通发布、接单、完成、评价、通知 |

## 3. 生产环境配置

### 3.1 必须修改的环境变量

| 变量 | 生产建议 | 说明 |
| --- | --- | --- |
| `NODE_ENV` | `production` | 生产模式；缺少强 `JWT_SECRET` 时拒绝启动 |
| `JWT_SECRET` | 48 字节以上随机字符串 | 只在服务器环境变量中保存，禁止提交到仓库 |
| `DEMO_LOGIN` | `false` | 关闭 `demo:*` 账号与未知 code 回落，强制微信登录 |
| `ALLOW_SELF_ROLE_SWITCH` | `false` | 关闭前端自助切换角色，跑腿员身份由运营审核后写库 |
| `SEED_DEMO_DATA` | `false` | 生产库不写入演示账号与演示订单 |
| `WX_APPID` / `WX_SECRET` | 真实小程序参数 | 用于 `jscode2session` 换 openid；不要放到前端代码或仓库 |
| `HOST` | `127.0.0.1` | 由 Nginx 反代，不直接暴露 Node 端口 |
| `PORT` | `3000` | 内部监听端口 |
| `CORS_ORIGINS` | 实际前端来源，逗号分隔 | 如果 H5 由本服务同源托管，小程序不走浏览器 CORS，可把该值设为最小集合 |
| `TRUST_PROXY` | `1`（前面有一层 Nginx） | 使 `req.protocol` 正确识别 HTTPS，并让限流取到真实 IP |
| `RATE_LIMIT` | `true` | 生产必须保留限流 |

### 3.2 初始管理员与空库

`SEED_DEMO_DATA=false` 时，空库不会写入演示账号。普通用户首次用微信登录时自动创建（角色 `USER`）。管理员需要手动指定：

```sql
-- 示例：把已通过审核的微信用户提升为管理员
UPDATE users SET role = 'ADMIN' WHERE openid = '<该管理员的 openid>';
-- 或者由运维按 users 表结构插入一个角色为 ADMIN 的账号
```

演示模式下的管理员 `u_admin` 只在 `DEMO_LOGIN=true` 且 `SEED_DEMO_DATA=true` 时存在，不能作为生产管理员来源。

### 3.3 进程守护（systemd 示例）

```ini
# /etc/systemd/system/campus-runner.service
[Unit]
Description=Campus Runner API
After=network.target

[Service]
Type=simple
User=campusrunner
WorkingDirectory=/opt/campus-runner
Environment=NODE_ENV=production
EnvironmentFile=/etc/campus-runner.env
ExecStart=/usr/bin/node src/server.js
Restart=always
RestartSec=3
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=full
ProtectHome=true

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now campus-runner
sudo systemctl status campus-runner
sudo journalctl -u campus-runner -f
```

`/etc/campus-runner.env` 建议权限 `600`，内容至少包含 `JWT_SECRET`、`WX_APPID`、`WX_SECRET`、`CORS_ORIGINS`、`TRUST_PROXY=1` 等，不能提交到 Git。

### 3.4 Nginx + HTTPS 示例

```nginx
# HTTP 跳 HTTPS
server {
    listen 80;
    server_name api.example.com;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl http2;
    server_name api.example.com;

    ssl_certificate     /etc/letsencrypt/live/api.example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/api.example.com/privkey.pem;

    # 单张图片 ≤5MB，multipart 开销留余量；JSON 上限由应用再限制
    client_max_body_size 6m;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 30s;
    }

    # 如果上传量增长，可让 Nginx 直接托管静态图片，并加缓存
    # location /uploads/ {
    #     alias /opt/campus-runner/data/uploads/;
    #     add_header Cache-Control "public, max-age=86400";
    # }
}
```

证书可用 Certbot/Let's Encrypt 或云厂商证书。部署后检查：

```bash
curl https://api.example.com/api/health
```

### 3.5 微信小程序后台配置

1. 后端域名必须已完成 ICP 备案，并使用 HTTPS（小程序只允许 HTTPS）。
2. 在微信公众平台 → 开发管理 → 开发设置 → 服务器域名中配置：
   - `request 合法域名`：`https://api.example.com`
   - `uploadFile 合法域名`：`https://api.example.com`
   - 如果小程序直接渲染后端图片，按平台要求配置对应的 `downloadFile` 域名（或在前端通过接口地址访问）
3. 把 `miniprogram/config.js` 的 `API_BASE`、`FILE_BASE` 改为 `https://api.example.com` 与 `https://api.example.com`。
4. H5 联调页如果不与 API 同源，需要把 H5 来源加入 `CORS_ORIGINS`；本仓库默认 `/web/` 与 API 同源，无需额外 CORS。

## 4. 数据与备份

- SQLite 数据库：`DB_PATH`（默认 `data/runner.db`），启用 WAL，会同时出现 `-wal` / `-shm` 文件。
- 上传文件：`UPLOAD_DIR`（默认 `data/uploads/`），不要放到临时目录。
- 备份建议使用 SQLite 在线备份 API，避免直接复制 WAL 中的不一致状态：

```bash
cd /opt/campus-runner
node -e "const D=require('better-sqlite3'); const db=new D('data/runner.db'); db.backup('backup/runner-'+Date.now()+'.db').then(()=>{console.log('backup ok'); db.close();});"
```

- 定期备份 `data/uploads/` 与数据库；恢复时先停服务，再放回文件。
- SQLite 单写者适合作业/小流量演示；如果订单写入并发增大，迁移到 MySQL 时使用相同的关系模式与事务边界。

## 5. 上线检查清单

- [x] 本地 `npm start` 可启动，健康检查 200（已实测）
- [x] `npm test` 27 项通过，`npm run e2e` 32 项通过（已实测）
- [x] 环境变量模板 `.env.example`；`.env` 已在 `.gitignore`
- [ ] 配置真实 `WX_APPID` / `WX_SECRET`（需要小程序管理员凭据）
- [ ] 购买/解析公网域名、完成 ICP 备案、配置 HTTPS 证书
- [ ] 在微信公众平台配置服务器域名白名单
- [ ] 生产库关闭 `DEMO_LOGIN`、`ALLOW_SELF_ROLE_SWITCH`、`SEED_DEMO_DATA`
- [ ] 配置数据库与上传目录的备份任务
- [ ] 用生产域名跑一次“发布 → 接单 → 完成 → 评价”真机链路

> 本项目已完成第 1~3 项及本地端到端联调。第 4~8 项涉及个人/学校的域名、服务器与微信管理员账号，本地环境没有相应凭据，**未实际执行**；操作步骤与配置已在上文给出，不能虚假声称已经上线公网。实验报告中也按此实际情况说明。
