'use strict';

function createNotificationModel(db) {
  const insertStmt = db.prepare(`
    INSERT INTO notifications (id, user_id, order_id, type, text, is_read, created_at)
    VALUES (?, ?, ?, ?, ?, 0, ?)
  `);
  const countStmt = db.prepare('SELECT COUNT(*) AS count FROM notifications WHERE user_id = ?');
  const unreadStmt = db.prepare('SELECT COUNT(*) AS count FROM notifications WHERE user_id = ? AND is_read = 0');
  const listStmt = db.prepare(`
    SELECT n.id, n.order_id AS orderId, n.type, n.text, n.is_read AS isRead,
           n.created_at AS createdAt, o.title AS orderTitle, o.status AS orderStatus
    FROM notifications n
    JOIN orders o ON o.id = n.order_id
    WHERE n.user_id = ?
    ORDER BY n.created_at DESC, n.id DESC
    LIMIT ? OFFSET ?
  `);
  const markReadStmt = db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ? AND is_read = 0');

  return {
    create(notification) {
      insertStmt.run(
        notification.id,
        notification.userId,
        notification.orderId,
        notification.type,
        notification.text,
        notification.createdAt
      );
    },
    listByUser(userId, limit, offset) {
      return listStmt.all(userId, limit, offset);
    },
    countByUser(userId) {
      return countStmt.get(userId).count;
    },
    unreadCount(userId) {
      return unreadStmt.get(userId).count;
    },
    markAllRead(userId) {
      return markReadStmt.run(userId).changes;
    }
  };
}

module.exports = { createNotificationModel };
