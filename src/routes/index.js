'use strict';

const express = require('express');
const domain = require('../domain/contract');
const { sendOk, sendError } = require('../utils/response');
const { notFound } = require('../utils/errors');
const { createOrdersRouter } = require('./orders.routes');
const { createNotificationsRouter } = require('./notifications.routes');
const { createUploadsRouter } = require('./uploads.routes');

function createApiRouter(options) {
  const { services, config, db, auth, requireRole, rateLimiters } = options;
  const router = express.Router();

  router.get('/health', (req, res) => {
    try {
      db.prepare('SELECT 1 AS ok').get();
    } catch (error) {
      sendError(res, 503, 'DB_UNAVAILABLE', '数据库连接不可用');
      return;
    }
    sendOk(res, {
      status: 'ok',
      db: 'connected',
      name: 'chengfeng-runner-api',
      version: config.apiVersion,
      time: new Date().toISOString(),
      contracts: {
        types: domain.ALLOWED_TYPES,
        statuses: domain.ALLOWED_STATUSES,
        roles: Array.from(new Set(domain.ALLOWED_ROLES.concat('ADMIN')))
      }
    });
  });

  router.post('/auth/login', rateLimiters.login, async (req, res) => {
    const data = await services.auth.login(req.body || {});
    sendOk(res, data);
  });

  // 以下接口都必须携带有效 Bearer Token。
  router.use(auth);

  router.get('/auth/me', (req, res) => {
    sendOk(res, services.auth.me(req.user));
  });

  router.patch('/auth/role', (req, res) => {
    sendOk(res, services.auth.switchRole(req.user, req.body || {}));
  });

  router.use('/orders', createOrdersRouter({ services }));
  router.use('/notifications', createNotificationsRouter({ services }));
  router.use('/uploads', createUploadsRouter({ services, config, rateLimiters }));

  router.get('/admin/stats', requireRole('ADMIN'), (req, res) => {
    sendOk(res, services.admin.stats());
  });

  router.use((req, res, next) => {
    next(notFound('API_NOT_FOUND', '接口不存在'));
  });

  return router;
}

module.exports = { createApiRouter };
