#!/usr/bin/env node
/**
 * 实验五联调脚本：真实 Express 后端 + 实验四 H5 调试版（同一 /api 契约）。
 * 两个会话：林小雨发布需求（普通用户）→ 陈夏新切换跑腿员接单并完成 → 林小雨评价并查看通知。
 * 产物：提交材料/images/图4~图12 的 H5 联调截图、docs/evidence/e2e-integration.{txt,json}
 */
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from '../src/app.js';

const __filename = fileURLToPath(import.meta.url);
const ROOT = path.resolve(path.dirname(__filename), '..');
const IMAGE_DIR = path.join(ROOT, '提交材料', 'images');
const EVIDENCE_DIR = path.join(ROOT, 'docs', 'evidence');
const SEED_IMAGE = path.join(ROOT, 'seed', 'media', 'parcel.png');
fs.mkdirSync(IMAGE_DIR, { recursive: true });
fs.mkdirSync(EVIDENCE_DIR, { recursive: true });

const chromeCandidates = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe'
].filter(Boolean);
const executablePath = chromeCandidates.find((candidate) => fs.existsSync(candidate));
if (!executablePath) {
  console.error('未找到 Chrome / Edge，可通过 CHROME_PATH 指定。');
  process.exit(2);
}

const logs = [];
const checks = [];
const consoleErrors = [];
const pageErrors = [];
const failedRequests = [];

function log(message) {
  logs.push(message);
  console.log(message);
}

function check(name, condition, detail) {
  if (!condition) {
    const message = '断言失败：' + name + (detail ? '：' + detail : '');
    logs.push(message);
    throw new Error(message);
  }
  checks.push({ name, ok: true });
  log('  ✓ ' + name);
}

async function toastGone(page) {
  await page.waitForFunction(() => !document.querySelector('.toast.show'), null, { timeout: 5000 }).catch(() => {});
}

async function screenshot(page, name, note) {
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(IMAGE_DIR, name), fullPage: false });
  log('  截图：' + name + ' · ' + note);
}

async function screenshotTall(page, name, maxHeight, note) {
  const original = page.viewportSize();
  const contentHeight = await page.evaluate(() => document.getElementById('app-main').scrollHeight + 150);
  const height = Math.min(maxHeight, Math.max(844, contentHeight));
  await page.setViewportSize({ width: original.width, height });
  await page.evaluate(() => {
    const main = document.getElementById('app-main');
    if (main) main.scrollTop = 0;
  });
  await page.waitForTimeout(350);
  await page.screenshot({ path: path.join(IMAGE_DIR, name), fullPage: false });
  log('  截图：' + name + ' · ' + note + '（高 ' + height + '）');
  await page.setViewportSize({ width: original.width, height: original.height });
  await page.waitForTimeout(150);
}

function attachDiagnostics(page, label) {
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push('[' + label + '] ' + message.text());
  });
  page.on('pageerror', (error) => pageErrors.push('[' + label + '] ' + error.message));
  page.on('requestfailed', (request) => {
    failedRequests.push('[' + label + '] ' + request.url() + ' :: ' + (request.failure() && request.failure().errorText));
  });
}

async function newMobileContext(browser, token) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    locale: 'zh-CN'
  });
  if (token) {
    await context.addInitScript(({ value }) => {
      localStorage.setItem('cf_runner_token_v1', value);
      localStorage.removeItem('cf_runner_logged_out_v1');
    }, { value: token });
  }
  const page = await context.newPage();
  return { context, page };
}

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'chengfeng-backend-e2e-'));
const dbPath = path.join(tempDir, 'runner.db');
const uploadDir = path.join(tempDir, 'uploads');
const app = createApp({
  dbPath,
  uploadDir,
  nodeEnv: 'test',
  jwtSecret: 'e2e-secret-0123456789abcdefghijklmnopqrstuvwxyz-ABCDEFG',
  demoLogin: true,
  allowSelfRoleSwitch: true,
  rateLimit: false,
  quiet: true
});
const server = await new Promise((resolve, reject) => {
  const listening = app.listen(0, '127.0.0.1', () => resolve(listening));
  listening.once('error', reject);
});
const baseUrl = 'http://127.0.0.1:' + server.address().port;
let browser = null;

async function apiLogin(code) {
  const response = await fetch(baseUrl + '/api/auth/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ code })
  });
  if (response.status !== 200) throw new Error('登录失败：' + code + ' ' + response.status);
  return response.json();
}

