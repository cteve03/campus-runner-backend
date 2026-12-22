'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');

const { createConfig } = require('./config');
const { openDatabase, closeDatabase } = require('./db');
const { createModels } = require('./models');
const { createAuthService } = require('./services/auth.service');
const { createOrderService } = require('./services/order.service');
const { createNotificationService } = require('./services/notification.service');
const { createUploadService } = require('./services/upload.service');
const { createAdminService } = require('./services/admin.service');
const { createAuthMiddleware, requireRole } = require('./middleware/auth');
const { createErrorHandler } = require('./middleware/error');
const { createRateLimiters } = require('./middleware/rateLimit');
const { createApiRouter } = require('./routes');

function safeRequestId(value) {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(value) ? value : '';
}

function createApp(overrides) {
  const options = overrides || {};
  const config = createConfig(options);
  const shouldSeed = options.seed !== undefined ? options.seed !== false : config.seedDemoData;
  const db = openDatabase({
    dbPath: config.dbPath,
    seed: shouldSeed,
    now: options.now
  });
  fs.mkdirSync(config.uploadDir, { recursive: true });

  const models = createModels(db);
  const services = {
    auth: createAuthService({ config, models }),
    orders: createOrderService({ db, config, models }),
    notifications: createNotificationService({ config, models }),
    uploads: createUploadService({ config, models }),
    admin: createAdminService({ config, models })
  };
  const auth = createAuthMiddleware(services.auth);
  const rateLimiters = createRateLimiters(config);
  const apiRouter = createApiRouter({ services, config, db, auth, requireRole, rateLimiters });

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxy);

  app.use((req, res, next) => {
    const incoming = safeRequestId(req.get('x-request-id'));
    req.requestId = incoming || crypto.randomUUID();
    res.setHeader('X-Request-Id', req.requestId);
    if (!config.quiet) {
      const startedAt = Date.now();
      res.on('finish', () => {
        console.log(
          '[api] ' + req.requestId + ' ' + req.method + ' ' + req.path + ' -> ' +
          res.statusCode + ' (' + (Date.now() - startedAt) + 'ms)'
        );
      });
    }
    next();
  });

  app.use(helmet({
    contentSecurityPolicy: {
      useDefaults: true,
      directives: {
        defaultSrc: ["'self'"],
        baseUri: ["'self'"],
        fontSrc: ["'self'", 'data:'],
        formAction: ["'self'"],
        frameAncestors: ["'none'"],
        imgSrc: ["'self'", 'data:', 'blob:'],
        objectSrc: ["'none'"],
        scriptSrc: ["'self'"],
        scriptSrcAttr: ["'none'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        connectSrc: ["'self'"],
        // 本地调试使用 HTTP；强制 HTTPS 会让 http://127.0.0.1 的请求失败。正式环境由 Nginx 跳转。
        upgradeInsecureRequests: null
      }
    },
    crossOriginResourcePolicy: { policy: 'cross-origin' }
  }));

  const origins = config.corsOrigins;
  app.use(cors({
    origin(origin, callback) {
      if (!origin) return callback(null, true);
      if (origins === '*' || origins.includes(origin)) return callback(null, true);
      return callback(null, false);
    },
    methods: ['GET', 'POST', 'PATCH', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id'],
    credentials: false,
    maxAge: 600
  }));

  // API：限流发生在解析请求体之前；统一 no-store，避免缓存用户数据。
  app.use('/api', rateLimiters.general);
  app.use('/api', (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });
  app.use('/api', express.json({ limit: config.jsonLimit, type: ['application/json', 'application/*+json'] }));
  app.use('/api', apiRouter);

  // 静态资源：种子图片、上传图片、实验四 H5 联调页与共享领域契约。
  app.get('/shared/domain.js', (req, res) => {
    res.type('text/javascript; charset=utf-8').sendFile(config.domainFile);
  });
  app.use('/web', express.static(config.webDir, {
    index: 'index.html',
    dotfiles: 'deny',
    fallthrough: true,
    etag: true,
    maxAge: 0
  }));

  function imageStatic(baseDir, maxAge) {
    return express.static(baseDir, {
      index: false,
      dotfiles: 'deny',
      fallthrough: true,
      redirect: false,
      maxAge,
      setHeaders(res) {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Content-Disposition', 'inline');
      }
    });
  }
  app.use('/media', imageStatic(config.mediaDir, '1d'));
  app.use('/uploads', imageStatic(config.uploadDir, '1d'));

  app.get('/', (req, res) => res.redirect(302, '/web/'));
  app.get('/favicon.ico', (req, res) => res.status(204).end());

  app.use((req, res) => {
    res.status(404).type('text/plain; charset=utf-8').send('Not Found');
  });

  app.use(createErrorHandler({ config }));

  app.locals.config = config;
  app.locals.db = db;
  app.locals.models = models;
  app.locals.services = services;
  app.locals.close = () => closeDatabase(db);
  app.close = app.locals.close;

  if (config.generatedSecret && !config.quiet) {
    console.warn('[warn] 未设置 JWT_SECRET，已生成临时密钥；重启后旧 token 会自动失效。');
  }

  return app;
}

module.exports = { createApp };
