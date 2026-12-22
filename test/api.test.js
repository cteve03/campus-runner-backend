'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const { startTestApp, PNG } = require('./helpers');

let ctx;
let call;
let tokens;
let uploaded;
let linUpload;
let createdOrder;
let wangOwnOrder;
let reviewableOrder;

async function createOrder(token, overrides) {
  const payload = Object.assign({
    type: 'DELIVER',
    pickup: '行政楼一楼',
    destination: '教学楼 B203',
    reward: '8.5',
    note: '接口测试订单',
    contact: '陈夏新 13800000001',
    images: []
  }, overrides);
  return call('/api/orders', { method: 'POST', token, body: payload });
}

test.before(async () => {
  ctx = await startTestApp();
  call = ctx.call;
  const names = {
    chen: 'demo:chen',
    lin: 'demo:lin',
    wang: 'demo:wang',
    zhao: 'demo:zhao',
    zhou: 'demo:zhou',
    admin: 'demo:admin'
  };
  tokens = {};
  for (const [name, code] of Object.entries(names)) {
    const session = await ctx.login(code);
    tokens[name] = session.token;
  }
});

test.after(async () => {
  if (ctx) await ctx.close();
});

test('T01 健康检查返回服务、数据库状态与共享契约', async () => {
  const result = await call('/api/health');
  assert.equal(result.status, 200);
  assert.equal(result.body.code, 0);
  assert.equal(result.body.data.status, 'ok');
  assert.equal(result.body.data.db, 'connected');
  assert.equal(result.body.data.name, 'chengfeng-runner-api');
  assert.deepEqual(result.body.data.contracts.types, ['PARCEL', 'BUY', 'DELIVER', 'OTHER']);
  assert.deepEqual(result.body.data.contracts.statuses, ['PENDING', 'ONGOING', 'COMPLETED', 'CANCELLED']);
  assert.deepEqual(result.body.data.contracts.roles, ['USER', 'RUNNER', 'ADMIN']);
});

test('T02 登录返回 JWT、用户与汇总，JWT 不携带可变角色', async () => {
  const login = await ctx.login('demo:chen');
  assert.ok(login.token.length > 40);
  assert.equal(login.user.id, 'u_chen');
  assert.equal(login.user.role, 'USER');
  assert.equal(login.user.openid, undefined);
  assert.equal(login.summary.publishedCount, 4);
  assert.equal(login.summary.acceptedCount, 0);
  assert.equal(login.summary.completedCount, 1);
  assert.equal(login.summary.pendingHallCount, 4);
  assert.equal(login.summary.unreadCount, 1);

  const payload = jwt.decode(login.token);
  assert.equal(payload.sub, 'u_chen');
  assert.equal(payload.typ, 'access');
  assert.equal(payload.role, undefined);
  assert.ok(payload.exp > payload.iat);

  const me = await call('/api/auth/me', { token: login.token });
  assert.equal(me.status, 200);
  assert.equal(me.body.data.user.nickname, '陈夏新');
  assert.equal(me.body.data.user.role, 'USER');

  const fallback = await ctx.login('a-real-wx-login-code-without-app-secret');
  assert.equal(fallback.user.id, 'u_chen');

  const missing = await call('/api/auth/login', { method: 'POST', body: {} });
  assert.equal(missing.status, 400);
  assert.equal(missing.body.code, 'VALIDATION_ERROR');
});

test('T03 未登录、无效 token 与不存在的接口', async () => {
  const noToken = await call('/api/orders?scope=published');
  assert.equal(noToken.status, 401);
  assert.equal(noToken.body.code, 'UNAUTHORIZED');

  const badToken = await call('/api/orders', { token: tokens.chen + 'tampered' });
  assert.equal(badToken.status, 401);
  assert.equal(badToken.body.code, 'UNAUTHORIZED');

  const badHeader = await call('/api/orders', { headers: { Authorization: 'Basic abc' } });
  assert.equal(badHeader.status, 401);

  const missingApi = await call('/api/not-real', { token: tokens.chen });
  assert.equal(missingApi.status, 404);
  assert.equal(missingApi.body.code, 'API_NOT_FOUND');

  const noTokenUpload = await call('/api/uploads', { method: 'POST' });
  assert.equal(noTokenUpload.status, 401);
});