async function apiGet(pathname, token) {
  const response = await fetch(baseUrl + pathname, {
    headers: { Authorization: 'Bearer ' + token }
  });
  return { status: response.status, body: await response.json() };
}

const startedAt = new Date();
let orderId = null;
let orderTitle = null;

try {
  const linSession = await apiLogin('demo:lin');
  log('后端：' + baseUrl);
  log('1. 陈夏新（普通用户）自动登录与首页');
  browser = await chromium.launch({
    executablePath,
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--font-render-hinting=none']
  });

  const chen = await newMobileContext(browser, null);
  attachDiagnostics(chen.page, '陈夏新');
  await chen.page.goto(baseUrl + '/web/', { waitUntil: 'networkidle' });
  await chen.page.waitForSelector('[data-testid="home-publish-btn"]');
  check('H5 从实验五后端自动登录陈夏新', (await chen.page.locator('.role-pill').innerText()).includes('普通用户'));
  check('首页展示四个需求类型入口', (await chen.page.locator('.type-card').count()) === 4);
  await toastGone(chen.page);
  await screenshot(chen.page, '图5-联调-首页.png', '首页 · 陈夏新（普通用户）');

  log('2. 林小雨发布带图片的需求');
  const lin = await newMobileContext(browser, linSession.data.token);
  attachDiagnostics(lin.page, '林小雨');
  await lin.page.goto(baseUrl + '/web/', { waitUntil: 'networkidle' });
  await lin.page.waitForSelector('[data-testid="home-publish-btn"]');
  check('注入林小雨 token 后 H5 以林小雨身份进入首页',
    (await lin.page.locator('.role-pill').innerText()).includes('普通用户') &&
    (await apiGet('/api/auth/me', linSession.data.token)).body.data.user.nickname === '林小雨');

  await lin.page.locator('[data-testid="home-publish-btn"]').click();
  await lin.page.waitForSelector('[data-testid="input-pickup"]');
  await lin.page.locator('[data-testid="type-option-DELIVER"]').click();
  await lin.page.locator('[data-testid="input-pickup"]').fill('东区菜鸟驿站');
  await lin.page.locator('[data-testid="input-destination"]').fill('7 号宿舍楼 302');
  await lin.page.locator('[data-testid="input-reward"]').fill('9.5');
  await lin.page.locator('[data-testid="input-note"]').fill('实验五联调：两件快递，取件码 5-1-208，送到后短信联系。');
  await lin.page.locator('[data-testid="input-contact"]').fill('林小雨 13800001122');

  const uploadResponsePromise = lin.page.waitForResponse(
    (response) => response.url().endsWith('/api/uploads') && response.request().method() === 'POST'
  );
  await lin.page.locator('#image-input').setInputFiles(SEED_IMAGE);
  const uploadResponse = await uploadResponsePromise;
  check('POST /api/uploads 返回 200', uploadResponse.status() === 200);
  const uploadPayload = await uploadResponse.json();
  check('上传返回可访问的 /uploads 地址', /^\/uploads\/img_.+\.png$/.test(uploadPayload.data.path));
  await lin.page.waitForSelector('.upload-item img');
  await lin.page.waitForFunction(() => {
    const button = document.querySelector('[data-testid="publish-submit"]');
    return button && !button.disabled;
  });
  await toastGone(lin.page);
  await screenshotTall(lin.page, '图6-联调-发布需求.png', 1440, '发布需求表单 · 已上传图片');

  const createResponsePromise = lin.page.waitForResponse(
    (response) => /\/api\/orders$/.test(response.url()) && response.request().method() === 'POST'
  );
  await lin.page.locator('[data-testid="publish-submit"]').click();
  const createResponse = await createResponsePromise;
  const createPayload = await createResponse.json();
  check('POST /api/orders 返回 201', createResponse.status() === 201);
  orderId = createPayload.data.id;
  orderTitle = createPayload.data.title;
  await lin.page.waitForFunction(() => location.hash.startsWith('#/order/'));
  await lin.page.waitForSelector('[data-testid="detail-status"]');
  await lin.page.waitForFunction(() => document.querySelector('[data-testid="detail-status"]').innerText.includes('待接单'));
  check('H5 详情页展示新订单为待接单', (await lin.page.locator('[data-testid="detail-status"]').innerText()).includes('待接单'));
  check('真实后端订单已落库且图片为本站路径', (await apiGet('/api/orders/' + orderId, linSession.data.token)).body.data.images[0] === uploadPayload.data.url);
  await toastGone(lin.page);
  await screenshotTall(lin.page, '图7-联调-发布成功-待接单.png', 1500, '发布成功 · 需求详情（待接单，含图片）');

  log('3. 陈夏新切换为跑腿员并在接单大厅接单');
  await chen.page.goto(baseUrl + '/web/#/profile', { waitUntil: 'networkidle' });
  await chen.page.waitForSelector('.profile-hero');
  check('个人中心可切换身份', (await chen.page.locator('[data-testid="profile-role-runner"]').count()) === 1);
  const roleResponsePromise = chen.page.waitForResponse(
    (response) => response.url().endsWith('/api/auth/role') && response.request().method() === 'PATCH'
  );
  await chen.page.locator('[data-testid="profile-role-runner"]').click();
  const roleResponse = await roleResponsePromise;
  check('PATCH /api/auth/role 返回 200', roleResponse.status() === 200);
  await chen.page.waitForFunction(() => {
    const badge = document.querySelector('.profile-role-badge');
    return badge && badge.innerText.includes('跑腿员');
  });
  check('切换后 H5 显示跑腿员身份', (await chen.page.locator('.profile-role-badge').innerText()).includes('跑腿员'));
  await toastGone(chen.page);
  await screenshot(chen.page, '图8-联调-切换跑腿员.png', '个人中心 · 已切换为跑腿员');

  await chen.page.locator('[data-testid="profile-menu-hall"]').click();
  await chen.page.waitForSelector('[data-testid="hall-order-card"]');
  check('接单大厅展示他人待接单', (await chen.page.locator('[data-testid="hall-order-card"]').count()) >= 5);
  check('新发布订单出现在跑腿员大厅', (await chen.page.locator('.order-card[data-open-order="' + orderId + '"]').count()) === 1);
  await toastGone(chen.page);
  await screenshotTall(chen.page, '图9-联调-接单大厅.png', 1440, '接单大厅 · 陈夏新已切为跑腿员');

  await chen.page.locator('.order-card[data-open-order="' + orderId + '"]').click();
  await chen.page.waitForSelector('[data-testid="detail-status"]');
  check('跑腿员打开新订单详情', (await chen.page.locator('[data-testid="detail-status"]').innerText()).includes('待接单'));
  check('未接单时联系方式隐藏', (await chen.page.locator('.contact-box.locked').count()) === 1);
  const acceptPromise = chen.page.waitForResponse(
    (response) => response.url().includes('/accept') && response.request().method() === 'POST'
  );
  await chen.page.locator('[data-testid="order-action-accept"]').click();
  await chen.page.waitForSelector('.modal-card');
  await chen.page.locator('[data-testid="modal-confirm"]').click();
  const acceptResponse = await acceptPromise;
  check('POST /api/orders/:id/accept 返回 200', acceptResponse.status() === 200);
  await chen.page.waitForFunction(() => {
    const status = document.querySelector('[data-testid="detail-status"]');
    return status && status.innerText.includes('进行中');
  });
  check('接单后状态变为进行中', (await chen.page.locator('[data-testid="detail-status"]').innerText()).includes('进行中'));
  check('接单后对参与方展示联系方式', (await chen.page.locator('.contact-box:not(.locked)').count()) === 1);
  check('接单后出现标记完成按钮', (await chen.page.locator('[data-testid="order-action-complete"]').count()) === 1);
  await toastGone(chen.page);
  await screenshotTall(chen.page, '图10-联调-接单成功-进行中.png', 1500, '跑腿员接单成功 · 进行中');

  const completePromise = chen.page.waitForResponse(
    (response) => response.url().includes('/complete') && response.request().method() === 'POST'
  );
  await chen.page.locator('[data-testid="order-action-complete"]').click();
  await chen.page.waitForSelector('.modal-card');
  await chen.page.locator('[data-testid="modal-confirm"]').click();
  const completeResponse = await completePromise;
  check('POST /api/orders/:id/complete 返回 200', completeResponse.status() === 200);
  await chen.page.waitForFunction(() => {
    const status = document.querySelector('[data-testid="detail-status"]');
    return status && status.innerText.includes('已完成');
  });
  check('标记完成后状态变为已完成', (await chen.page.locator('[data-testid="detail-status"]').innerText()).includes('已完成'));
  await toastGone(chen.page);
  await screenshotTall(chen.page, '图11-联调-标记完成.png', 1500, '跑腿员标记完成 · 已完成');

  log('4. 林小雨查看完成状态、评价并查看消息');
  await lin.page.reload({ waitUntil: 'networkidle' });
  await lin.page.waitForSelector('[data-testid="detail-status"]');
  await lin.page.waitForFunction(() => document.querySelector('[data-testid="detail-status"]').innerText.includes('已完成'));
  check('发布者刷新后看到已完成', (await lin.page.locator('[data-testid="detail-status"]').innerText()).includes('已完成'));
  check('发布者可见评价入口', (await lin.page.locator('[data-testid="order-action-review"]').count()) === 1);

  const reviewPromise = lin.page.waitForResponse(
    (response) => response.url().includes('/review') && response.request().method() === 'POST'
  );
  await lin.page.locator('[data-testid="order-action-review"]').click();
  await lin.page.waitForSelector('.review-card');
  await lin.page.locator('[data-review-star="4"]').click();
  await lin.page.locator('[data-testid="review-comment"]').fill('接单快，沟通顺利，下次还找你。');
  await lin.page.locator('[data-testid="review-submit"]').click();
  const reviewResponse = await reviewPromise;
  check('POST /api/orders/:id/review 返回 200', reviewResponse.status() === 200);
  await lin.page.waitForSelector('.review-item');
  check('评价已写入订单评价区', (await lin.page.locator('.review-item').innerText()).includes('接单快，沟通顺利'));
  await toastGone(lin.page);
  await screenshotTall(lin.page, '图12-联调-发布者评价.png', 1600, '发布者评价 · 已完成订单');

  await lin.page.goto(baseUrl + '/web/#/messages', { waitUntil: 'networkidle' });
  await lin.page.waitForSelector('.message-item');
  const messageText = await lin.page.locator('.message-list').innerText();
  check('发布者收到接单与完成通知', messageText.includes('接下了你的订单') && messageText.includes('已完成你的订单'));
  await screenshot(lin.page, '图13-联调-消息通知.png', '消息通知 · 接单与完成提醒');

  const linNotifications = await apiGet('/api/notifications?pageSize=20', linSession.data.token);
  check('消息中心自动标记为已读', linNotifications.body.data.unreadCount === 0);

  const chenSession = await apiLogin('demo:chen');
  const chenNotifications = await apiGet('/api/notifications?pageSize=20', chenSession.data.token);
  check('林小雨的评价通知已到达跑腿员', chenNotifications.body.data.items.some((item) => item.type === 'ORDER_REVIEWED'));
  const finalOrder = await apiGet('/api/orders/' + orderId, linSession.data.token);
  check('最终订单状态为 COMPLETED 且有 1 条评价',
    finalOrder.body.data.status === 'COMPLETED' && finalOrder.body.data.reviews.length === 1);

  await chen.context.close();
  await lin.context.close();

  check('浏览器控制台无脚本错误', consoleErrors.length === 0, consoleErrors.join('; '));
  check('无未捕获页面异常', pageErrors.length === 0, pageErrors.join('; '));
  check('无失败的网络请求', failedRequests.length === 0, failedRequests.join('; '));

  const finishedAt = new Date();
  const result = {
    ok: true,
    baseUrl,
    orderId,
    orderTitle,
    checks,
    checkCount: checks.length,
    consoleErrors,
    pageErrors,
    failedRequests,
    startedAt: startedAt.toISOString(),
    finishedAt: finishedAt.toISOString(),
    durationMs: finishedAt.getTime() - startedAt.getTime()
  };
  fs.writeFileSync(path.join(EVIDENCE_DIR, 'e2e-integration.json'), JSON.stringify(result, null, 2));
  log('完成：' + checks.length + ' 项断言通过，0 页面错误，0 失败请求。');
  log('订单：' + orderId + ' · ' + orderTitle);
} catch (error) {
  log('E2E 失败：' + (error && error.stack ? error.stack : error));
  const result = {
    ok: false,
    error: error && error.message,
    orderId,
    orderTitle,
    checks,
    consoleErrors,
    pageErrors,
    failedRequests
  };
  fs.writeFileSync(path.join(EVIDENCE_DIR, 'e2e-integration.json'), JSON.stringify(result, null, 2));
  process.exitCode = 1;
} finally {
  if (browser) await browser.close().catch(() => {});
  await new Promise((resolve) => {
    server.close(resolve);
    if (typeof server.closeAllConnections === 'function') server.closeAllConnections();
  });
  app.locals.close();
  fs.rmSync(tempDir, { recursive: true, force: true });
  fs.writeFileSync(path.join(EVIDENCE_DIR, 'e2e-integration.txt'), logs.join('\n') + '\n');
}
