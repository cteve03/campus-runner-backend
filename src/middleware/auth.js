'use strict';

const { forbidden, unauthorized } = require('../utils/errors');

function createAuthMiddleware(authService) {
  return function authenticate(req, res, next) {
    try {
      const header = req.get('authorization') || '';
      const match = header.match(/^Bearer\s+([^\s]+)$/i);
      const token = match ? match[1] : '';
      req.user = authService.authenticate(token);
      next();
    } catch (error) {
      next(error);
    }
  };
}

function requireRole() {
  const roles = Array.from(arguments);
  return function checkRole(req, res, next) {
    if (!req.user) {
      next(unauthorized());
      return;
    }
    if (!roles.includes(req.user.role)) {
      next(forbidden('FORBIDDEN_ROLE', '当前角色无权访问该接口'));
      return;
    }
    next();
  };
}

module.exports = { createAuthMiddleware, requireRole };
