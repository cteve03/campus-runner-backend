'use strict';

function createReviewModel(db) {
  const insertStmt = db.prepare(`
    INSERT INTO reviews (id, order_id, reviewer_id, score, comment, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  const existsStmt = db.prepare('SELECT 1 AS found FROM reviews WHERE order_id = ? AND reviewer_id = ?');
  const byOrderStmt = db.prepare(`
    SELECT r.id, r.order_id AS orderId, r.reviewer_id AS userId, u.nickname,
           r.score, r.comment, r.created_at AS createdAt
    FROM reviews r
    JOIN users u ON u.id = r.reviewer_id
    WHERE r.order_id = ?
    ORDER BY r.created_at ASC
  `);

  return {
    create(review) {
      insertStmt.run(review.id, review.orderId, review.userId, review.score, review.comment, review.createdAt);
    },
    exists(orderId, userId) {
      return !!existsStmt.get(orderId, userId);
    },
    listByOrder(orderId) {
      return byOrderStmt.all(orderId).map((row) => ({
        id: row.id,
        orderId: row.orderId,
        userId: row.userId,
        nickname: row.nickname,
        role: 'USER',
        score: row.score,
        comment: row.comment,
        createdAt: row.createdAt
      }));
    }
  };
}

module.exports = { createReviewModel };
