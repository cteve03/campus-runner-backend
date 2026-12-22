'use strict';

function createSummaryModel(db) {
  const stmt = db.prepare(`
    SELECT
      (SELECT COUNT(*) FROM orders WHERE publisher_id = @userId) AS publishedCount,
      (SELECT COUNT(*) FROM orders WHERE runner_id = @userId) AS acceptedCount,
      (SELECT COUNT(*) FROM orders
        WHERE status = 'COMPLETED' AND (publisher_id = @userId OR runner_id = @userId)) AS completedCount,
      (SELECT COUNT(*) FROM orders WHERE publisher_id = @userId AND status = 'PENDING') AS publishedPendingCount,
      (SELECT COUNT(*) FROM orders WHERE publisher_id = @userId AND status = 'ONGOING') AS publishedOngoingCount,
      (SELECT COUNT(*) FROM orders WHERE runner_id = @userId AND status = 'ONGOING') AS acceptedOngoingCount,
      (SELECT COUNT(*) FROM orders WHERE status = 'PENDING' AND publisher_id <> @userId) AS pendingHallCount,
      (SELECT COUNT(*) FROM notifications WHERE user_id = @userId AND is_read = 0) AS unreadCount
  `);

  return {
    forUser(userId) {
      return stmt.get({ userId });
    }
  };
}

module.exports = { createSummaryModel };
