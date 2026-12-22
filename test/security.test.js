'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { startTestApp, PNG } = require('./helpers');

let ctx;
let call;
let tokens;

async function createOrder(token, overrides) {
  const body = Object.assign({
    type: 'OTHER',
    pickup: '打印店',
    destination: '图书馆一楼',
    reward: 3.5,
    note: '安全测试订单',
    contact: '陈夏新 13800000001',
    images: []
  }, overrides);
  return call('/api/orders', { method: 'POST', token, body });
}

test.before(async () => {
  ctx = await startTestApp();
  call = ctx.call;
  tokens = {
    chen: (await ctx.login('demo:chen')).token,
    wang: (await ctx.login('demo:wang')).token
  };
});

test.after(async () => {
  if (ctx) await ctx.close();
});

test('T22 上传安全：超大文件 413、缺文件 400、静态目录不可穿越', async () => {
  const big = Buffer.concat([PNG, Buffer.alloc(5 * 1024 * 1024)]);
  const form = new FormData();
  form.append('file', new Blob([big], { type: 'image/png' }), 'too-big.png');
  const tooBig = await call('/api/uploads', { method: 'POST', token: tokens.chen, form });
  assert.equal(tooBig.status, 413);
  assert.equal(tooBig.body.code, 'FILE_TOO_LARGE');

  const emptyForm = new FormData();
  const missing = await call('/api/uploads', { method: 'POST', token: tokens.chen, form: emptyForm });
  assert.equal(missing.status, 400);
  assert.equal(missing.body.code, 'VALIDATION_ERROR');

  const traversalOne = await call('/uploads/%2e%2e%2f%2e%2e%2fpackage.json');
  assert.equal(traversalOne.status, 404);
  const traversalTwo = await call('/uploads/..%5c..%5cpackage.json');
  assert.equal(traversalTwo.status, 404);

  const getUpload = await call('/uploads/does-not-exist.png');
  assert.equal(getUpload.status, 404);
});

test('T23 事务回滚与未知异常：通知写入失败时接单整体回滚，响应不泄露 SQL/堆栈', async () => {
  const pending = await createOrder(tokens.chen);
  assert.equal(pending.status, 201);
  const id = pending.body.data.id;

  const db = ctx.app.locals.db;
  db.exec(`
    CREATE TRIGGER fail_accept_notification
    BEFORE INSERT ON notifications
    WHEN NEW.type = 'ORDER_ACCEPTED' AND NEW.order_id = '${id}'
    BEGIN
      SELECT RAISE(ABORT, 'simulated notification failure');
    END;
  `);

  const failed = await call('/api/orders/' + id + '/accept', { method: 'POST', token: tokens.wang });
  assert.equal(failed.status, 500);
  assert.equal(failed.body.code, 'INTERNAL_ERROR');
  assert.equal(failed.body.message, '服务器开小差了，请稍后再试');
  assert.equal(failed.body.stack, undefined);
  assert.doesNotMatch(JSON.stringify(failed.body), /SQLITE|simulated|trigger|notification|node_modules/i);

  const orderAfter = db.prepare('SELECT status, runner_id AS runnerId, accepted_at AS acceptedAt FROM orders WHERE id = ?').get(id);
  assert.deepEqual(orderAfter, { status: 'PENDING', runnerId: null, acceptedAt: null });
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM take_records WHERE order_id = ?').get(id).count, 0);
  assert.equal(
    db.prepare("SELECT COUNT(*) AS count FROM notifications WHERE order_id = ? AND type = 'ORDER_ACCEPTED'").get(id).count,
    0
  );

  db.exec('DROP TRIGGER fail_accept_notification');
  const retried = await call('/api/orders/' + id + '/accept', { method: 'POST', token: tokens.wang });
  assert.equal(retried.status, 200);
  assert.equal(retried.body.data.status, 'ONGOING');
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM take_records WHERE order_id = ?').get(id).count, 1);
});

test('T24 数据持久化：关闭服务后重启，订单仍可查询', async () => {
  const outer = fs.mkdtempSync(path.join(os.tmpdir(), 'chengfeng-persist-'));
  const dbPath = path.join(outer, 'runner.db');
  const uploadDir = path.join(outer, 'uploads');
  const first = await startTestApp({ dbPath, uploadDir });
  let title;
  let orderId;
  try {
    const session = await first.login('demo:chen');
    const created = await first.call('/api/orders', {
      method: 'POST',
      token: session.token,
      body: {
        type: 'PARCEL',
        pickup: '重启测试取件点',
        destination: '重启测试送达点',
        reward: '6.6',
        note: '持久化验证',
        contact: '陈夏新 13800000001',
        images: []
      }
    });
    assert.equal(created.status, 201);
    title = created.body.data.title;
    orderId = created.body.data.id;
  } finally {
    await first.close();
  }

  const second = await startTestApp({ dbPath, uploadDir });
  try {
    const session = await second.login('demo:lin');
    const listed = await second.call('/api/orders?scope=hall&pageSize=50', { token: session.token });
    assert.equal(listed.status, 200);
    const found = listed.body.data.items.find((item) => item.id === orderId);
    assert.ok(found);
    assert.equal(found.title, title);
    assert.match(title, /重启测试取件点/);
    const me = await second.call('/api/auth/me', { token: session.token });
    assert.equal(me.body.data.summary.publishedCount, 1);
  } finally {
    await second.close();
    fs.rmSync(outer, { recursive: true, force: true });
  }
});

test('T25 接口限流：登录接口超过阈值返回 429 且错误格式统一', async () => {
  const limited = await startTestApp({
    rateLimit: true,
    generalRateMax: 1000,
    loginRateMax: 3,
    uploadRateMax: 1000
  });
  try {
    const statuses = [];
    for (let i = 0; i < 4; i += 1) {
      const result = await limited.call('/api/auth/login', {
        method: 'POST',
        body: { code: 'demo:chen' }
      });
      statuses.push(result.status);
      if (result.status === 429) {
        assert.equal(result.body.code, 'RATE_LIMITED');
        assert.match(result.body.message, /频繁/);
      }
    }
    assert.deepEqual(statuses.slice(0, 3), [200, 200, 200]);
    assert.equal(statuses[3], 429);
  } finally {
    await limited.close();
  }
});

test('T26 生产化开关：关闭自选角色后切换身份返回 403', async () => {
  const locked = await startTestApp({ allowSelfRoleSwitch: false });
  try {
    const session = await locked.login('demo:chen');
    const result = await locked.call('/api/auth/role', {
      method: 'PATCH',
      token: session.token,
      body: { role: 'RUNNER' }
    });
    assert.equal(result.status, 403);
    assert.equal(result.body.code, 'ROLE_SWITCH_DISABLED');
  } finally {
    await locked.close();
  }
});

test('T27 H5 联调入口、共享契约与种子图片可访问', async () => {
  const redirect = await call('/web', { redirect: 'manual' });
  assert.equal(redirect.status, 301);
  assert.equal(redirect.headers.get('location'), '/web/');

  const page = await call('/web/');
  assert.equal(page.status, 200);
  assert.match(page.headers.get('content-type'), /text\/html/);
  assert.match(page.body, /橙风跑腿/);

  const domainJs = await call('/shared/domain.js');
  assert.equal(domainJs.status, 200);
  assert.match(domainJs.body, /ErrandDomain/);

  const image = await call('/media/parcel.png', { binary: true });
  assert.equal(image.status, 200);
  assert.equal(image.headers.get('content-type'), 'image/png');
  assert.deepEqual(image.body.subarray(0, 8), Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
});
