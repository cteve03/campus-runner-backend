'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createApp } = require('../src/app');

const TEST_SECRET = 'test-secret-0123456789abcdefghijklmnopqrstuvwxyz-ABCDEFG';
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII=',
  'base64'
);

async function startTestApp(overrides) {
  const custom = overrides || {};
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'chengfeng-backend-test-'));
  const dbPath = custom.dbPath || path.join(tempDir, 'runner.db');
  const uploadDir = custom.uploadDir || path.join(tempDir, 'uploads');
  const app = createApp(Object.assign({
    dbPath,
    uploadDir,
    nodeEnv: 'test',
    jwtSecret: TEST_SECRET,
    demoLogin: true,
    allowSelfRoleSwitch: true,
    rateLimit: false,
    quiet: true
  }, custom, { dbPath, uploadDir }));

  const server = await new Promise((resolve, reject) => {
    const listening = app.listen(0, '127.0.0.1', () => resolve(listening));
    listening.once('error', reject);
  });
  const base = 'http://127.0.0.1:' + server.address().port;

  async function call(urlPath, options) {
    const opts = options || {};
    const headers = Object.assign({}, opts.headers);
    if (opts.token) headers.Authorization = 'Bearer ' + opts.token;
    let body;
    if (opts.form) {
      body = opts.form;
    } else if (opts.rawBody !== undefined) {
      body = opts.rawBody;
      if (!headers['content-type']) headers['content-type'] = opts.contentType || 'application/json';
    } else if (opts.body !== undefined) {
      headers['content-type'] = 'application/json';
      body = JSON.stringify(opts.body);
    }
    const response = await fetch(base + urlPath, {
      method: opts.method || 'GET',
      headers,
      body,
      redirect: opts.redirect || 'follow'
    });
    const contentType = response.headers.get('content-type') || '';
    let parsed;
    if (opts.binary) {
      parsed = Buffer.from(await response.arrayBuffer());
    } else if (contentType.includes('json')) {
      parsed = await response.json();
    } else {
      parsed = await response.text();
    }
    return { status: response.status, headers: response.headers, body: parsed };
  }

  async function login(code) {
    const result = await call('/api/auth/login', { method: 'POST', body: { code } });
    if (result.status !== 200) {
      throw new Error('测试登录失败：' + result.status + ' ' + JSON.stringify(result.body));
    }
    return result.body.data;
  }

  async function uploadPng(token, filename) {
    const form = new FormData();
    form.append('file', new Blob([PNG], { type: 'image/png' }), filename || 'demo.png');
    return call('/api/uploads', { method: 'POST', token, form });
  }

  async function close() {
    await new Promise((resolve) => {
      server.close(resolve);
      if (typeof server.closeAllConnections === 'function') server.closeAllConnections();
    });
    app.locals.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
  }

  return { app, server, base, tempDir, dbPath, uploadDir, call, login, uploadPng, close };
}

module.exports = { startTestApp, PNG, TEST_SECRET };
