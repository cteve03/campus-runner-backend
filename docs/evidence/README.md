# 测试与联调证据索引

本目录只记录实际跑出来的结果，不手写通过状态。

| 文件 | 内容 | 结果 |
| --- | --- | --- |
| `environment.txt` | 操作系统、Node、npm、Git、Python、Chrome、SQLite、依赖版本 | 本机实测环境 |
| `api-tests.txt` | `npm test` 完整输出（Node 内置 test runner） | 27 项通过，0 失败 |
| `e2e-integration.txt` | `npm run e2e` 控制台日志 | 32 项断言通过，0 页面错误、0 失败请求 |
| `e2e-integration.json` | 同一次联调的结构化结果 | 32 项 checks 全部 `ok: true` |
| `runtime-start.json` | 实际 `npm start` 后的健康检查、演示登录、列表、403 和 H5 页面响应 | 健康检查 200、DB connected、403 正确 |
| `defect-case.md` | 缺陷 D01（scope 大小写）与 D02（`/web` 重定向循环）的现象、原因、修复、回归 | 均已修复并补测试 |
| `../../提交材料/images/图4-接口测试结果.png` | 由 `api-tests.txt` 的真实输出渲染的证据图 | 27 项全部通过 |

相关截图：

- 图 1：后端架构与请求链路（`scripts/make_diagrams.py` 生成）
- 图 2：E-R 图（`scripts/make_diagrams.py` 生成）
- 图 3：订单状态机与权限边界（`scripts/make_diagrams.py` 生成）
- 图 5~图 13：实验四 H5 调试版访问实验五真实后端的联调截图（`scripts/e2e-integration.mjs` 生成）

复现方式：

```powershell
# 项目根目录
npm install
npm test
npm run e2e
npm run diagrams
npm run test-evidence
```

`npm test` 每个测试文件使用独立临时数据库；`npm run e2e` 使用临时数据库与上传目录，不会污染 `data/`。`npm run diagrams` 需要 Python 3 + Pillow，`npm run e2e` 需要本机 Chrome 或 Edge。
