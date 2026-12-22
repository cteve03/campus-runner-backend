# 缺陷与联调问题记录

> 以下两个问题都是本项目实际开发/联调过程中出现的，修复后均补了自动化回归。

## D01 订单列表首次联调返回 400：scope 参数被强制大写

**现象（本地首次冒烟测试）**

启动服务后调用：

```http
GET /api/orders?scope=published
Authorization: Bearer <token>
```

实际返回：

```json
{
  "code": "VALIDATION_ERROR",
  "message": "scope 只能是 published、accepted 或 hall"
}
```

同一个接口在实验四 Mock API 可以正常返回 200，因此属于后端实现与前端契约不一致。

**定位**

订单列表的查询参数校验最初复用了 `normalizeEnum`。这个函数会把所有枚举值统一转成大写（它原本用于 `PENDING` / `RUNNER` 这类值），但 `scope` 的契约是小写 `published | accepted | hall`。于是 `published` 被转成 `PUBLISHED` 后校验失败，所有列表请求都返回 400。

**修复**

`scope` 不再走大写枚举函数，单独转小写后按小写白名单校验；`status` 仍按大写枚举校验。修复后：

- `scope=published`、`scope=accepted`、`scope=hall` 均 200
- `scope=HALL` 也能识别为小写白名单内的 hall
- 非法 scope 仍返回 400

**回归**

- `T04`：验证三种 scope 与列表结果
- `T08`：验证 scope 非法值 400、分页、搜索、SQL 注入式查询

这个缺陷说明“共用校验函数”也有边界：同一个枚举校验器不一定适合所有参数。修复后订单列表成为完整联调的第一步验证。

## D02 访问 `/web/` 出现重定向循环

**现象**

把 H5 联调页托管到后端后，用 `fetch('/web/')` 访问页面时报告：

```text
Error: redirect count exceeded
```

浏览器会不断在 `/web` 与 `/web/` 之间跳转。

**定位**

Express 默认非严格路由匹配，`app.get('/web', ...)` 同时会匹配 `/web/`。当时为了让 `/web` 跳到 `/web/`，显式加了一条 `app.get('/web', (req,res) => res.redirect('/web/'))`，结果访问 `/web/` 也命中这条路由，又被重定向回自身，形成无限循环。

**修复**

删除显式的 `/web` 重定向路由，交给 `express.static` 托管 `/web/` 时自动完成目录补斜杠重定向（`/web` → 301 `/web/`）。修复后：

- `/web` → 301 `/web/`（只跳一次）
- `/web/` → 200 text/html
- `/shared/domain.js`、`/media/parcel.png` 可访问

**回归**

- `T27`：`/web` 301、`/web/` 200、共享契约 200、种子图片 200 且为 PNG
- `npm run e2e`：H5 从首页一路走通发布 → 接单 → 完成 → 评价 → 通知，32 项断言通过

这个缺陷属于框架路由匹配语义导致的联调问题，也说明为什么联调要检查“重定向后的最终页面”，不能只看接口返回码。
