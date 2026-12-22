'use strict';

const fs = require('node:fs');
const path = require('node:path');

const IMAGE_EXTENSIONS = ['png', 'jpg', 'jpeg', 'gif', 'webp'];
const SAFE_IMAGE_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]*\.(?:png|jpe?g|gif|webp)$/i;

/**
 * 根据文件头魔数判断图片格式，不信任扩展名和 Content-Type。
 */
function sniffImage(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 4) return null;
  if (
    buffer.length >= 8 &&
    buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) {
    return { ext: 'png', mime: 'image/png' };
  }
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { ext: 'jpg', mime: 'image/jpeg' };
  }
  const head = buffer.subarray(0, 12).toString('ascii');
  if (head.startsWith('GIF87a') || head.startsWith('GIF89a')) {
    return { ext: 'gif', mime: 'image/gif' };
  }
  if (head.startsWith('RIFF') && head.slice(8, 12) === 'WEBP') {
    return { ext: 'webp', mime: 'image/webp' };
  }
  return null;
}

function isSafeImageName(name) {
  return SAFE_IMAGE_NAME.test(name || '');
}

/**
 * 只接受本站 /uploads 或 /media 下的图片路径。即使客户端传了绝对地址，
 * 也仅保留 pathname，数据库中永远不会写入外部 URL。
 */
function parseImagePath(value) {
  if (typeof value !== 'string' || !value.trim() || value.length > 500) return null;
  let pathname;
  try {
    pathname = new URL(value.trim(), 'http://localhost').pathname;
  } catch (error) {
    return null;
  }
  let match;
  try {
    match = pathname.match(/^\/(uploads|media)\/([^/]+)$/);
  } catch (error) {
    return null;
  }
  if (!match) return null;
  const baseName = path.basename(match[2]);
  if (baseName !== match[2] || !isSafeImageName(baseName)) return null;
  return { bucket: match[1], name: baseName, path: '/' + match[1] + '/' + baseName };
}

/**
 * 解析到真实文件并确认仍在指定目录内，防止 ../ 和符号链接逃逸。
 */
function resolveExistingImage(baseDir, name) {
  if (!isSafeImageName(name)) return null;
  const base = path.resolve(baseDir);
  const target = path.resolve(base, name);
  if (!target.startsWith(base + path.sep)) return null;
  try {
    const realBase = fs.realpathSync(base);
    const realTarget = fs.realpathSync(target);
    if (!realTarget.startsWith(realBase + path.sep)) return null;
    const stat = fs.statSync(realTarget);
    return stat.isFile() ? realTarget : null;
  } catch (error) {
    return null;
  }
}

function cleanOriginalName(value) {
  const base = path.basename(String(value || 'image'));
  return base.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 120) || 'image';
}

module.exports = {
  IMAGE_EXTENSIONS,
  isSafeImageName,
  sniffImage,
  parseImagePath,
  resolveExistingImage,
  cleanOriginalName
};
