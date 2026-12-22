'use strict';

const crypto = require('node:crypto');
const path = require('node:path');

const ROOT_DIR = path.resolve(__dirname, '..');
require('dotenv').config({ path: path.join(ROOT_DIR, '.env'), quiet: true });

function bool(value, fallback) {
  if (value === undefined || value === null || value === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(String(value).trim().toLowerCase());
}

function numeric(value, fallback) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : fallback;
}

function parseTrustProxy(value) {
  if (value === undefined || value === '' || value === 'false' || value === '0') return false;
  if (value === 'true' || value === '1') return 1;
  if (/^\d+$/.test(String(value))) return Number(value);
  return String(value);
}

function parseOrigins(value) {
  if (!value || String(value).trim() === '*') return '*';
  return String(value)
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

/**
 * 运行配置集中在这里。测试和脚本可以传入覆盖项；生产环境必须显式提供强密钥。
 */
function createConfig(overrides) {
  const custom = overrides || {};
  const nodeEnv = custom.nodeEnv || process.env.NODE_ENV || 'development';
  const production = nodeEnv === 'production';

  const configuredSecret = custom.jwtSecret || process.env.JWT_SECRET;
  if (production && (!configuredSecret || configuredSecret.length < 32)) {
    throw new Error('生产环境必须设置不少于 32 个字符的 JWT_SECRET');
  }
  const generatedSecret = !configuredSecret;
  const jwtSecret = configuredSecret || crypto.randomBytes(48).toString('hex');

  const port = Number(custom.port || process.env.PORT || 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT 必须是 1~65535 的整数');
  }

  const demoLogin = custom.demoLogin !== undefined
    ? !!custom.demoLogin
    : bool(process.env.DEMO_LOGIN, !production);
  const allowSelfRoleSwitch = custom.allowSelfRoleSwitch !== undefined
    ? !!custom.allowSelfRoleSwitch
    : bool(process.env.ALLOW_SELF_ROLE_SWITCH, !production);
  const rateLimit = custom.rateLimit !== undefined
    ? !!custom.rateLimit
    : bool(process.env.RATE_LIMIT, true);
  const seedDemoData = custom.seedDemoData !== undefined
    ? !!custom.seedDemoData
    : bool(process.env.SEED_DEMO_DATA, !production);

  const rootDir = ROOT_DIR;
  return Object.freeze({
    rootDir,
    nodeEnv,
    production,
    host: custom.host || process.env.HOST || '127.0.0.1',
    port,
    dbPath: custom.dbPath || process.env.DB_PATH || path.join(rootDir, 'data', 'runner.db'),
    uploadDir: custom.uploadDir || process.env.UPLOAD_DIR || path.join(rootDir, 'data', 'uploads'),
    mediaDir: path.join(rootDir, 'seed', 'media'),
    webDir: path.join(rootDir, 'web'),
    domainFile: path.join(rootDir, 'src', 'domain', 'contract.js'),
    jwtSecret,
    generatedSecret,
    jwtExpiresIn: custom.jwtExpiresIn || process.env.JWT_EXPIRES_IN || '2h',
    jwtIssuer: 'chengfeng-runner-api',
    jwtAudience: 'chengfeng-runner-client',
    demoLogin,
    defaultDemoUserId: 'u_chen',
    allowSelfRoleSwitch,
    wxAppId: custom.wxAppId || process.env.WX_APPID || '',
    wxSecret: custom.wxSecret || process.env.WX_SECRET || '',
    corsOrigins: custom.corsOrigins || parseOrigins(process.env.CORS_ORIGINS),
    trustProxy: custom.trustProxy !== undefined ? custom.trustProxy : parseTrustProxy(process.env.TRUST_PROXY),
    rateLimit,
    seedDemoData,
    rateWindowMs: custom.rateWindowMs || numeric(process.env.RATE_WINDOW_MS, 15 * 60 * 1000),
    generalRateMax: custom.generalRateMax || numeric(process.env.RATE_LIMIT_MAX, 600),
    loginRateMax: custom.loginRateMax || numeric(process.env.RATE_LIMIT_LOGIN_MAX, 30),
    uploadRateMax: custom.uploadRateMax || numeric(process.env.RATE_LIMIT_UPLOAD_MAX, 100),
    jsonLimit: custom.jsonLimit || process.env.JSON_LIMIT || '256kb',
    uploadMaxBytes: custom.uploadMaxBytes || numeric(process.env.UPLOAD_MAX_BYTES, 5 * 1024 * 1024),
    pageSizeMax: 50,
    maxImages: 3,
    apiVersion: require('../package.json').version,
    quiet: !!custom.quiet
  });
}

module.exports = { createConfig, ROOT_DIR };
