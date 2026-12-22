'use strict';

const express = require('express');
const { sendOk, requestOrigin } = require('../utils/response');

function createOrdersRouter(options) {
  const { services } = options;
  const router = express.Router();

  router.get('/', (req, res) => {
    const data = services.orders.list(req.user, req.query, requestOrigin(req));
    sendOk(res, data);
  });

  router.post('/', (req, res) => {
    const data = services.orders.create(req.user, req.body || {}, requestOrigin(req));
    sendOk(res, data, 201);
  });

  router.get('/:id', (req, res) => {
    const data = services.orders.detail(req.user, req.params.id, requestOrigin(req));
    sendOk(res, data);
  });

  router.post('/:id/accept', (req, res) => {
    const data = services.orders.accept(req.user, req.params.id, requestOrigin(req));
    sendOk(res, data);
  });

  router.post('/:id/complete', (req, res) => {
    const data = services.orders.complete(req.user, req.params.id, requestOrigin(req));
    sendOk(res, data);
  });

  router.post('/:id/cancel', (req, res) => {
    const data = services.orders.cancel(req.user, req.params.id, requestOrigin(req));
    sendOk(res, data);
  });

  router.post('/:id/review', (req, res) => {
    const data = services.orders.review(req.user, req.params.id, req.body || {}, requestOrigin(req));
    sendOk(res, data);
  });

  return router;
}

module.exports = { createOrdersRouter };
