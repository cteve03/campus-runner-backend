'use strict';

function createStatsModel(db) {
  const usersStmt = db.prepare(`
    SELECT
      COUNT(*) AS totalUsers,
      SUM(CASE WHEN role = 'RUNNER' THEN 1 ELSE 0 END) AS runners,
      SUM(CASE WHEN role = 'ADMIN' THEN 1 ELSE 0 END) AS admins
    FROM users
  `);
  const ordersByStatusStmt = db.prepare(`
    SELECT status, COUNT(*) AS count FROM orders GROUP BY status ORDER BY status
  `);
  const ordersByTypeStmt = db.prepare(`
    SELECT type, COUNT(*) AS count FROM orders GROUP BY type ORDER BY type
  `);
  const totalOrdersStmt = db.prepare('SELECT COUNT(*) AS count FROM orders');
  const notificationsStmt = db.prepare(`
    SELECT COUNT(*) AS total, SUM(CASE WHEN is_read = 0 THEN 1 ELSE 0 END) AS unread
    FROM notifications
  `);

  return {
    overview() {
      const users = usersStmt.get();
      const statuses = {};
      for (const row of ordersByStatusStmt.all()) statuses[row.status] = row.count;
      const types = {};
      for (const row of ordersByTypeStmt.all()) types[row.type] = row.count;
      const notification = notificationsStmt.get();
      return {
        totalUsers: users.totalUsers,
        runners: users.runners || 0,
        admins: users.admins || 0,
        totalOrders: totalOrdersStmt.get().count,
        ordersByStatus: statuses,
        ordersByType: types,
        totalNotifications: notification.total || 0,
        unreadNotifications: notification.unread || 0
      };
    }
  };
}

module.exports = { createStatsModel };
