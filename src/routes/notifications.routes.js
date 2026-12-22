'use strict';

const express = require('express');
const { sendOk } = require('../utils/response');

function createNotificationsRouter(options) {
  const { services } = options;
  const router = express.Router();

  router.get('/', (req, res) => {
    sendOk(res, services.notifications.list(req.user, req.query));
  });

  router.post('/read', (req, res) => {
    sendOk(res, services.notifications.markAllRead(req.user));
  });

  return router;
}

module.exports = { createNotificationsRouter };
