'use strict';

function sendOk(res, data, status) {
  res.status(status || 200).json({ code: 0, message: 'ok', data });
}

function sendError(res, status, code, message) {
  res.status(status).json({ code, message });
}

/**
 * 拼出当前请求的站点根地址，用于把数据库里的相对图片路径转成可访问 URL。
 * 部署在反向代理后时，依赖 TRUST_PROXY 配置让 req.protocol 读取 X-Forwarded-Proto。
 */
function requestOrigin(req) {
  const host = req.get('host') || '127.0.0.1';
  return req.protocol + '://' + host;
}

function assetUrl(origin, value) {
  if (!value) return '';
  if (/^https?:\/\//i.test(value)) return value;
  return origin + (value.startsWith('/') ? value : '/' + value);
}

module.exports = { sendOk, sendError, requestOrigin, assetUrl };
