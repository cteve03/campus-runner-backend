'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { AppError, badRequest } = require('../utils/errors');
const { sniffImage, cleanOriginalName } = require('../utils/image');
const { makeId } = require('../utils/id');
const { assetUrl } = require('../utils/response');

function createUploadService(options) {
  const { config, models } = options;

  async function save(user, file, origin) {
    if (!file) throw badRequest('没有找到要上传的图片文件，字段名应为 file');
    if (!file.buffer || !file.buffer.length) throw badRequest('图片内容为空');
    if (file.size > config.uploadMaxBytes) {
      throw new AppError(413, 'FILE_TOO_LARGE', '单张图片不能超过 5MB');
    }
    const sniffed = sniffImage(file.buffer);
    if (!sniffed) throw badRequest('只支持 JPG、PNG、GIF、WEBP 图片', 'UNSUPPORTED_IMAGE');

    const originalName = cleanOriginalName(file.originalname);
    const fileName = 'img_' + Date.now() + '_' + makeId('', 8).slice(1) + '.' + sniffed.ext;
    const relativePath = '/uploads/' + fileName;
    const target = path.join(config.uploadDir, fileName);

    fs.mkdirSync(config.uploadDir, { recursive: true });
    await fs.promises.writeFile(target, file.buffer, { flag: 'wx' });

    try {
      models.uploads.create({
        id: makeId('f', 6),
        ownerId: user.id,
        path: relativePath,
        originalName,
        contentType: sniffed.mime,
        sizeBytes: file.size,
        createdAt: new Date().toISOString()
      });
    } catch (error) {
      await fs.promises.unlink(target).catch(() => {});
      throw error;
    }

    return {
      path: relativePath,
      url: assetUrl(origin, relativePath),
      name: originalName,
      size: file.size,
      contentType: sniffed.mime
    };
  }

  return { save };
}

module.exports = { createUploadService };
