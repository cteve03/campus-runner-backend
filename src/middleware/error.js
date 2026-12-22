'use strict';

const { AppError } = require('../utils/errors');
const { sendError } = require('../utils/response');

/**
 * 统一异常出口：
 * - 业务异常只返回 code / message；
 * - JSON 解析、请求体过大、上传字段异常映射成稳定错误码；
 * - 未知异常只返回 INTERNAL_ERROR，绝不把 SQL、文件路径或堆栈发给客户端。
 */
function createErrorHandler(options) {
  const config = options.config;

  return function errorHandler(error, req, res, next) {
    if (res.headersSent) {
      next(error);
      return;
    }

    let status = 500;
    let code = 'INTERNAL_ERROR';
    let message = '服务器开小差了，请稍后再试';

    if (error instanceof AppError) {
      status = error.status;
      code = error.code;
      message = error.message;
    } else if (error && error.name === 'MulterError') {
      if (error.code === 'LIMIT_FILE_SIZE') {
        status = 413;
        code = 'FILE_TOO_LARGE';
        message = '单张图片不能超过 5MB';
      } else if (error.code === 'LIMIT_UNEXPECTED_FILE') {
        status = 400;
        code = 'VALIDATION_ERROR';
        message = '上传字段名应为 file，且一次只能上传一张图片';
      } else {
        status = 400;
        code = 'VALIDATION_ERROR';
        message = '图片上传参数不合法';
      }
    } else if (error && error.type === 'entity.too.large') {
      status = 413;
      code = 'PAYLOAD_TOO_LARGE';
      message = '请求内容过大';
    } else if (error && (error.type === 'entity.parse.failed' || error instanceof SyntaxError && error.status === 400)) {
      status = 400;
      code = 'BAD_JSON';
      message = '请求内容不是合法的 JSON';
    } else if (error && error.type === 'charset.unsupported') {
      status = 400;
      code = 'BAD_JSON';
      message = '请求内容编码不受支持';
    } else if (error && Number.isInteger(error.status) && error.status >= 400 && error.status < 500) {
      status = error.status;
      code = 'VALIDATION_ERROR';
      message = '请求不合法';
    }

    if (status >= 500 && !config.quiet) {
      console.error(
        '[error] ' +
        (req.requestId ? 'request=' + req.requestId + ' ' : '') +
        req.method + ' ' + req.originalUrl + ' -> ' + status
      );
      console.error(error && error.stack ? error.stack : error);
    }

    sendError(res, status, code, message);
  };
}

module.exports = { createErrorHandler };
