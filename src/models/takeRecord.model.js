'use strict';

function createTakeRecordModel(db) {
  const insertStmt = db.prepare(`
    INSERT INTO take_records (id, order_id, taker_id, taken_at, finished_at)
    VALUES (?, ?, ?, ?, ?)
  `);
  const finishStmt = db.prepare(`
    UPDATE take_records SET finished_at = ? WHERE order_id = ? AND finished_at IS NULL
  `);
  const findByOrderStmt = db.prepare(`
    SELECT id, order_id AS orderId, taker_id AS takerId,
           taken_at AS takenAt, finished_at AS finishedAt
    FROM take_records WHERE order_id = ?
  `);

  return {
    create(record) {
      insertStmt.run(record.id, record.orderId, record.takerId, record.takenAt, record.finishedAt || null);
      return findByOrderStmt.get(record.orderId);
    },
    finish(orderId, finishedAt) {
      return finishStmt.run(finishedAt, orderId).changes;
    },
    findByOrderId(orderId) {
      return findByOrderStmt.get(orderId) || null;
    }
  };
}

module.exports = { createTakeRecordModel };
