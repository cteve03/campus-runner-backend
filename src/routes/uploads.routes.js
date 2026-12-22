'use strict';

const express = require('express');
const multer = require('multer');
const { sendOk, requestOrigin } = require('../utils/response');
const { badRequest } = require('../utils/errors');

function createUploadsRouter(options) {
  const { services, config, rateLimiters } = options;
  const router = express.Router();
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: config.uploadMaxBytes,
      files: 1,
      fields: 10,
      fieldNameSize: 60
    }
  }).single('file');

  router.post(
    '/',
    rateLimiters.upload,
    (req, res, next) => {
      upload(req, res, (error) => {
        if (error) {
          if (error.name === 'MulterError' && error.code === 'LIMIT_UNEXPECTED_FILE') {
            next(badRequest('上传字段名应为 file，且一次只能上传一张图片'));
            return;
          }
          if (error.name === 'MulterError' && error.code === 'LIMIT_FILE_SIZE') {
            next(error);
            return;
          }
          next(error);
          return;
        }
        next();
      });
    },
    async (req, res) => {
      const data = await services.uploads.save(req.user, req.file, requestOrigin(req));
      sendOk(res, data);
    }
  );

  return router;
}

module.exports = { createUploadsRouter };
