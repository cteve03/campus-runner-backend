'use strict';

const { rateLimit } = require('express-rate-limit');
const { sendError } = require('../utils/response');

function limiter(config, limit) {
  return rateLimit({
    windowMs: config.rateWindowMs,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    skip: (req) => !config.rateLimit || req.method === 'OPTIONS',
    handler: (req, res) => {
      sendError(res, 429, 'RATE_LIMITED', '请求过于频繁，请稍后再试');
    }
  });
}

function createRateLimiters(config) {
  return {
    general: limiter(config, config.generalRateMax),
    login: limiter(config, config.loginRateMax),
    upload: limiter(config, config.uploadRateMax)
  };
}

module.exports = { createRateLimiters };