test('T04 种子数据、列表范围与联系方式脱敏', async () => {
  const me = await call('/api/auth/me', { token: tokens.chen });
  assert.equal(me.body.data.summary.publishedCount, 4);
  assert.equal(me.body.data.summary.pendingHallCount, 4);

  const published = await call('/api/orders?scope=published&pageSize=10', { token: tokens.chen });
  assert.equal(published.status, 200);
  assert.equal(published.body.data.total, 4);
  assert.ok(published.body.data.items.every((item) => item.contact === '' && item.contactHidden === true));

  const completed = await call('/api/orders?scope=published&status=COMPLETED&pageSize=10', { token: tokens.chen });
  assert.equal(completed.body.data.total, 1);
  assert.equal(completed.body.data.items[0].status, 'COMPLETED');

  const hall = await call('/api/orders?scope=hall&pageSize=50', { token: tokens.chen });
  assert.equal(hall.status, 200);
  assert.equal(hall.body.data.total, 4);
  assert.ok(hall.body.data.items.every((item) => item.status === 'PENDING' && item.publisherId !== 'u_chen'));
  assert.ok(hall.body.data.items.every((item) => item.contactHidden && item.contact === ''));
  assert.match(hall.body.data.items[0].images[0], /^http:\/\/127\.0\.0\.1:\d+\/media\//);

  const ownDetail = await call('/api/orders/o_seed_own_pending', { token: tokens.chen });
  assert.equal(ownDetail.body.data.contactHidden, false);
  assert.match(ownDetail.body.data.contact, /13800000001/);

  const otherDetail = await call('/api/orders/o_seed_hall_parcel', { token: tokens.chen });
  assert.equal(otherDetail.body.data.contactHidden, true);
  assert.equal(otherDetail.body.data.contact, '');

  const adminDetail = await call('/api/orders/o_seed_hall_parcel', { token: tokens.admin });
  assert.equal(adminDetail.body.data.contactHidden, true);

  const missing = await call('/api/orders/nope', { token: tokens.chen });
  assert.equal(missing.status, 404);
  assert.equal(missing.body.code, 'ORDER_NOT_FOUND');
});

test('T05 图片上传：鉴权、魔数校验、落盘与访问', async () => {
  const anonymous = await call('/api/uploads', { method: 'POST' });
  assert.equal(anonymous.status, 401);

  const fakeForm = new FormData();
  fakeForm.append('file', new Blob(['not really a png'], { type: 'image/png' }), 'fake.png');
  const fake = await call('/api/uploads', { method: 'POST', token: tokens.chen, form: fakeForm });
  assert.equal(fake.status, 400);
  assert.equal(fake.body.code, 'UNSUPPORTED_IMAGE');

  const good = await ctx.uploadPng(tokens.chen, 'parcel-demo.png');
  assert.equal(good.status, 200);
  uploaded = good.body.data;
  assert.match(uploaded.path, /^\/uploads\/img_\d+_[a-f0-9]+\.png$/);
  assert.equal(uploaded.contentType, 'image/png');
  assert.equal(uploaded.size, PNG.length);
  assert.equal(uploaded.url, ctx.base + uploaded.path);

  const imageResponse = await fetch(uploaded.url);
  assert.equal(imageResponse.status, 200);
  assert.equal(imageResponse.headers.get('content-type'), 'image/png');
  assert.equal(imageResponse.headers.get('x-content-type-options'), 'nosniff');
  const bytes = Buffer.from(await imageResponse.arrayBuffer());
  assert.equal(bytes.equals(PNG), true);

  const linImage = await ctx.uploadPng(tokens.lin, 'lin.png');
  assert.equal(linImage.status, 200);
  linUpload = linImage.body.data;

  const wrongField = new FormData();
  wrongField.append('image', new Blob([PNG], { type: 'image/png' }), 'wrong.png');
  const wrong = await call('/api/uploads', { method: 'POST', token: tokens.chen, form: wrongField });
  assert.equal(wrong.status, 400);
  assert.equal(wrong.body.code, 'VALIDATION_ERROR');
});

test('T06 发布订单成功：201、初始 PENDING、图片与联系方式可见', async () => {
  const payload = {
    type: 'DELIVER',
    pickup: '行政楼一楼',
    destination: '教学楼 B203',
    reward: '8.5',
    note: '接口测试订单',
    contact: '陈夏新 13800000001',
    images: [uploaded.url]
  };
  const result = await call('/api/orders', { method: 'POST', token: tokens.chen, body: payload });
  assert.equal(result.status, 201);
  assert.equal(result.body.code, 0);
  createdOrder = result.body.data;
  assert.match(createdOrder.id, /^o_[a-f0-9]+$/);
  assert.match(createdOrder.orderNo, /^PT\d{8}-\d{4}$/);
  assert.equal(createdOrder.status, 'PENDING');
  assert.equal(createdOrder.publisherId, 'u_chen');
  assert.equal(createdOrder.runnerId, null);
  assert.equal(createdOrder.reward, 8.5);
  assert.equal(createdOrder.typeLabel, '代送物品');
  assert.equal(createdOrder.title, '代送物品｜行政楼一楼 → 教学楼 B203');
  assert.equal(createdOrder.contact, '陈夏新 13800000001');
  assert.equal(createdOrder.contactHidden, false);
  assert.deepEqual(createdOrder.images, [uploaded.url]);

  const orderRow = ctx.app.locals.db.prepare('SELECT * FROM orders WHERE id = ?').get(createdOrder.id);
  assert.equal(orderRow.status, 'PENDING');
  assert.equal(orderRow.reward_cents, 850);
  const images = ctx.app.locals.db.prepare('SELECT path FROM order_images WHERE order_id = ?').all(createdOrder.id);
  assert.deepEqual(images.map((item) => item.path), [uploaded.path]);
  const takes = ctx.app.locals.db.prepare('SELECT COUNT(*) AS count FROM take_records WHERE order_id = ?').get(createdOrder.id);
  assert.equal(takes.count, 0);

  const asLin = await call('/api/orders/' + createdOrder.id, { token: tokens.lin });
  assert.equal(asLin.body.data.contactHidden, true);
  assert.equal(asLin.body.data.contact, '');

  const hall = await call('/api/orders?scope=hall&pageSize=50', { token: tokens.lin });
  assert.equal(hall.body.data.total, 5);
  assert.ok(hall.body.data.items.some((item) => item.id === createdOrder.id));
});

test('T07 发布参数校验：必填、金额、图片数量、来源与归属', async () => {
  const missing = await createOrder(tokens.chen, { destination: '' });
  assert.equal(missing.status, 400);
  assert.equal(missing.body.code, 'VALIDATION_ERROR');

  const negative = await createOrder(tokens.chen, { reward: -1 });
  assert.equal(negative.status, 400);

  const zero = await createOrder(tokens.chen, { reward: 0 });
  assert.equal(zero.status, 400);

  const tooMany = await createOrder(tokens.chen, {
    images: [uploaded.url, uploaded.url, uploaded.url, uploaded.url]
  });
  assert.equal(tooMany.status, 400);
  assert.match(tooMany.body.message, /3 张/);

  const external = await createOrder(tokens.chen, {
    images: ['https://evil.example/media/parcel.png']
  });
  assert.equal(external.status, 400);
  assert.match(external.body.message, /图片/);

  const otherOwner = await createOrder(tokens.chen, { images: [linUpload.url] });
  assert.equal(otherOwner.status, 400);
  assert.match(otherOwner.body.message, /自己上传/);

  const absent = await createOrder(tokens.chen, { images: ['/uploads/not-exist.png'] });
  assert.equal(absent.status, 400);

  const notObject = await call('/api/orders', {
    method: 'POST',
    token: tokens.chen,
    rawBody: '[]',
    contentType: 'application/json'
  });
  assert.equal(notObject.status, 400);

  const published = await call('/api/orders?scope=published&pageSize=50', { token: tokens.chen });
  assert.equal(published.body.data.total, 5);
});

test('T08 分页、搜索、排序与查询参数校验', async () => {
  const first = await call('/api/orders?scope=hall&page=1&pageSize=2', { token: tokens.lin });
  const second = await call('/api/orders?scope=hall&page=2&pageSize=2', { token: tokens.lin });
  assert.equal(first.status, 200);
  assert.equal(first.body.data.total, 5);
  assert.equal(first.body.data.items.length, 2);
  assert.equal(first.body.data.hasMore, true);
  assert.equal(second.body.data.items.length, 2);
  assert.equal(second.body.data.hasMore, true);
  assert.notEqual(first.body.data.items[0].id, second.body.data.items[0].id);

  const search = await call('/api/orders?scope=published&q=' + encodeURIComponent('快递'), { token: tokens.chen });
  assert.equal(search.status, 200);
  assert.ok(search.body.data.total >= 1);
  assert.ok(search.body.data.items.every((item) => item.title.includes('快递')));

  const injection = await call('/api/orders?scope=published&q=' + encodeURIComponent("' OR 1=1 --"), { token: tokens.chen });
  assert.equal(injection.status, 200);
  assert.equal(injection.body.data.total, 0);

  const wildcard = await call('/api/orders?scope=published&q=%25', { token: tokens.chen });
  assert.equal(wildcard.status, 200);
  assert.equal(wildcard.body.data.total, 0);

  const badStatus = await call('/api/orders?scope=published&status=NOPE', { token: tokens.chen });
  assert.equal(badStatus.status, 400);
  const badScope = await call('/api/orders?scope=mine', { token: tokens.chen });
  assert.equal(badScope.status, 400);
  const badPage = await call('/api/orders?scope=published&page=abc', { token: tokens.chen });
  assert.equal(badPage.status, 400);
  const clamps = await call('/api/orders?scope=published&pageSize=100', { token: tokens.chen });
  assert.equal(clamps.status, 200);
  assert.equal(clamps.body.data.pageSize, 50);
  const longSearch = await call('/api/orders?scope=published&q=' + encodeURIComponent('长'.repeat(61)), { token: tokens.chen });
  assert.equal(longSearch.status, 400);
});

test('T09 角色边界：普通用户不能接单，跑腿员不能接自己的单', async () => {
  const asUser = await call('/api/orders/' + createdOrder.id + '/accept', { method: 'POST', token: tokens.lin });
  assert.equal(asUser.status, 403);
  assert.equal(asUser.body.code, 'FORBIDDEN_ROLE');

  const own = await createOrder(tokens.wang, {
    type: 'PARCEL',
    pickup: '东区菜鸟驿站',
    destination: '6 号宿舍楼 204',
    reward: 5,
    contact: '王浩 13800002233'
  });
  assert.equal(own.status, 201);
  wangOwnOrder = own.body.data;

  const ownAccept = await call('/api/orders/' + wangOwnOrder.id + '/accept', { method: 'POST', token: tokens.wang });
  assert.equal(ownAccept.status, 403);
  assert.equal(ownAccept.body.code, 'OWN_ORDER');

  const takeRecords = ctx.app.locals.db.prepare('SELECT COUNT(*) AS count FROM take_records WHERE order_id = ?').get(wangOwnOrder.id);
  assert.equal(takeRecords.count, 0);
});

test('T10 身份切换后旧 token 立即按数据库角色生效，拒绝自行提权', async () => {
  const switched = await call('/api/auth/role', {
    method: 'PATCH',
    token: tokens.lin,
    body: { role: 'RUNNER' }
  });
  assert.equal(switched.status, 200);
  assert.equal(switched.body.data.user.role, 'RUNNER');

  const me = await call('/api/auth/me', { token: tokens.lin });
  assert.equal(me.body.data.user.role, 'RUNNER');

  const accepted = await call('/api/orders/' + wangOwnOrder.id + '/accept', { method: 'POST', token: tokens.lin });
  assert.equal(accepted.status, 200);
  assert.equal(accepted.body.data.status, 'ONGOING');
  assert.equal(accepted.body.data.runnerId, 'u_lin');

  const invalidRole = await call('/api/auth/role', {
    method: 'PATCH',
    token: tokens.lin,
    body: { role: 'ADMIN' }
  });
  assert.equal(invalidRole.status, 400);

  const back = await call('/api/auth/role', {
    method: 'PATCH',
    token: tokens.lin,
    body: { role: 'USER' }
  });
  assert.equal(back.status, 200);
  assert.equal(back.body.data.user.role, 'USER');
  const meAgain = await call('/api/auth/me', { token: tokens.lin });
  assert.equal(meAgain.body.data.user.role, 'USER');

  const adminSwitch = await call('/api/auth/role', {
    method: 'PATCH',
    token: tokens.admin,
    body: { role: 'RUNNER' }
  });
  assert.equal(adminSwitch.status, 403);
  assert.equal(adminSwitch.body.code, 'FORBIDDEN_ROLE');
});

test('T11 跑腿员接单成功：状态、take_records、通知同事务写入', async () => {
  const accepted = await call('/api/orders/' + createdOrder.id + '/accept', { method: 'POST', token: tokens.wang });
  assert.equal(accepted.status, 200);
  assert.equal(accepted.body.data.status, 'ONGOING');
  assert.equal(accepted.body.data.runnerId, 'u_wang');
  assert.ok(accepted.body.data.acceptedAt);
  assert.equal(accepted.body.data.contactHidden, false);
  assert.equal(accepted.body.data.contact, '陈夏新 13800000001');

  const take = ctx.app.locals.db.prepare(`
    SELECT order_id AS orderId, taker_id AS takerId, taken_at AS takenAt, finished_at AS finishedAt
    FROM take_records WHERE order_id = ?
  `).get(createdOrder.id);
  assert.equal(take.takerId, 'u_wang');
  assert.ok(take.takenAt);
  assert.equal(take.finishedAt, null);

  const notification = ctx.app.locals.db.prepare(`
    SELECT * FROM notifications WHERE order_id = ? AND type = 'ORDER_ACCEPTED'
  `).get(createdOrder.id);
  assert.equal(notification.user_id, 'u_chen');
  assert.match(notification.text, /王浩 接下了你的订单/);

  const chenSummary = await call('/api/auth/me', { token: tokens.chen });
  assert.ok(chenSummary.body.data.summary.unreadCount >= 2);

  const outsiderDetail = await call('/api/orders/' + createdOrder.id, { token: tokens.zhao });
  assert.equal(outsiderDetail.status, 403);
  assert.equal(outsiderDetail.body.code, 'FORBIDDEN_VIEW');
});

test('T12 重复接单返回 409，不产生第二条接单记录', async () => {
  const again = await call('/api/orders/' + createdOrder.id + '/accept', { method: 'POST', token: tokens.zhao });
  assert.equal(again.status, 409);
  assert.equal(again.body.code, 'ORDER_STATE_CONFLICT');
  const count = ctx.app.locals.db.prepare('SELECT COUNT(*) AS count FROM take_records WHERE order_id = ?').get(createdOrder.id);
  assert.equal(count.count, 1);
});

test('T13 完成权限：非接单跑腿员、非跑腿员被拒绝；接单者完成后写入 finished_at', async () => {
  const wrongRunner = await call('/api/orders/' + createdOrder.id + '/complete', { method: 'POST', token: tokens.zhao });
  assert.equal(wrongRunner.status, 403);
  assert.equal(wrongRunner.body.code, 'FORBIDDEN_RUNNER');

  const wrongRole = await call('/api/orders/' + createdOrder.id + '/complete', { method: 'POST', token: tokens.chen });
  assert.equal(wrongRole.status, 403);
  assert.equal(wrongRole.body.code, 'FORBIDDEN_ROLE');

  const completed = await call('/api/orders/' + createdOrder.id + '/complete', { method: 'POST', token: tokens.wang });
  assert.equal(completed.status, 200);
  assert.equal(completed.body.data.status, 'COMPLETED');
  assert.ok(completed.body.data.completedAt);
  reviewableOrder = completed.body.data;

  const take = ctx.app.locals.db.prepare('SELECT finished_at AS finishedAt FROM take_records WHERE order_id = ?').get(createdOrder.id);
  assert.ok(take.finishedAt);

  const notification = ctx.app.locals.db.prepare(`
    SELECT * FROM notifications WHERE order_id = ? AND type = 'ORDER_COMPLETED'
  `).get(createdOrder.id);
  assert.equal(notification.user_id, 'u_chen');
  assert.match(notification.text, /王浩 已完成你的订单/);

  const chenSummary = await call('/api/auth/me', { token: tokens.chen });
  assert.ok(chenSummary.body.data.summary.completedCount >= 2);
});

test('T14 非法状态跃迁：已完成订单再接单、再完成、再取消均为 409', async () => {
  const accept = await call('/api/orders/' + createdOrder.id + '/accept', { method: 'POST', token: tokens.zhao });
  assert.equal(accept.status, 409);
  const complete = await call('/api/orders/' + createdOrder.id + '/complete', { method: 'POST', token: tokens.wang });
  assert.equal(complete.status, 409);
  const cancel = await call('/api/orders/' + createdOrder.id + '/cancel', { method: 'POST', token: tokens.chen });
  assert.equal(cancel.status, 409);
  assert.equal(accept.body.code, 'ORDER_STATE_CONFLICT');
  assert.equal(complete.body.code, 'ORDER_STATE_CONFLICT');
  assert.equal(cancel.body.code, 'ORDER_STATE_CONFLICT');
});

test('T15 取消权限与状态：仅发布者、仅待接单；取消后不可再接单', async () => {
  const wrongPublisher = await call('/api/orders/o_seed_own_pending/cancel', { method: 'POST', token: tokens.wang });
  assert.equal(wrongPublisher.status, 403);
  assert.equal(wrongPublisher.body.code, 'FORBIDDEN_PUBLISHER');

  const cancel = await call('/api/orders/o_seed_own_pending/cancel', { method: 'POST', token: tokens.chen });
  assert.equal(cancel.status, 200);
  assert.equal(cancel.body.data.status, 'CANCELLED');
  assert.ok(cancel.body.data.cancelledAt);

  const cancelAgain = await call('/api/orders/o_seed_own_pending/cancel', { method: 'POST', token: tokens.chen });
  assert.equal(cancelAgain.status, 409);
  const acceptCancelled = await call('/api/orders/o_seed_own_pending/accept', { method: 'POST', token: tokens.zhao });
  assert.equal(acceptCancelled.status, 409);

  const ongoingCancel = await call('/api/orders/' + wangOwnOrder.id + '/cancel', { method: 'POST', token: tokens.wang });
  assert.equal(ongoingCancel.status, 409);
  assert.equal(ongoingCancel.body.code, 'ORDER_STATE_CONFLICT');

  const takeCount = ctx.app.locals.db.prepare('SELECT COUNT(*) AS count FROM take_records WHERE order_id = ?').get('o_seed_own_pending');
  assert.equal(takeCount.count, 0);
});

test('T16 管理接口：普通用户 403，管理员可看统计，管理员不能发布订单', async () => {
  const denied = await call('/api/admin/stats', { token: tokens.chen });
  assert.equal(denied.status, 403);
  assert.equal(denied.body.code, 'FORBIDDEN_ROLE');

  const stats = await call('/api/admin/stats', { token: tokens.admin });
  assert.equal(stats.status, 200);
  assert.equal(stats.body.data.totalUsers, 6);
  assert.equal(stats.body.data.admins, 1);
  assert.ok(stats.body.data.totalOrders >= 10);
  assert.ok(stats.body.data.ordersByStatus.PENDING >= 1);
  assert.equal(stats.body.data.completedOrders, stats.body.data.ordersByStatus.COMPLETED);
  assert.equal(typeof stats.body.data.completedReward, 'number');

  const adminPublish = await createOrder(tokens.admin);
  assert.equal(adminPublish.status, 403);
  assert.equal(adminPublish.body.code, 'FORBIDDEN_ROLE');
});

test('T17 评价边界：仅已完成订单的发布者可评价，评分与内容被校验', async () => {
  const runner = await call('/api/orders/' + createdOrder.id + '/review', {
    method: 'POST',
    token: tokens.wang,
    body: { score: 5, comment: '跑腿员不能评价' }
  });
  assert.equal(runner.status, 403);
  assert.equal(runner.body.code, 'FORBIDDEN_PUBLISHER');

  const outsider = await call('/api/orders/' + createdOrder.id + '/review', {
    method: 'POST',
    token: tokens.lin,
    body: { score: 5, comment: '与我无关' }
  });
  assert.equal(outsider.status, 403);

  const badScore = await call('/api/orders/' + createdOrder.id + '/review', {
    method: 'POST',
    token: tokens.chen,
    body: { score: 6, comment: '超范围' }
  });
  assert.equal(badScore.status, 400);

  const badComment = await call('/api/orders/' + createdOrder.id + '/review', {
    method: 'POST',
    token: tokens.chen,
    body: { score: 4, comment: '长'.repeat(201) }
  });
  assert.equal(badComment.status, 400);

  const notCompleted = await call('/api/orders/' + wangOwnOrder.id + '/review', {
    method: 'POST',
    token: tokens.wang,
    body: { score: 5, comment: '订单还在进行中' }
  });
  assert.equal(notCompleted.status, 409);
  assert.equal(notCompleted.body.code, 'ORDER_STATE_CONFLICT');
});

test('T18 发布者评价成功：只追加评价记录、保持 COMPLETED、通知跑腿员', async () => {
  const review = await call('/api/orders/' + createdOrder.id + '/review', {
    method: 'POST',
    token: tokens.chen,
    body: { score: 4, comment: '接单快，沟通顺利' }
  });
  assert.equal(review.status, 200);
  assert.equal(review.body.data.status, 'COMPLETED');
  assert.equal(review.body.data.reviews.length, 1);
  assert.equal(review.body.data.reviews[0].userId, 'u_chen');
  assert.equal(review.body.data.reviews[0].role, 'USER');
  assert.equal(review.body.data.reviews[0].score, 4);
  assert.equal(review.body.data.reviews[0].comment, '接单快，沟通顺利');

  const duplicate = await call('/api/orders/' + createdOrder.id + '/review', {
    method: 'POST',
    token: tokens.chen,
    body: { score: 5, comment: '再评一次' }
  });
  assert.equal(duplicate.status, 409);
  assert.equal(duplicate.body.code, 'ALREADY_REVIEWED');

  const notification = ctx.app.locals.db.prepare(`
    SELECT * FROM notifications WHERE order_id = ? AND type = 'ORDER_REVIEWED'
  `).get(createdOrder.id);
  assert.equal(notification.user_id, 'u_wang');
  assert.match(notification.text, /评价了你的跑腿服务/);
  assert.equal(review.body.data.reviews[0].orderId, createdOrder.id);
});

test('T19 消息通知：只返回本人消息、未读数正确、全部已读可重复调用', async () => {
  const list = await call('/api/notifications?pageSize=20', { token: tokens.chen });
  assert.equal(list.status, 200);
  assert.ok(list.body.data.items.length >= 2);
  assert.ok(list.body.data.items.every((item) => item.userId === undefined));
  assert.ok(list.body.data.items.some((item) => item.type === 'ORDER_ACCEPTED'));
  assert.ok(list.body.data.items.some((item) => item.type === 'ORDER_COMPLETED'));
  assert.ok(list.body.data.items.every((item) => item.orderTitle && item.orderStatus));
  assert.ok(list.body.data.unreadCount >= 2);

  const read = await call('/api/notifications/read', { method: 'POST', token: tokens.chen });
  assert.equal(read.status, 200);
  assert.ok(read.body.data.marked >= 2);
  assert.equal(read.body.data.unreadCount, 0);

  const summary = await call('/api/auth/me', { token: tokens.chen });
  assert.equal(summary.body.data.summary.unreadCount, 0);

  const secondRead = await call('/api/notifications/read', { method: 'POST', token: tokens.chen });
  assert.equal(secondRead.body.data.marked, 0);

  const wangList = await call('/api/notifications?pageSize=20', { token: tokens.wang });
  assert.ok(wangList.body.data.items.some((item) => item.type === 'ORDER_REVIEWED'));
});

test('T20 并发接单：同一订单只有一名跑腿员成功，事务保持唯一接单记录', async () => {
  const pending = await createOrder(tokens.chen, {
    type: 'OTHER',
    pickup: '打印店',
    destination: '图书馆',
    reward: 4,
    note: '并发接单测试'
  });
  assert.equal(pending.status, 201);
  const id = pending.body.data.id;

  const [first, second] = await Promise.all([
    call('/api/orders/' + id + '/accept', { method: 'POST', token: tokens.zhao }),
    call('/api/orders/' + id + '/accept', { method: 'POST', token: tokens.zhou })
  ]);
  const statuses = [first.status, second.status].sort((a, b) => a - b);
  assert.deepEqual(statuses, [200, 409]);

  const takeCount = ctx.app.locals.db.prepare('SELECT COUNT(*) AS count FROM take_records WHERE order_id = ?').get(id);
  assert.equal(takeCount.count, 1);
  const notifications = ctx.app.locals.db.prepare(`
    SELECT COUNT(*) AS count FROM notifications WHERE order_id = ? AND type = 'ORDER_ACCEPTED'
  `).get(id);
  assert.equal(notifications.count, 1);
});

test('T21 错误统一处理与安全响应头：非法 JSON、404、无技术细节', async () => {
  const badJson = await call('/api/auth/login', {
    method: 'POST',
    rawBody: '{"code":',
    contentType: 'application/json'
  });
  assert.equal(badJson.status, 400);
  assert.equal(badJson.body.code, 'BAD_JSON');
  assert.equal(typeof badJson.body.message, 'string');
  assert.equal(badJson.body.stack, undefined);
  assert.doesNotMatch(JSON.stringify(badJson.body), /SyntaxError|node_modules|at JSON/i);

  const missing = await call('/api/no-such-endpoint', { token: tokens.chen });
  assert.equal(missing.status, 404);
  assert.equal(missing.body.code, 'API_NOT_FOUND');

  const health = await call('/api/health');
  assert.equal(health.headers.get('x-powered-by'), null);
  assert.equal(health.headers.get('x-content-type-options'), 'nosniff');
  assert.match(health.headers.get('content-security-policy') || '', /default-src 'self'/);
  assert.equal(health.headers.get('cache-control'), 'no-store');

  const me = await call('/api/auth/me', { token: tokens.chen });
  assert.equal(me.body.data.user.openid, undefined);
  assert.doesNotMatch(JSON.stringify(me.body), /openid|jwtSecret|password/i);

  assert.equal(typeof reviewableOrder.reviews, 'object');
});
