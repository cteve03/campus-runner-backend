'use strict';

/**
 * 业务异常：只暴露给客户端的 code / message，堆栈只留在服务端日志里。
 */
class AppError extends Error {
  constructor(status, code, message) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
  }
}

function appError(status, code, message) {
  return new AppError(status, code, message);
}

function badRequest(message, code) {
  return new AppError(400, code || 'VALIDATION_ERROR', message || '参数不合法');
}

function unauthorized(message) {
  return new AppError(401, 'UNAUTHORIZED', message || '请先登录');
}

function forbidden(code, message) {
  return new AppError(403, code || 'FORBIDDEN', message || '没有权限执行该操作');
}

function notFound(code, message) {
  return new AppError(404, code || 'NOT_FOUND', message || '资源不存在');
}

function conflict(code, message) {
  return new AppError(409, code || 'CONFLICT', message || '当前状态不允许该操作');
}

module.exports = {
  AppError,
  appError,
  badRequest,
  unauthorized,
  forbidden,
  notFound,
  conflict
};
