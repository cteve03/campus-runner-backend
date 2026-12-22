'use strict';

const { parsePage, parsePageSize } = require('../utils/validation');

function createNotificationService(options) {
  const { config, models } = options;

  function list(user, query) {
    const input = query || {};
    const page = parsePage(input.page);
    const pageSize = parsePageSize(input.pageSize, 20, config.pageSizeMax);
    const total = models.notifications.countByUser(user.id);
    const offset = (page - 1) * pageSize;
    const rows = models.notifications.listByUser(user.id, pageSize, offset);
    return {
      items: rows.map((row) => ({
        id: row.id,
        orderId: row.orderId,
        type: row.type,
        text: row.text,
        read: !!row.isRead,
        createdAt: row.createdAt,
        orderTitle: row.orderTitle,
        orderStatus: row.orderStatus
      })),
      total,
      page,
      pageSize,
      hasMore: offset + rows.length < total,
      unreadCount: models.notifications.unreadCount(user.id)
    };
  }

  function markAllRead(user) {
    const marked = models.notifications.markAllRead(user.id);
    return { marked, unreadCount: models.notifications.unreadCount(user.id) };
  }

  return { list, markAllRead };
}

module.exports = { createNotificationService };
