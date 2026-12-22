'use strict';

const { createUserModel } = require('./user.model');
const { createOrderModel } = require('./order.model');
const { createTakeRecordModel } = require('./takeRecord.model');
const { createReviewModel } = require('./review.model');
const { createNotificationModel } = require('./notification.model');
const { createUploadModel } = require('./upload.model');
const { createSummaryModel } = require('./summary.model');
const { createStatsModel } = require('./stats.model');

function createModels(db) {
  return {
    users: createUserModel(db),
    orders: createOrderModel(db),
    takeRecords: createTakeRecordModel(db),
    reviews: createReviewModel(db),
    notifications: createNotificationModel(db),
    uploads: createUploadModel(db),
    summary: createSummaryModel(db),
    stats: createStatsModel(db)
  };
}

module.exports = { createModels };
