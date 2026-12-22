'use strict';

const { badRequest } = require('./errors');

function isPlainObject(value) {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function assertObject(value, message) {
  if (!isPlainObject(value)) throw badRequest(message || '请求体必须是 JSON 对象');
  return value;
}

function requiredString(value, message, maxLength) {
  if (typeof value !== 'string' || !value.trim()) throw badRequest(message || '缺少必填字段');
  const text = value.trim();
  if (maxLength && text.length > maxLength) throw badRequest(message || '字段过长');
  return text;
}

function parsePositiveInt(value, fallback, fieldName) {
  if (value === undefined || value === null || value === '') return fallback;
  const raw = String(value).trim();
  if (!/^\d+$/.test(raw)) throw badRequest((fieldName || '分页参数') + '不合法');
  const number = Number(raw);
  if (!Number.isSafeInteger(number) || number < 1) throw badRequest((fieldName || '分页参数') + '不合法');
  return number;
}

function parsePage(value) {
  return parsePositiveInt(value, 1, 'page');
}

function parsePageSize(value, fallback, max) {
  const size = parsePositiveInt(value, fallback, 'pageSize');
  return Math.min(size, max);
}

function normalizeEnum(value, allowed, message) {
  const text = String(value || '').trim().toUpperCase();
  if (!allowed.includes(text)) throw badRequest(message);
  return text;
}

function cleanQueryText(value, fieldName, maxLength) {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') throw badRequest((fieldName || '查询参数') + '不合法');
  const text = value.trim();
  if (text.length > (maxLength || 60)) throw badRequest((fieldName || '查询参数') + '过长');
  return text;
}

module.exports = {
  isPlainObject,
  assertObject,
  requiredString,
  parsePositiveInt,
  parsePage,
  parsePageSize,
  normalizeEnum,
  cleanQueryText
};
